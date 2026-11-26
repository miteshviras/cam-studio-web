'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Captions, Cpu, Loader2 } from 'lucide-react';
import { STT_ENGINES, SttEngine, SttEvent, saveSttSettings, sttSocketUrl, useSttSettings } from '@/lib/stt';

const label = 'block text-[11px] font-mono uppercase tracking-wider text-[#8a90a2] mb-1.5';
const field =
  'w-full bg-[#0b0d13] border border-[#262b3a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500';

export default function SttSettingsPage() {
  const s = useSttSettings();
  const engine = STT_ENGINES[s.engine];
  const [test, setTest] = useState<{ kind: 'busy' | 'ok' | 'error'; text: string } | null>(null);

  const pickEngine = (id: SttEngine) => {
    const e = STT_ENGINES[id];
    saveSttSettings({ engine: id, model: e.models[0].value, language: e.languages ? e.languages[0].value : '' });
    setTest(null);
  };

  const loadModel = () => {
    setTest({ kind: 'busy', text: 'Connecting…' });
    const ws = new WebSocket(sttSocketUrl(s));
    ws.onmessage = e => {
      const msg = JSON.parse(e.data) as SttEvent;
      if (msg.type === 'ready') {
        setTest({ kind: 'ok', text: 'Model loaded and ready.' });
        ws.close();
      } else if (msg.type === 'status' || msg.type === 'error') {
        setTest({ kind: msg.type === 'error' ? 'error' : 'busy', text: msg.message });
        if (msg.type === 'error') ws.close();
      }
    };
    ws.onerror = () => setTest({ kind: 'error', text: 'Could not reach the studio server.' });
  };

  return (
    <div className="min-h-screen bg-[#0b0d13] text-[#e2e4ea] font-sans">
      <header className="border-b border-[#262b3a] bg-[#0f1117] px-4 py-3 flex items-center gap-3">
        <Link
          href="/"
          className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#161922] hover:bg-[#262b3a] border border-[#262b3a] text-xs font-mono text-[#8a90a2] hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Studio
        </Link>
        <Captions className="w-4 h-4 text-blue-400" />
        <h1 className="font-mono text-sm font-bold tracking-wide uppercase">Subtitles · Speech-to-Text</h1>
      </header>

      <main className="max-w-2xl mx-auto p-4 flex flex-col gap-4">
        <label className="flex items-center justify-between gap-4 bg-[#161922] border border-[#262b3a] rounded-xl p-4 cursor-pointer">
          <span>
            <span className="block text-sm font-semibold text-white">Show live subtitles on Program</span>
            <span className="block text-xs text-[#8a90a2] mt-0.5">Transcribes the LIVE camera&apos;s audio.</span>
          </span>
          <input
            type="checkbox"
            checked={s.enabled}
            onChange={e => saveSttSettings({ enabled: e.target.checked })}
            className="w-5 h-5 accent-blue-500"
          />
        </label>

        <fieldset className="bg-[#161922] border border-[#262b3a] rounded-xl p-4">
          <legend className={label}>Engine</legend>
          <div className="flex flex-col gap-2">
            {(Object.keys(STT_ENGINES) as SttEngine[]).map(id => (
              <label
                key={id}
                className={`flex gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                  s.engine === id ? 'border-blue-500 bg-blue-500/10' : 'border-[#262b3a] hover:border-[#3a4156]'
                }`}
              >
                <input
                  type="radio"
                  name="engine"
                  checked={s.engine === id}
                  onChange={() => pickEngine(id)}
                  className="mt-1 accent-blue-500"
                />
                <span>
                  <span className="block text-sm font-semibold text-white">{STT_ENGINES[id].label}</span>
                  <span className="block text-xs text-[#8a90a2] mt-0.5">{STT_ENGINES[id].blurb}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <section className="bg-[#161922] border border-[#262b3a] rounded-xl p-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="stt-model" className={label}>Model</label>
            <select id="stt-model" value={s.model} onChange={e => saveSttSettings({ model: e.target.value })} className={field}>
              {engine.models.map(m => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="stt-lang" className={label}>Language</label>
            {engine.languages ? (
              <select id="stt-lang" value={s.language} onChange={e => saveSttSettings({ language: e.target.value })} className={field}>
                {engine.languages.map(l => (
                  <option key={l.value} value={l.value}>{l.label}</option>
                ))}
              </select>
            ) : (
              <input
                id="stt-lang"
                value={s.language}
                onChange={e => saveSttSettings({ language: e.target.value.trim().toLowerCase() })}
                placeholder="auto, or a code: en, hi, fr…"
                className={field}
              />
            )}
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="stt-gate" className={label}>
              Voice gate · {s.threshold.toFixed(3)}
            </label>
            <input
              id="stt-gate"
              type="range"
              min={0.002}
              max={0.05}
              step={0.001}
              value={s.threshold}
              onChange={e => saveSttSettings({ threshold: Number(e.target.value) })}
              className="w-full accent-blue-500"
            />
            <p className="text-xs text-[#8a90a2] mt-1">
              Lower picks up quiet speakers; raise it if room noise produces junk subtitles.
            </p>
          </div>
        </section>

        <section className="bg-[#161922] border border-[#262b3a] rounded-xl p-4 flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <Cpu className="w-4 h-4 text-[#8a90a2] mt-0.5 shrink-0" />
            <p className="text-xs text-[#8a90a2] leading-relaxed">
              Runs locally in the <code className="text-[#e2e4ea]">stt</code> Docker container. Nothing leaves this
              machine. The first use of a model downloads it, which can take a few minutes. Load it here before going
              live.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={loadModel}
              disabled={test?.kind === 'busy'}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 disabled:opacity-60 text-blue-300 border border-blue-500/40 text-xs font-mono font-bold"
            >
              {test?.kind === 'busy' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Load &amp; test model
            </button>
            {test && (
              <span
                role="status"
                className={`text-xs ${
                  test.kind === 'ok' ? 'text-emerald-400' : test.kind === 'error' ? 'text-red-400' : 'text-[#8a90a2]'
                }`}
              >
                {test.text}
              </span>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
