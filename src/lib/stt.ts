import { useSyncExternalStore } from 'react';

// Live subtitles: browser audio -> /stt (server.mjs proxy) -> stt/ sidecar container.
// Optionally the sidecar also translates each line and speaks it in the speaker's cloned voice.

export type SttEngine = 'moonshine' | 'whisper' | 'funasr';
export type Translator = 'argos' | 'openrouter';
export type DubEngine = 'pocket' | 'chatterbox';

export interface SttSettings {
  enabled: boolean;
  engine: SttEngine;
  model: string;
  language: string; // '' = auto-detect (Whisper, FunASR)
  threshold: number; // voice gate RMS level; raise it in noisy rooms
  target: string; // translate subtitles into this language; '' = off
  translator: Translator;
  dub: DubEngine | ''; // speak the translation in the cloned voice; '' = off
  dubLive: boolean; // live on/off for the dub (studio header); off = original audio, no TTS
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

export const TRANSLATORS: Record<Translator, { label: string; blurb: string }> = {
  argos: {
    label: 'Argos Translate',
    blurb: 'Offline on this machine, ~200 MB RAM per language pair. Needs a fixed STT language.',
  },
  openrouter: {
    label: 'OpenRouter',
    blurb: 'Cloud LLM: best quality and the widest language coverage. Sends subtitle text to openrouter.ai; needs OPENROUTER_API_KEY in .env.',
  },
};

export const TARGET_LANGUAGES: Option[] = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Spanish' },
  { value: 'fr', label: 'French' },
  { value: 'de', label: 'German' },
  { value: 'it', label: 'Italian' },
  { value: 'pt', label: 'Portuguese' },
  { value: 'nl', label: 'Dutch' },
  { value: 'pl', label: 'Polish' },
  { value: 'ru', label: 'Russian' },
  { value: 'sv', label: 'Swedish' },
  { value: 'el', label: 'Greek' },
  { value: 'tr', label: 'Turkish' },
  { value: 'ar', label: 'Arabic' },
  { value: 'he', label: 'Hebrew' },
  { value: 'hi', label: 'Hindi' },
  { value: 'bn', label: 'Bengali' },
  { value: 'gu', label: 'Gujarati' },
  { value: 'mr', label: 'Marathi' },
  { value: 'ta', label: 'Tamil' },
  { value: 'te', label: 'Telugu' },
  { value: 'ur', label: 'Urdu' },
  { value: 'zh', label: 'Chinese' },
  { value: 'ja', label: 'Japanese' },
  { value: 'ko', label: 'Korean' },
  { value: 'id', label: 'Indonesian' },
  { value: 'ms', label: 'Malay' },
  { value: 'th', label: 'Thai' },
  { value: 'vi', label: 'Vietnamese' },
];

export const DUB_ENGINES: Record<DubEngine, { label: string; blurb: string; languages: string[] }> = {
  pocket: {
    label: 'Pocket TTS',
    blurb: 'Kyutai, 100M params, real-time on an old CPU with 2 cores. European languages only. Uses a stock voice unless HF_TOKEN is set in .env (cloning weights are gated on Hugging Face).',
    languages: ['en', 'fr', 'de', 'pt', 'it', 'es', 'nl'],
  },
  chatterbox: {
    label: 'Chatterbox Multilingual',
    blurb: 'Resemble AI, 500M params, 23 languages incl. Hindi, Chinese, Japanese, Korean, Arabic. Needs an NVIDIA GPU (STT_DEVICE=cuda) to keep up live.',
    languages: ['ar', 'da', 'de', 'el', 'en', 'es', 'fi', 'fr', 'he', 'hi', 'it', 'ja', 'ko', 'ms', 'nl', 'no', 'pl', 'pt', 'ru', 'sv', 'sw', 'tr', 'zh'],
  },
};

export const DEFAULT_STT: SttSettings = {
  enabled: false,
  engine: 'moonshine',
  model: 'tiny',
  language: 'en',
  threshold: 0.01,
  target: '',
  translator: 'argos',
  dub: '',
  dubLive: true,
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

/** True when the dub is playing, so the original audio must be muted. */
export const isDubbing = (s: SttSettings) => s.enabled && !!s.target && !!s.dub && s.dubLive;

export type SttCacheStatus = {
  loaded: boolean;
  cached: boolean;
  stages: Array<{ kind: string; name: string; loaded: boolean; cached: boolean }>;
};

export type SttEvent =
  | { type: 'status' | 'error'; message: string }
  | { type: 'status_info'; loaded: boolean; cached: boolean; stages: SttCacheStatus['stages'] }
  | { type: 'progress'; message: string; done: number; total: number } // model download, in bytes
  | { type: 'ready' | 'saved' }
  // Engine-agnostic caption protocol. `id` names one utterance (unique per connection).
  // partial: the line still being spoken; a newer revision replaces it and may correct earlier words.
  | { type: 'partial'; id: string; revision: number; text: string }
  // final: that utterance is done and replaces its partials. text '' = drop the live line.
  // translation: of a final (never a partial), matched by id. id is optional for older sidecars.
  | { type: 'final' | 'translation'; id?: string; text: string };

const socketUrl = (params: Record<string, string>) =>
  `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/stt?${new URLSearchParams(params)}`;

export function sttSocketUrl(s: SttSettings, rate = 16000, mode?: 'status' | 'voice') {
  return socketUrl({
    ...(mode ? { mode } : {}),
    engine: s.engine,
    model: s.model,
    language: s.language,
    threshold: String(s.threshold),
    rate: String(rate),
    target: s.target,
    translator: s.translator,
    dub: s.target && s.dubLive ? s.dub : '', // dub switched off live: the sidecar skips TTS
  });
}

/** Checks whether the selected STT / translation / dub models are already cached on disk or loaded in RAM. */
export function checkSttStatus(s: SttSettings): Promise<SttCacheStatus> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(sttSocketUrl(s, 16000, 'status'));
    let settled = false;
    ws.onmessage = e => {
      const msg = JSON.parse(e.data) as SttEvent;
      if (msg.type === 'status_info') {
        settled = true;
        ws.close();
        resolve({ loaded: msg.loaded, cached: msg.cached, stages: msg.stages });
      } else if (msg.type === 'error') {
        settled = true;
        ws.close();
        reject(new Error(msg.message));
      }
    };
    ws.onerror = () => {
      if (!settled) {
        settled = true;
        reject(new Error('STT service unreachable'));
      }
    };
    ws.onclose = () => {
      if (!settled) {
        settled = true;
        reject(new Error('STT service disconnected'));
      }
    };
  });
}

// AudioWorklet that forwards raw mono samples to the main thread.
const TAP = `registerProcessor('pcm-tap', class extends AudioWorkletProcessor {
  process(inputs) { const ch = inputs[0][0]; if (ch) this.port.postMessage(ch.slice(0)); return true; }
});`;

/** Chrome keeps an AudioContext made before any click suspended (autoplay policy): start it on the next click or key. */
function resumeOnGesture(ctx: AudioContext) {
  const go = () => {
    ctx.resume().catch(() => {});
  };
  go();
  if (ctx.state === 'running') return;
  for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, go, { once: true, capture: true });
}

const CLICK_TO_START = 'Click anywhere in the studio to start subtitle audio';

/** Feeds the stream's audio to `onChunk` in ~256 ms float32 batches at ctx.sampleRate. */
async function tapAudio(ctx: AudioContext, stream: MediaStream, onChunk: (pcm: Float32Array<ArrayBuffer>) => void) {
  if (!ctx.audioWorklet) throw new Error('needs localhost or HTTPS');
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' })));
  resumeOnGesture(ctx); // not awaited: resume() stays pending until the user clicks
  const tap = new AudioWorkletNode(ctx, 'pcm-tap');
  let pending: Float32Array[] = [];
  let n = 0;
  tap.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
    pending.push(data);
    n += data.length;
    if (n < 4096) return;
    const out = new Float32Array(n);
    let o = 0;
    for (const c of pending) {
      out.set(c, o);
      o += c.length;
    }
    pending = [];
    n = 0;
    onChunk(out);
  };
  ctx.createMediaStreamSource(stream).connect(tap);
  tap.connect(ctx.destination); // outputs silence; keeps the node pulled by the audio graph
}

/** Streams the stream's audio to the STT sidecar and plays any dub it returns. Returns a stop function. */
export function startStt(stream: MediaStream, s: SttSettings, onEvent: (e: SttEvent) => void): () => void {
  if (!stream.getAudioTracks().length) {
    onEvent({ type: 'error', message: 'Live camera has no audio' });
    return () => {};
  }
  if (typeof window === 'undefined' || !window.isSecureContext || typeof AudioWorkletNode === 'undefined') {
    onEvent({ type: 'error', message: 'Audio capture requires localhost or HTTPS' });
    return () => {};
  }
  let stopped = false;
  let failed = false;
  let ready = false;
  const ctx = new AudioContext({ sampleRate: 16000 });
  const ws = new WebSocket(sttSocketUrl(s, ctx.sampleRate));
  ws.binaryType = 'arraybuffer';
  const fail = (message: string) => {
    failed = true;
    onEvent({ type: 'error', message });
  };

  // Dub playback: its own context at the device rate (the 16 kHz capture context would muffle it),
  // lines queued back to back.
  let out: AudioContext | null = null;
  let dubRate = 24000;
  let playAt = 0;
  const play = (pcm: Float32Array<ArrayBuffer>) => {
    if (!pcm.length) return;
    if (!out) resumeOnGesture((out = new AudioContext()));
    const buf = out.createBuffer(1, pcm.length, dubRate);
    buf.copyToChannel(pcm, 0);
    const src = out.createBufferSource();
    src.buffer = buf;
    src.connect(out.destination);
    playAt = Math.max(out.currentTime, playAt);
    src.start(playAt);
    playAt += buf.duration;
  };

  ws.onmessage = e => {
    if (e.data instanceof ArrayBuffer) return play(new Float32Array(e.data));
    const msg = JSON.parse(e.data) as SttEvent | { type: 'audio'; rate: number };
    if (msg.type === 'audio') {
      dubRate = msg.rate;
      return;
    }
    if (msg.type === 'ready') ready = true;
    if (msg.type === 'error') failed = true;
    onEvent(msg);
    if (msg.type === 'ready' && ctx.state === 'suspended') onEvent({ type: 'status', message: CLICK_TO_START });
  };
  ctx.onstatechange = () => {
    if (ready && ctx.state === 'running') onEvent({ type: 'ready' }); // clears the click hint
  };
  ws.onclose = () => {
    if (!stopped && !failed) fail('STT service disconnected');
  };

  tapAudio(ctx, stream, pcm => {
    if (ready && ws.readyState === WebSocket.OPEN) ws.send(pcm.buffer); // drop audio while models load
  }).catch(e => {
    if (!stopped) fail(`Audio capture failed: ${(e as Error).message}`);
  });

  return () => {
    stopped = true;
    ws.close();
    ctx.close().catch(() => {});
    out?.close().catch(() => {});
  };
}

/** Fetches the recorded dub voice sample from the sidecar as a WAV blob. */
export function fetchVoiceSample(): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(socketUrl({ mode: 'sample' }));
    ws.binaryType = 'arraybuffer';
    ws.onmessage = e => {
      ws.close();
      if (e.data instanceof ArrayBuffer) resolve(new Blob([e.data], { type: 'audio/wav' }));
      else reject(new Error((JSON.parse(e.data) as { message?: string }).message || 'No voice sample'));
    };
    ws.onerror = () => reject(new Error('STT service unreachable'));
  });
}

/** Records `seconds` of mic audio and saves it on the sidecar as the dub voice. Returns a cancel function. */
export function recordVoice(seconds: number, onEvent: (e: SttEvent) => void): () => void {
  let done = false;
  let mic: MediaStream | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ws: WebSocket | null = null; // opened only once the mic is granted, so a refusal leaves no dangling socket
  const ctx = new AudioContext({ sampleRate: 16000 });
  const release = () => {
    clearTimeout(timer);
    mic?.getTracks().forEach(t => t.stop());
    ctx.close().catch(() => {});
  };
  const finish = (e: SttEvent) => {
    if (done) return;
    done = true;
    release();
    ws?.close();
    onEvent(e);
  };

  (async () => {
    try {
      if (!navigator.mediaDevices) throw new Error('needs localhost or an https:// page');
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (done) return release();
      const sock = new WebSocket(socketUrl({ mode: 'voice', rate: String(ctx.sampleRate) }));
      ws = sock;
      sock.onmessage = e => finish(JSON.parse(e.data) as SttEvent); // 'saved' or 'error'
      sock.onclose = () => finish({ type: 'error', message: 'STT service disconnected' });
      await tapAudio(ctx, mic, pcm => sock.readyState === WebSocket.OPEN && sock.send(pcm.buffer));
      onEvent({ type: 'status', message: `Recording ${seconds} s… speak naturally` });
      timer = setTimeout(() => {
        release();
        if (sock.readyState !== WebSocket.OPEN) return finish({ type: 'error', message: 'STT service unreachable' });
        sock.send('save');
        onEvent({ type: 'status', message: 'Saving voice sample…' });
      }, seconds * 1000);
    } catch (e) {
      finish({ type: 'error', message: `Microphone: ${(e as Error).message}` });
    }
  })();

  return () => {
    done = true;
    release();
    ws?.close();
  };
}
