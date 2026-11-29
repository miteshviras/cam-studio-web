"""CamStudio STT sidecar: live subtitles, optional translation, optional cloned-voice dub.

The studio proxies browser audio here over WebSocket:
  ws://stt:8765/?engine=moonshine&model=tiny&language=en&threshold=0.01&rate=16000
                 [&target=es&translator=argos|openrouter&dub=pocket|chatterbox]
Client sends binary mono float32 PCM; server replies with JSON:
  {"type": "status"|"error", "message": ...} | {"type": "progress", "message", "done", "total"} (download bytes)
  | {"type": "ready"}
  | {"type": "partial", "id": "utterance-7", "revision": 3, "text": ...}
      the line still being spoken; each revision replaces the previous one for that id (may correct words)
  | {"type": "final", "id": "utterance-7", "text": ...}
      that line is done: replaces its partials. text "" = drop the live line (noise, nothing said)
  | {"type": "translation", "id": "utterance-7", "text": ...}   of a final, never of a partial
  | {"type": "audio", "rate": 24000} followed by one binary float32 PCM frame of dubbed speech (finals only).
Caption ids are unique per connection only.
Voice sample upload: ?mode=voice&rate=16000, binary PCM, then the text message "save" -> {"type": "saved"}.
Voice sample playback: ?mode=sample -> one binary frame (the WAV file), or {"type": "error", ...} if none.
"""
import asyncio
import json
import os
import threading
import urllib.request
import wave
from urllib.parse import parse_qs, urlparse

import numpy as np
import tqdm.std
from websockets.exceptions import ConnectionClosed

if not os.environ.get("HF_TOKEN", "").strip():
    # compose sets HF_TOKEN="" when unset; Chatterbox passes that on and Hugging Face rejects "Bearer ".
    os.environ.pop("HF_TOKEN", None)

RATE = 16000
DEVICE = os.environ.get("STT_DEVICE", "cpu")  # "cuda" also needs a CUDA-enabled image
PORT = int(os.environ.get("STT_PORT", "8765"))
DEFAULT_MODEL = {"moonshine": "tiny", "whisper": "base", "funasr": "iic/SenseVoiceSmall"}
NON_LATIN = {"ar", "ja", "ko", "uk", "zh"}  # Moonshine needs a higher token budget for these
VOICE = os.path.join(os.environ.get("VOICE_DIR", "/models/voices"), "speaker.wav")
MAX_VOICE_S = 30
POCKET_LANG = {"en": "english", "fr": "french", "de": "german", "pt": "portuguese",
               "it": "italian", "es": "spanish", "nl": "dutch"}
# Pocket's built-in voices, used when the gated voice-cloning weights aren't available (no HF_TOKEN).
POCKET_STOCK_VOICE = {"en": "alba", "fr": "estelle", "de": "juergen", "pt": "rafael",
                      "it": "giovanni", "es": "lola", "nl": "daan"}

PARTIAL_S = 0.4  # how often the utterance in progress is re-decoded into a partial caption
_loaded = {}  # kind ("stt" | "mt" | "tts") -> (key, fn); one model of each kind in RAM


def _funasr_local_path(model):
    """Return the cached ModelScope directory for `model` if already downloaded, else None."""
    if os.path.isdir(model) and os.path.exists(os.path.join(model, "model.pt")):
        return model
    cache_root = os.environ.get("MODELSCOPE_CACHE", "/models/modelscope")
    candidates = [
        os.path.join(cache_root, "models", model),
        os.path.join(cache_root, "models", model.replace("/", "--"), "snapshots", "master"),
        os.path.join(cache_root, "hub", model),
    ]
    for path in candidates:
        if os.path.isdir(path) and os.path.exists(os.path.join(path, "model.pt")):
            return path
    return None


def _whisper_cached(model):
    if os.path.isdir(model):
        return True
    hub_dir = os.path.join(os.environ.get("HF_HOME", "/models/huggingface"), "hub")
    repo_dir = os.path.join(hub_dir, f"models--Systran--faster-whisper-{model}")
    snap_dir = os.path.join(repo_dir, "snapshots")
    return os.path.isdir(snap_dir) and bool(os.listdir(snap_dir))


def _moonshine_cached(model, language):
    lang = language or "en"
    base = os.path.join(
        os.environ.get("XDG_CACHE_HOME", "/models"),
        "moonshine_voice",
        "download.moonshine.ai",
        "model",
    )
    if not os.path.isdir(base):
        return False
    prefix = f"{model}-{lang}"
    return any(d == prefix or d.startswith(f"{prefix}-") for d in os.listdir(base))


def _hf_prefix_cached(prefix):
    hub_dir = os.path.join(os.environ.get("HF_HOME", "/models/huggingface"), "hub")
    if not os.path.isdir(hub_dir):
        return False
    for name in os.listdir(hub_dir):
        if name.startswith(prefix):
            snaps = os.path.join(hub_dir, name, "snapshots")
            if os.path.isdir(snaps) and os.listdir(snaps):
                return True
    return False


def is_stage_cached(kind, key):
    """True when the model files for `(kind, key)` are already present on disk."""
    try:
        if kind == "stt":
            engine, model, language = key
            if engine == "funasr":
                return _funasr_local_path(model) is not None
            if engine == "whisper":
                return _whisper_cached(model)
            if engine == "moonshine":
                return _moonshine_cached(model, language)
        elif kind == "mt":
            translator, src, tgt = key
            if translator == "openrouter":
                return True
            if translator == "argos" and src:
                import argostranslate.package as pkg
                installed = {(p.from_code, p.to_code) for p in pkg.get_installed_packages()}
                argos_route(src, tgt, installed)
                return True
        elif kind == "tts":
            engine = key[0]
            if engine == "pocket":
                return _hf_prefix_cached("models--kyutai--pocket-tts")
            if engine == "chatterbox":
                return _hf_prefix_cached("models--ResembleAI--chatterbox")
    except Exception:
        return False
    return False


def _load_stt(engine, model, language):
    if engine == "moonshine":
        from moonshine_voice import Transcriber, get_model_for_language, string_to_model_arch

        lang = language or "en"
        try:
            path, arch = get_model_for_language(lang, string_to_model_arch(model))
        except ValueError:  # that size isn't published for this language: use its default
            path, arch = get_model_for_language(lang)
        t = Transcriber(path, arch, options={"max_tokens_per_second": "13.0"} if lang in NON_LATIN else {})
        return lambda a, _lang="": " ".join(
            line.text for line in t.transcribe_without_streaming(a.tolist(), RATE).lines
        )

    if engine == "whisper":
        from faster_whisper import WhisperModel

        compute = "float16" if DEVICE == "cuda" else "int8"
        try:
            m = WhisperModel(model, device=DEVICE, compute_type=compute, local_files_only=True)
        except Exception:
            m = WhisperModel(model, device=DEVICE, compute_type=compute)

        def run(a, lang=""):
            segments, _ = m.transcribe(a, language=lang or None, beam_size=1, vad_filter=True)
            return " ".join(s.text.strip() for s in segments if s.no_speech_prob < 0.6)

        return run

    if engine == "funasr":
        from funasr import AutoModel
        from funasr.utils.postprocess_utils import rich_transcription_postprocess

        source = _funasr_local_path(model) or model
        m = AutoModel(model=source, device=DEVICE, disable_update=True)
        return lambda a, lang="": rich_transcription_postprocess(
            m.generate(input=a, cache={}, language=lang or "auto", use_itn=True)[0]["text"]
        )

    raise ValueError(f"unknown engine {engine!r}")


def argos_route(src, tgt, pairs):
    """Argos packages needed for src->tgt: the direct pair, else a pivot through English."""
    if (src, tgt) in pairs:
        return [(src, tgt)]
    if (src, "en") in pairs and ("en", tgt) in pairs:
        return [(src, "en"), ("en", tgt)]
    raise ValueError(f"Argos has no {src}->{tgt} model; try OpenRouter")


def _load_mt(translator, src, tgt):
    if translator == "argos":
        import argostranslate.package as pkg
        import argostranslate.translate

        if not src:
            raise ValueError("Argos needs a fixed STT language, not auto-detect")
        installed = {(p.from_code, p.to_code) for p in pkg.get_installed_packages()}
        try:
            argos_route(src, tgt, installed)
        except ValueError:  # not installed yet: fetch the index and download what's missing
            pkg.update_package_index()
            available = {(p.from_code, p.to_code): p for p in pkg.get_available_packages()}
            for pair in argos_route(src, tgt, available):
                if pair not in installed:
                    pkg.install_from_path(available[pair].download())
        return lambda t: argostranslate.translate.translate(t, src, tgt)  # pivots through en on its own

    if translator == "openrouter":
        key = os.environ.get("OPENROUTER_API_KEY")
        if not key:
            raise ValueError("set OPENROUTER_API_KEY in .env, then restart the stt container")
        model = os.environ.get("OPENROUTER_MODEL", "google/gemini-2.5-flash")
        system = (f"You translate live subtitles into the language with ISO 639-1 code '{tgt}'. "
                  "Output only the translation: no notes, quotes or formatting.")

        # ponytail: each line is translated alone; send the last 2 lines as context if pronouns come out wrong.
        def run(text):
            body = {"model": model, "temperature": 0.2, "provider": {"sort": "latency"},
                    "messages": [{"role": "system", "content": system}, {"role": "user", "content": text}]}
            req = urllib.request.Request(
                "https://openrouter.ai/api/v1/chat/completions", json.dumps(body).encode(),
                {"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=15) as r:
                return json.load(r)["choices"][0]["message"]["content"].strip()

        return run

    raise ValueError(f"unknown translator {translator!r}")


def _need_voice():
    if not os.path.exists(VOICE):
        raise ValueError("record a voice sample in Settings -> Subtitles first")


def _load_tts(engine, tgt):
    if engine == "pocket":
        from pocket_tts import TTSModel

        if tgt not in POCKET_LANG:
            raise ValueError(f"Pocket TTS can't speak {tgt!r}; use Chatterbox")
        m = TTSModel.load_model(language=POCKET_LANG[tgt])

        if not m.has_voice_cloning:
            # Cloning weights are gated on Hugging Face (accept terms + HF_TOKEN). Without them,
            # speak with Pocket's stock voice for the language instead of failing.
            print(f"Pocket TTS: no voice-cloning weights (HF_TOKEN unset?); using stock voice "
                  f"{POCKET_STOCK_VOICE[tgt]!r}", flush=True)
            stock = m.get_state_for_audio_prompt(POCKET_STOCK_VOICE[tgt])
            return lambda text: (m.generate_audio(stock, text).numpy().astype(np.float32), m.sample_rate)

        _need_voice()
        voice = {}

        def run(text):
            mtime = os.path.getmtime(VOICE)  # re-clone when a new sample is recorded
            if voice.get("mtime") != mtime:
                voice.update(mtime=mtime, state=m.get_state_for_audio_prompt(VOICE))
            return m.generate_audio(voice["state"], text).numpy().astype(np.float32), m.sample_rate

        run("Ready.")  # clone the voice now, not on the first live line
        return run

    if engine == "chatterbox":
        from chatterbox.mtl_tts import ChatterboxMultilingualTTS

        _need_voice()
        m = ChatterboxMultilingualTTS.from_pretrained(device=DEVICE)
        # cfg_weight=0: the sample is in the speaker's language; stops its accent leaking into the target.
        return lambda text: (
            m.generate(text, language_id=tgt, audio_prompt_path=VOICE, cfg_weight=0).squeeze(0).numpy().astype(np.float32),
            m.sr,
        )

    raise ValueError(f"unknown dub engine {engine!r}")


LOADERS = {"stt": _load_stt, "mt": _load_mt, "tts": _load_tts}
# One lock per kind: STT keeps decoding partials while translation or TTS run in their own threads.
# Each model object is still used by one thread at a time (none of the engines are thread-safe).
_locks = {kind: threading.Lock() for kind in LOADERS}


def _model(kind, key):  # caller holds _locks[kind]
    # ponytail: one model per kind; two tabs on different settings will reload back and forth.
    if _loaded.get(kind, (None,))[0] != key:
        _loaded.pop(kind, None)  # drop the old model before loading the next one
        _loaded[kind] = (key, LOADERS[kind](*key))
    return _loaded[kind][1]


# Download progress: huggingface_hub, modelscope and moonshine_voice all draw tqdm byte bars,
# so hooking tqdm covers every engine's model download. Counted here, not read from the bar:
# faster-whisper passes a disabled bar class, and HF disables bars off-TTY (always, in Docker);
# a disabled bar never advances its own counter. HF's xet bars start at total=0 and fill it in
# later, so the total is read at poll time.
_bars = {}  # id(bar) -> [bytes done, bar] for the load in progress
_tqdm_init, _tqdm_update = tqdm.std.tqdm.__init__, tqdm.std.tqdm.update
# HF xet draws two bars per download with the same total: network bytes ("Downloading bytes",
# smooth) and bytes written ("Reconstructing…", jumps when buffers flush). Count only the first.
def _shadow_bar(desc):
    return str(desc or "").startswith("Reconstructing")


def _track_init(self, *args, **kwargs):
    _tqdm_init(self, *args, **kwargs)
    if kwargs.get("unit") == "B" and not _shadow_bar(kwargs.get("desc")):
        _bars[id(self)] = [kwargs.get("initial") or 0, self]


def _track_update(self, n=1):
    if id(self) in _bars:
        _bars[id(self)][0] += n or 0
    return _tqdm_update(self, n)


tqdm.std.tqdm.__init__, tqdm.std.tqdm.update = _track_init, _track_update


def download_progress():
    # ponytail: totals grow as each file starts, so the % can dip when a big file begins.
    bars = [(done, getattr(bar, "total", 0) or 0) for done, bar in list(_bars.values())]
    bars = [(min(done, total), total) for done, total in bars if total > 0]
    return sum(d for d, _ in bars), sum(t for _, t in bars)


def warm(kind, key):
    with _locks[kind]:
        _bars.clear()
        try:
            _model(kind, key)
        finally:
            _bars.clear()


async def load(kind, key, name, send):
    """warm() in a thread, sending download progress to the client every 0.5 s."""
    job = asyncio.ensure_future(asyncio.to_thread(warm, kind, key))
    last = None
    while not job.done():
        await asyncio.wait([job], timeout=0.5)
        done, total = download_progress()
        if total and (done, total) != last:
            last = (done, total)
            mb = f"{done / 2**20:.0f} / {total / 2**20:.0f} MB"
            await send({"type": "progress", "done": done, "total": total,
                        "message": f"Downloading {name}… {100 * done // total}% ({mb})"})
    job.result()  # re-raise a load error


def run(kind, key, *args):
    with _locks[kind]:
        return _model(kind, key)(*args)


def resample(x, rate):
    # ponytail: linear interpolation, no anti-alias filter. Browsers normally honour the
    # 16 kHz AudioContext so this rarely runs; use scipy.signal.resample_poly if it matters.
    if rate == RATE or not x.size:
        return x
    n = int(len(x) * RATE / rate)
    return np.interp(np.linspace(0, len(x), n, endpoint=False), np.arange(len(x)), x).astype(np.float32)


def save_voice(path, audio):
    """Write mono 16 kHz float32 PCM as a 16-bit WAV (capped at MAX_VOICE_S), atomically."""
    audio = np.clip(audio[: MAX_VOICE_S * RATE], -1, 1)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with wave.open(path + ".tmp", "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes((audio * 32767).astype("<i2").tobytes())
    os.replace(path + ".tmp", path)


class Segmenter:
    """RMS voice gate: emits an utterance after `silence_s` of quiet, or at `max_s`.

    It only decides utterance boundaries. `pending()` exposes the utterance still being spoken
    (the rolling buffer) so partial captions can be decoded before the boundary arrives.
    `count` is the index of the current utterance; it goes up on every boundary, including
    utterances dropped as too short, so callers can tell "ended" from "still talking".
    """

    # ponytail: energy gate, not a neural VAD. Noisy rooms need a higher threshold (Settings slider);
    # swap in silero-vad if that isn't enough. Cutting at max_s can split a word.
    def __init__(self, threshold=0.01, silence_s=0.6, max_s=6.0, min_s=0.3):
        self.threshold = threshold
        self.silence, self.max, self.min = int(silence_s * RATE), int(max_s * RATE), int(min_s * RATE)
        self.buf, self.quiet, self.prev = [], 0, None
        self.count = 0

    def pending(self):
        """Audio of the utterance in progress (pre-roll included), or None between utterances."""
        return np.concatenate(self.buf) if self.buf else None

    def feed(self, chunk):
        loud = chunk.size > 0 and float(np.sqrt(np.mean(chunk * chunk))) > self.threshold
        if not self.buf and not loud:
            self.prev = chunk
            return []
        if not self.buf and self.prev is not None:
            self.buf.append(self.prev)  # pre-roll so the first syllable isn't clipped
        self.buf.append(chunk)
        self.quiet = 0 if loud else self.quiet + chunk.size
        total = sum(c.size for c in self.buf)
        if self.quiet < self.silence and total < self.max:
            return []
        audio, speech = np.concatenate(self.buf), total - self.quiet
        self.buf, self.quiet, self.prev = [], 0, None
        self.count += 1
        return [audio] if speech >= self.min else []


async def record_voice(ws, rate, send):
    chunks, n = [], 0
    async for msg in ws:
        if isinstance(msg, bytes):
            if n < MAX_VOICE_S * RATE:
                chunks.append(resample(np.frombuffer(msg, np.float32), rate))
                n += chunks[-1].size
        elif msg == "save":
            if n < RATE * 3:
                await send({"type": "error", "message": "Voice sample too short; speak for the full 10 s"})
            else:
                await asyncio.to_thread(save_voice, VOICE, np.concatenate(chunks))
                await send({"type": "saved"})
            return


async def handle(ws):
    q = parse_qs(urlparse(ws.request.path).query)

    def arg(name, default=""):
        return q.get(name, [default])[0]

    async def send(msg):
        await ws.send(json.dumps(msg))

    engine, language, target = arg("engine", "moonshine"), arg("language"), arg("target")
    model_name = arg("model") or DEFAULT_MODEL.get(engine, "")
    stt_key = (engine, model_name, (language or "en") if engine == "moonshine" else "")
    mt_key = (arg("translator", "argos"), language, target) if target and target != language else None
    tts_key = (arg("dub"), target) if target and arg("dub") else None
    stages = [("stt", stt_key, f"{engine} {model_name}")]
    if mt_key:
        stages.append(("mt", mt_key, f"{mt_key[0]} translator"))
    if tts_key:
        stages.append(("tts", tts_key, f"{tts_key[0]} voice"))
    name = engine
    try:
        rate = int(arg("rate", str(RATE)))
        mode = arg("mode")
        if mode == "voice":
            await record_voice(ws, rate, send)
            return
        if mode == "sample":  # play back the recorded voice: one binary frame of WAV bytes
            if not os.path.exists(VOICE):
                await send({"type": "error", "message": "No voice sample recorded yet"})
            else:
                with open(VOICE, "rb") as f:
                    await ws.send(f.read())
            return
        if mode == "status":
            stage_info = []
            for kind, key, stage_name in stages:
                in_ram = _loaded.get(kind, (None,))[0] == key
                on_disk = in_ram or is_stage_cached(kind, key)
                stage_info.append({"kind": kind, "name": stage_name, "loaded": in_ram, "cached": on_disk})
            await send({
                "type": "status_info",
                "loaded": all(s["loaded"] for s in stage_info),
                "cached": all(s["cached"] for s in stage_info),
                "stages": stage_info,
            })
            return
        seg = Segmenter(float(arg("threshold", "0.01")))
        for kind, key, name in stages:
            if _loaded.get(kind, (None,))[0] == key:
                continue
            if is_stage_cached(kind, key):
                await send({"type": "status", "message": f"Loading {name} from local cache…"})
            else:
                await send({"type": "status", "message": f"Downloading {name} (first run only; saved to /models)…"})
            await load(kind, key, name, send)
        await send({"type": "ready"})
    except ConnectionClosed:
        return
    except Exception as e:
        try:
            await send({"type": "error", "message": f"{name}: {e}"})
        except ConnectionClosed:
            pass
        return

    # Three workers joined by queues, so STT never waits on translation or TTS:
    #   receive loop --finals--> stt_loop --post()--> mt_worker --tts_q--> tts_worker
    # ponytail: unbounded queues; if the CPU can't keep up, finals and dub lag (partials are skipped,
    # not queued). Pick smaller models or turn the dub off.
    finals = asyncio.Queue()
    mt_q = asyncio.Queue() if mt_key else None
    tts_q = asyncio.Queue() if tts_key else None

    def post(cid, text):  # hand a final line to translation, or straight to TTS (target == language)
        if mt_q:
            mt_q.put_nowait((cid, text))
        elif tts_q:
            tts_q.put_nowait((cid, text))

    async def mt_worker():  # finals only
        while True:
            cid, text = await mt_q.get()
            try:
                text = (await asyncio.to_thread(run, "mt", mt_key, text)).strip()
                if not text:
                    continue
                await send({"type": "translation", "id": cid, "text": text})
                if tts_q:
                    tts_q.put_nowait((cid, text))
            except ConnectionClosed:
                return
            except Exception as e:
                await send({"type": "error", "message": f"{mt_key[0]}: {e}"})

    async def tts_worker():  # finals only (translated when a translator is on)
        while True:
            _, text = await tts_q.get()
            try:
                pcm, sr = await asyncio.to_thread(run, "tts", tts_key, text)
                await send({"type": "audio", "rate": sr})
                await ws.send(pcm.tobytes())
            except ConnectionClosed:
                return
            except Exception as e:
                await send({"type": "error", "message": f"{tts_key[0]}: {e}"})

    async def decode(audio):
        return await asyncio.to_thread(run, "stt", stt_key, audio, language)

    tasks = [asyncio.create_task(stt_loop(seg, finals, decode, send, post, engine))]
    tasks += [asyncio.create_task(w()) for q, w in ((mt_q, mt_worker), (tts_q, tts_worker)) if q]
    try:
        async for msg in ws:
            if isinstance(msg, bytes):
                n = seg.count
                done = seg.feed(resample(np.frombuffer(msg, np.float32), rate))
                if seg.count != n:  # utterance n ended; None = too short, dropped
                    finals.put_nowait((n, done[0] if done else None))
    except ConnectionClosed:
        pass  # client went away (camera switch, tab closed): normal
    finally:
        for t in tasks:
            t.cancel()


def caption_id(n):
    return f"utterance-{n}"


async def stt_loop(seg, finals, decode, send, post, name="stt", every=PARTIAL_S):
    """STT worker: turns audio into `partial` and `final` caption messages.

    Engine-agnostic: `decode(audio) -> text` is any batch transcriber. A streaming engine can
    replace this loop as long as it sends the same messages.

    Per utterance n (id "utterance-n"):
      speaking  -- every `every` s, if the buffer grew: decode it all -> partial(rev+1) when text changed
      boundary  -- Segmenter queues (n, audio) -> final(n) with the full-utterance decode -> post()
      dropped   -- Segmenter queues (n, None), or the final decode is empty: an empty final is sent
                   only if partials were shown, so the client can clear its live line.
    Finals are always drained before the next partial, so partial(n) never follows final(n).
    """
    revision, said, decoded = 0, "", 0  # utterance in progress: last revision, its text, samples decoded
    shown = -1  # newest utterance that got a partial
    clock = asyncio.get_running_loop().time
    tick = clock() + every
    try:
        while True:
            try:
                # Queued finals first; otherwise wait for the next tick of a fixed clock, so partials
                # come every max(every, decode time) rather than every + decode time.
                n, audio = (finals.get_nowait() if not finals.empty()
                            else await asyncio.wait_for(finals.get(), max(0, tick - clock())))
            except asyncio.TimeoutError:
                tick = max(tick + every, clock())  # a decode that overran starts the next one at once, no burst
                n, audio = seg.count, seg.pending()
                if audio is None or audio.size < seg.min or audio.size == decoded:
                    continue  # nothing new to say
                decoded = audio.size
                try:
                    text = (await decode(audio)).strip()
                except Exception:
                    continue  # the final decode reports the error
                if seg.count != n or not text or text == said:
                    continue  # utterance ended while decoding (its final is queued), or no change
                revision, said, shown = revision + 1, text, n
                await send({"type": "partial", "id": caption_id(n), "revision": revision, "text": text})
                continue
            revision, said, decoded = 0, "", 0
            try:
                text = (await decode(audio)).strip() if audio is not None else ""
            except Exception as e:
                await send({"type": "error", "message": f"{name}: {e}"})
                text = ""
            if text or shown == n:
                await send({"type": "final", "id": caption_id(n), "text": text})
            if text:
                post(caption_id(n), text)
    except ConnectionClosed:
        return  # client went away


async def main():
    from websockets.asyncio.server import serve

    async with serve(handle, "0.0.0.0", PORT, max_size=2**20):
        print(f"CamStudio STT listening on :{PORT} (device={DEVICE})", flush=True)
        await asyncio.get_running_loop().create_future()


if __name__ == "__main__":
    asyncio.run(main())
