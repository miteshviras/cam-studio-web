import { useSyncExternalStore } from 'react';

// Live subtitles: browser audio -> /stt (server.mjs proxy) -> stt/ sidecar container.

export type SttEngine = 'moonshine' | 'whisper' | 'funasr';

export interface SttSettings {
  enabled: boolean;
  engine: SttEngine;
  model: string;
  language: string; // '' = auto-detect (Whisper, FunASR)
  threshold: number; // voice gate RMS level; raise it in noisy rooms
}

type Option = { value: string; label: string };

export const STT_ENGINES: Record<
  SttEngine,
  { label: string; blurb: string; models: Option[]; languages: Option[] | null }
> = {
  moonshine: {
    label: 'Moonshine',
    blurb: 'Best for old CPUs. Runs on ONNX Runtime, no GPU or API key. 10 languages.',
    models: [
      { value: 'tiny', label: 'tiny — fastest, lowest RAM' },
      { value: 'base', label: 'base' },
      { value: 'tiny-streaming', label: 'tiny-streaming' },
      { value: 'base-streaming', label: 'base-streaming' },
      { value: 'small-streaming', label: 'small-streaming' },
      { value: 'medium-streaming', label: 'medium-streaming — English only' },
    ],
    languages: [
      { value: 'en', label: 'English' },
      { value: 'es', label: 'Spanish' },
      { value: 'ar', label: 'Arabic' },
      { value: 'zh', label: 'Chinese' },
      { value: 'de', label: 'German' },
      { value: 'ja', label: 'Japanese' },
      { value: 'ko', label: 'Korean' },
      { value: 'tl', label: 'Tagalog' },
      { value: 'uk', label: 'Ukrainian' },
      { value: 'vi', label: 'Vietnamese' },
    ],
  },
  whisper: {
    label: 'Faster Whisper',
    blurb: '99+ languages. int8 on CPU (use tiny/base on old machines), float16 on an NVIDIA GPU.',
    models: [
      { value: 'tiny', label: 'tiny — fastest' },
      { value: 'base', label: 'base — good on old CPUs' },
      { value: 'small', label: 'small' },
      { value: 'medium', label: 'medium' },
      { value: 'large-v3', label: 'large-v3 — GPU recommended' },
    ],
    languages: null, // free text: any Whisper language code
  },
  funasr: {
    label: 'FunASR SenseVoice',
    blurb: 'Fast non-autoregressive model, strong on Chinese, Cantonese, English, Japanese and Korean.',
    models: [{ value: 'iic/SenseVoiceSmall', label: 'SenseVoiceSmall' }],
    languages: [
      { value: '', label: 'Auto-detect' },
      { value: 'zh', label: 'Chinese' },
      { value: 'yue', label: 'Cantonese' },
      { value: 'en', label: 'English' },
      { value: 'ja', label: 'Japanese' },
      { value: 'ko', label: 'Korean' },
    ],
  },
};

export const DEFAULT_STT: SttSettings = {
  enabled: false,
  engine: 'moonshine',
  model: 'tiny',
  language: 'en',
  threshold: 0.01,
};

// Settings live in this browser's localStorage and sync across tabs (settings page <-> studio).
// ponytail: per-browser settings; move to server.mjs if several director machines must share them.
const KEY = 'camstudio.stt';
let cache: { raw: string | null; value: SttSettings } = { raw: null, value: DEFAULT_STT };
const listeners = new Set<() => void>();

function readSettings(): SttSettings {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {}
  if (raw !== cache.raw) {
    let value = DEFAULT_STT;
    try {
      value = { ...DEFAULT_STT, ...JSON.parse(raw || '{}') };
    } catch {}
    cache = { raw, value };
  }
  return cache.value;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener('storage', cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', cb);
  };
}

export function saveSttSettings(patch: Partial<SttSettings>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readSettings(), ...patch }));
  } catch {}
  listeners.forEach(l => l());
}

export const useSttSettings = () => useSyncExternalStore(subscribe, readSettings, () => DEFAULT_STT);

export type SttEvent =
  | { type: 'status' | 'error'; message: string }
  | { type: 'ready' }
  | { type: 'final'; text: string };

export function sttSocketUrl(s: SttSettings, rate = 16000) {
  const params = new URLSearchParams({
    engine: s.engine,
    model: s.model,
    language: s.language,
    threshold: String(s.threshold),
    rate: String(rate),
  });
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/stt?${params}`;
}

// AudioWorklet that forwards raw mono samples to the main thread.
const TAP = `registerProcessor('pcm-tap', class extends AudioWorkletProcessor {
  process(inputs) { const ch = inputs[0][0]; if (ch) this.port.postMessage(ch.slice(0)); return true; }
});`;

/** Streams the stream's audio to the STT sidecar. Returns a stop function. */
export function startStt(stream: MediaStream, s: SttSettings, onEvent: (e: SttEvent) => void): () => void {
  if (!stream.getAudioTracks().length) {
    onEvent({ type: 'error', message: 'Live camera has no audio' });
    return () => {};
  }
  let stopped = false;
  let failed = false;
  let ready = false;
  const ctx = new AudioContext({ sampleRate: 16000 });
  const ws = new WebSocket(sttSocketUrl(s, ctx.sampleRate));
  const fail = (message: string) => {
    failed = true;
    onEvent({ type: 'error', message });
  };

  ws.onmessage = e => {
    const msg = JSON.parse(e.data) as SttEvent;
    if (msg.type === 'ready') ready = true;
    if (msg.type === 'error') failed = true;
    onEvent(msg);
  };
  ws.onclose = () => {
    if (!stopped && !failed) fail('STT service disconnected');
  };

  (async () => {
    try {
      if (!ctx.audioWorklet) throw new Error('needs localhost or HTTPS');
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' })));
      if (stopped) return;
      await ctx.resume();
      const tap = new AudioWorkletNode(ctx, 'pcm-tap');
      let pending: Float32Array[] = [];
      let n = 0;
      tap.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
        if (!ready || ws.readyState !== WebSocket.OPEN) return; // drop audio while the model loads
        pending.push(data);
        n += data.length;
        if (n < 4096) return; // ~256 ms per message
        const out = new Float32Array(n);
        let o = 0;
        for (const c of pending) {
          out.set(c, o);
          o += c.length;
        }
        pending = [];
        n = 0;
        ws.send(out.buffer);
      };
      ctx.createMediaStreamSource(stream).connect(tap);
      tap.connect(ctx.destination); // outputs silence; keeps the node pulled by the audio graph
    } catch (e) {
      if (!stopped) fail(`Audio capture failed: ${(e as Error).message}`);
    }
  })();

  return () => {
    stopped = true;
    ws.close();
    ctx.close().catch(() => {});
  };
}
