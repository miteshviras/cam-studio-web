// Usage: node stt_e2e.mjs <wav> <engine> <model> <language>
// Streams a 16 kHz mono int16 WAV through the studio's /stt proxy like the browser does.
import { WebSocket } from 'ws';
import fs from 'fs';
const [wav, engine, model, language = ''] = process.argv.slice(2);
const buf = fs.readFileSync(wav);
const dataAt = buf.indexOf('data') + 8;
const pcm = new Int16Array(buf.buffer.slice(buf.byteOffset + dataAt, buf.byteOffset + buf.length - ((buf.length - dataAt) % 2)));
const f32 = Float32Array.from(pcm, v => v / 32768);
const q = new URLSearchParams({ engine, model, language, threshold: '0.01', rate: '16000' });
const ws = new WebSocket(`ws://localhost:${process.env.PORT || 3000}/stt?${q}`);
const t0 = Date.now(); let sentAt = null;
const finals = [];
ws.on('error', e => { console.log('socket error', e.message); process.exit(1); });
ws.on('message', async d => {
  const m = JSON.parse(d);
  if (m.type !== 'final') console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, JSON.stringify(m));
  if (m.type === 'error') process.exit(1);
  if (m.type === 'final') { finals.push(m.text); console.log(`[final ${sentAt ? '+' + ((Date.now() - sentAt) / 1000).toFixed(2) + 's after audio end' : 'while streaming'}]`, m.text); }
  if (m.type === 'ready') {
    const chunk = 4096;
    const all = new Float32Array(f32.length + 16000 * 1.5); all.set(f32); // trailing 1.5 s silence
    for (let i = 0; i < all.length; i += chunk) { ws.send(all.slice(i, i + chunk).buffer); await new Promise(r => setTimeout(r, 64)); } // ~4x realtime
    sentAt = Date.now();
    const done = () => { console.log('TRANSCRIPT:', finals.join(' ') || '(none)'); process.exit(finals.length ? 0 : 2); };
    let last = finals.length, idle = 0;
    setInterval(() => { idle = finals.length === last ? idle + 1 : 0; last = finals.length; if ((finals.length && idle >= 8) || idle >= 120) done(); }, 1000);
  }
});
