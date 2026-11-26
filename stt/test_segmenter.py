"""Model-free check of the voice gate and resampler: python stt/test_segmenter.py"""
import numpy as np

from server import RATE, Segmenter, resample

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

print("ok")
