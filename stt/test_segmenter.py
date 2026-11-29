"""Model-free check of the voice gate, resampler, Argos routing and voice-sample WAV: python stt/test_segmenter.py"""
import os
import tempfile
import wave

import numpy as np

from server import (
    MAX_VOICE_S,
    POCKET_LANG,
    POCKET_STOCK_VOICE,
    RATE,
    Segmenter,
    _funasr_local_path,
    argos_route,
    is_stage_cached,
    resample,
    save_voice,
)

chunk = RATE // 4  # 250 ms, like the browser sends
silence = np.zeros(chunk, np.float32)
speech = (0.1 * np.sin(np.linspace(0, 400 * np.pi, chunk))).astype(np.float32)


def run(chunks, **kw):
    seg = Segmenter(**kw)
    return [a for c in chunks for a in seg.feed(c)]


# Silence alone never emits.
assert run([silence] * 20) == []

# 1 s of speech then silence -> one utterance including the pre-roll chunk.
out = run([silence] * 2 + [speech] * 4 + [silence] * 4)
assert len(out) == 1, out
assert len(out[0]) == chunk * (1 + 4 + 3), len(out[0])  # pre-roll + speech + 750 ms silence trigger

# A click shorter than min_s is dropped.
assert run([speech[: RATE // 10]] + [silence] * 4, min_s=0.3) == []

# Non-stop speech is cut at max_s.
out = run([speech] * 30, max_s=2.0)
assert len(out) == 3 and all(len(a) == RATE * 2 for a in out), [len(a) for a in out]

# 48 kHz -> 16 kHz keeps duration.
assert len(resample(np.zeros(48000, np.float32), 48000)) == RATE

# Argos: direct pair wins, else pivot through English, else a clear error.
pairs = {("en", "es"), ("es", "en"), ("en", "hi"), ("de", "es")}
assert argos_route("de", "es", pairs) == [("de", "es")]
assert argos_route("es", "hi", pairs) == [("es", "en"), ("en", "hi")]
try:
    argos_route("ja", "hi", pairs)
    raise AssertionError("expected ValueError")
except ValueError:
    pass

# Voice sample: float32 -> 16-bit WAV, clipped, capped at MAX_VOICE_S.
with tempfile.TemporaryDirectory() as d:
    path = os.path.join(d, "voices", "speaker.wav")
    save_voice(path, np.full(RATE * (MAX_VOICE_S + 5), 2.0, np.float32))
    with wave.open(path) as w:
        assert (w.getnchannels(), w.getsampwidth(), w.getframerate()) == (1, 2, RATE)
        assert w.getnframes() == RATE * MAX_VOICE_S
        assert np.frombuffer(w.readframes(10), "<i2").tolist() == [32767] * 10
    assert not os.path.exists(path + ".tmp")

# Download progress: byte bars are summed, other tqdm bars (inference "it", file counts) ignored.
import io
from tqdm import tqdm
from server import _bars, download_progress

_bars.clear()
a = tqdm(total=100, unit="B", file=io.StringIO())
b = tqdm(total=300, unit="B", file=io.StringIO())
c = tqdm(total=5, unit="it", file=io.StringIO())
d = tqdm(total=200, unit="B", disable=True)  # faster-whisper / HF in Docker: bar is silenced
a.update(100)
b.update(50)
c.update(5)
d.update(80)
e = tqdm(total=0, unit="B", disable=True, desc="Downloading bytes")  # HF xet: total filled in later
f = tqdm(total=0, unit="B", disable=True, desc="Reconstructing (incomplete total...)")  # shadows e
e.update(10)
f.update(10)
assert download_progress() == (230, 600), download_progress()
e.total = f.total = 40
assert download_progress() == (240, 640), download_progress()
for bar in (a, b, c, d, e, f):
    bar.close()

# Every Pocket language has a stock voice for the no-HF_TOKEN fallback.
assert POCKET_STOCK_VOICE.keys() == POCKET_LANG.keys()

# Local disk cache detection for FunASR / Whisper / Moonshine.
with tempfile.TemporaryDirectory() as d:
    os.environ["MODELSCOPE_CACHE"] = os.path.join(d, "modelscope")
    os.environ["HF_HOME"] = os.path.join(d, "huggingface")
    os.environ["XDG_CACHE_HOME"] = d
    assert _funasr_local_path("iic/SenseVoiceSmall") is None
    assert not is_stage_cached("stt", ("funasr", "iic/SenseVoiceSmall", ""))
    sv_dir = os.path.join(os.environ["MODELSCOPE_CACHE"], "models", "iic", "SenseVoiceSmall")
    os.makedirs(sv_dir)
    with open(os.path.join(sv_dir, "model.pt"), "wb") as fh:
        fh.write(b"ok")
    assert _funasr_local_path("iic/SenseVoiceSmall") == sv_dir
    assert is_stage_cached("stt", ("funasr", "iic/SenseVoiceSmall", ""))

    assert not is_stage_cached("stt", ("whisper", "tiny", ""))
    w_snap = os.path.join(os.environ["HF_HOME"], "hub", "models--Systran--faster-whisper-tiny", "snapshots", "main")
    os.makedirs(w_snap)
    with open(os.path.join(w_snap, "model.bin"), "wb") as fh:
        fh.write(b"ok")
    assert is_stage_cached("stt", ("whisper", "tiny", ""))

    assert not is_stage_cached("stt", ("moonshine", "tiny", "en"))
    os.makedirs(os.path.join(d, "moonshine_voice", "download.moonshine.ai", "model", "tiny-en"))
    assert is_stage_cached("stt", ("moonshine", "tiny", "en"))

# Partial -> final caption flow, with a fake engine that "hears" one word per 250 ms of audio.
import asyncio
from server import stt_loop

WORDS = "today we are discussing".split()


async def captions(chunks):
    seg, finals, sent, posted = Segmenter(), asyncio.Queue(), [], []

    async def send(m):
        sent.append(m)

    async def decode(a):
        return " ".join(WORDS[: a.size // chunk])

    task = asyncio.create_task(stt_loop(seg, finals, decode, send, lambda *p: posted.append(p), every=0.005))
    for c in chunks:  # same boundary handling as handle()
        n = seg.count
        done = seg.feed(c)
        if seg.count != n:
            finals.put_nowait((n, done[0] if done else None))
        await asyncio.sleep(0.03)  # give the partial ticker a turn per chunk
    await asyncio.sleep(0.05)
    task.cancel()
    return sent, posted


sent, posted = asyncio.run(captions([silence] * 2 + [speech] * 4 + [silence] * 4))
partials, final = sent[:-1], sent[-1]
assert partials and all(m["type"] == "partial" and m["id"] == "utterance-0" for m in partials), sent
assert [m["revision"] for m in partials] == list(range(1, len(partials) + 1)), sent  # no repeats for unchanged text
assert final == {"type": "final", "id": "utterance-0", "text": "today we are discussing"}, final
assert posted == [("utterance-0", "today we are discussing")], posted  # only finals reach translation / TTS

# A click too short to keep, after a partial was shown: an empty final clears the live line, nothing posted.
sent, posted = asyncio.run(captions([speech[: RATE // 10]] + [silence] * 4))
assert sent[0]["type"] == "partial" and sent[-1] == {"type": "final", "id": "utterance-0", "text": ""}, sent
assert posted == []

print("ok")
