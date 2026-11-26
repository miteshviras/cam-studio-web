"""CamStudio STT sidecar.

The studio proxies browser audio here over WebSocket:
  ws://stt:8765/?engine=moonshine&model=tiny&language=en&threshold=0.01&rate=16000
Client sends binary mono float32 PCM; server replies with JSON:
  {"type": "status"|"error", "message": ...} | {"type": "ready"} | {"type": "final", "text": ...}
"""
import asyncio
import json
import os
import threading
from urllib.parse import parse_qs, urlparse

import numpy as np
from websockets.exceptions import ConnectionClosed

RATE = 16000
DEVICE = os.environ.get("STT_DEVICE", "cpu")  # "cuda" also needs a CUDA-enabled image
PORT = int(os.environ.get("STT_PORT", "8765"))
DEFAULT_MODEL = {"moonshine": "tiny", "whisper": "base", "funasr": "iic/SenseVoiceSmall"}
NON_LATIN = {"ar", "ja", "ko", "uk", "zh"}  # Moonshine needs a higher token budget for these

_lock = threading.Lock()  # one model in RAM, one inference at a time
_loaded = (None, None)  # (key, transcribe_fn)


def _load(engine, model, language):
    if engine == "moonshine":
        from moonshine_voice import Transcriber, get_model_for_language, string_to_model_arch

        lang = language or "en"
        try:
            path, arch = get_model_for_language(lang, string_to_model_arch(model))
        except ValueError:  # that size isn't published for this language: use its default
            path, arch = get_model_for_language(lang)
        t = Transcriber(path, arch, options={"max_tokens_per_second": "13.0"} if lang in NON_LATIN else {})
        return lambda a: " ".join(line.text for line in t.transcribe_without_streaming(a.tolist(), RATE).lines)

    if engine == "whisper":
        from faster_whisper import WhisperModel

        m = WhisperModel(model, device=DEVICE, compute_type="float16" if DEVICE == "cuda" else "int8")

        def run(a):
            segments, _ = m.transcribe(a, language=language or None, beam_size=1, vad_filter=True)
            return " ".join(s.text.strip() for s in segments if s.no_speech_prob < 0.6)

        return run

    if engine == "funasr":
        from funasr import AutoModel
        from funasr.utils.postprocess_utils import rich_transcription_postprocess

        m = AutoModel(model=model, device=DEVICE, disable_update=True)
        return lambda a: rich_transcription_postprocess(
            m.generate(input=a, cache={}, language=language or "auto", use_itn=True)[0]["text"]
        )

    raise ValueError(f"unknown engine {engine!r}")


def _model(key):  # caller holds _lock
    # ponytail: one model at a time; two tabs on different engines will reload back and forth.
    global _loaded
    if _loaded[0] != key:
        _loaded = (None, None)  # drop the old model before loading the next one
        _loaded = (key, _load(*key))
    return _loaded[1]


def warm(key):
    with _lock:
        _model(key)


def transcribe(key, audio):
    with _lock:
        return _model(key)(audio).strip()


def resample(x, rate):
    # ponytail: linear interpolation, no anti-alias filter. Browsers normally honour the
    # 16 kHz AudioContext so this rarely runs; use scipy.signal.resample_poly if it matters.
    if rate == RATE or not x.size:
        return x
    n = int(len(x) * RATE / rate)
    return np.interp(np.linspace(0, len(x), n, endpoint=False), np.arange(len(x)), x).astype(np.float32)


class Segmenter:
    """RMS voice gate: emits an utterance after `silence_s` of quiet, or at `max_s`."""

    # ponytail: energy gate, not a neural VAD. Noisy rooms need a higher threshold (Settings slider);
    # swap in silero-vad if that isn't enough. Cutting at max_s can split a word.
    def __init__(self, threshold=0.01, silence_s=0.6, max_s=6.0, min_s=0.3):
        self.threshold = threshold
        self.silence, self.max, self.min = int(silence_s * RATE), int(max_s * RATE), int(min_s * RATE)
        self.buf, self.quiet, self.prev = [], 0, None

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
        return [audio] if speech >= self.min else []


async def handle(ws):
    q = parse_qs(urlparse(ws.request.path).query)

    def arg(name, default=""):
        return q.get(name, [default])[0]

    async def send(msg):
        await ws.send(json.dumps(msg))

    engine = arg("engine", "moonshine")
    key = (engine, arg("model") or DEFAULT_MODEL.get(engine, ""), arg("language"))
    try:
        rate = int(arg("rate", str(RATE)))
        seg = Segmenter(float(arg("threshold", "0.01")))
        await send({"type": "status", "message": f"Loading {engine} {key[1]} (first run downloads the model)…"})
        await asyncio.to_thread(warm, key)
    except Exception as e:
        await send({"type": "error", "message": f"{engine}: {e}"})
        return
    await send({"type": "ready"})

    queue = asyncio.Queue()

    async def worker():
        # ponytail: unbounded queue; if the CPU can't keep up, subtitles lag. Pick a smaller model.
        while True:
            audio = await queue.get()
            try:
                text = await asyncio.to_thread(transcribe, key, audio)
                if text:
                    await send({"type": "final", "text": text})
            except ConnectionClosed:
                return
            except Exception as e:
                await send({"type": "error", "message": f"{engine}: {e}"})

    task = asyncio.create_task(worker())
    try:
        async for msg in ws:
            if isinstance(msg, bytes):
                for audio in seg.feed(resample(np.frombuffer(msg, np.float32), rate)):
                    queue.put_nowait(audio)
    except ConnectionClosed:
        pass  # client went away (camera switch, tab closed): normal
    finally:
        task.cancel()


async def main():
    from websockets.asyncio.server import serve

    async with serve(handle, "0.0.0.0", PORT, max_size=2**20):
        print(f"CamStudio STT listening on :{PORT} (device={DEVICE})", flush=True)
        await asyncio.get_running_loop().create_future()


if __name__ == "__main__":
    asyncio.run(main())
