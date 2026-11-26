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
    argos_route,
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

print("ok")
