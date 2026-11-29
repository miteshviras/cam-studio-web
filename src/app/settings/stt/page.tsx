'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Captions, Check, Loader2, Mic, Play, RotateCcw } from 'lucide-react';
import {
  DUB_ENGINES,
  DubEngine,
  STT_ENGINES,
  SttCacheStatus,
  SttEngine,
  SttEvent,
  SttSettings,
  TARGET_LANGUAGES,
  TRANSLATORS,
  Translator,
  checkSttStatus,
  recordVoice,
  fetchVoiceSample,
  saveSttSettings,
  sttSocketUrl,
  useSttSettings,
} from '@/lib/stt';

const label = 'block text-[11px] font-mono uppercase tracking-wider text-[#8a90a2] mb-1.5';
const field =
  'w-full bg-[#0b0d13] border border-[#262b3a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 disabled:opacity-50';
const button =
  'flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 disabled:opacity-50 text-blue-300 border border-blue-500/40 text-xs font-mono font-bold';
const saveButton =
  'flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-45 disabled:hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-xs font-mono font-bold';
const ghostButton =
  'flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0b0d13] hover:bg-[#1d212d] text-[#8a90a2] hover:text-white border border-[#262b3a] text-xs font-mono';
const VOICE_SECONDS = 10;

type Status = { kind: 'busy' | 'ok' | 'error'; text: string; pct?: number; href?: string };
type TestStatus = Status & { modelKey: string };

const STT_FIELDS: (keyof SttSettings)[] = [
  'enabled',
  'engine',
  'model',
  'language',
  'threshold',
  'target',
  'translator',
  'dub',
];

function settingsEqual(a: SttSettings, b: SttSettings): boolean {
  return STT_FIELDS.every(k => a[k] === b[k]);
}

function modelConfigKey(s: SttSettings): string {
  return `${s.engine}|${s.model}|${s.target}|${s.translator}|${s.target ? s.dub : ''}`;
}

function ProgressBar({ pct }: { pct: number }) {
  return (
    <div
      role="progressbar"
      aria-label="Model download"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className="h-1.5 w-full rounded-full bg-[#0b0d13] border border-[#262b3a] overflow-hidden"
    >
      <div className="h-full bg-blue-500 transition-[width] duration-500" style={{ width: `${pct}%` }} />
    </div>
  );
}

function StatusText({ status }: { status: Status | null }) {
  if (!status) return null;
  const color = status.kind === 'ok' ? 'text-emerald-400' : status.kind === 'error' ? 'text-red-400' : 'text-[#8a90a2]';
  return (
    <span role="status" className={`text-xs ${color}`}>
      {status.text}
      {status.href && (
        <>
          {' '}
          <a href={status.href} className="underline text-blue-300 hover:text-blue-200 break-all">
            {status.href}
          </a>
        </>
      )}
    </span>
  );
}

export default function SttSettingsPage() {
  const saved = useSttSettings();
  const [draftPatch, setDraftPatch] = useState<Partial<SttSettings> | null>(null);
  const s: SttSettings = useMemo(
    () => (draftPatch ? { ...saved, ...draftPatch } : saved),
    [saved, draftPatch]
  );
  const isDirty = useMemo(() => !settingsEqual(s, saved), [s, saved]);

  const engine = STT_ENGINES[s.engine];
  const currentModelKey = modelConfigKey(s);

  const [test, setTest] = useState<TestStatus | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [voice, setVoice] = useState<Status | null>(null);
  const [cacheStatus, setCacheStatus] = useState<{
    queryKey: string;
    info: SttCacheStatus;
  } | null>(null);

  const statusQueryKey = `${currentModelKey}|${s.language}`;
  const visibleCacheStatus =
    cacheStatus && cacheStatus.queryKey === statusQueryKey ? cacheStatus.info : null;
  const visibleTest: Status | null =
    test && (test.modelKey === currentModelKey || test.kind === 'busy' || test.kind === 'error')
      ? test
      : null;

  useEffect(() => {
    if (!s.enabled) return;
    let active = true;
    checkSttStatus(s)
      .then(info => {
        if (active) setCacheStatus({ queryKey: statusQueryKey, info });
      })
      .catch(() => {
        if (active) setCacheStatus(null);
      });
    return () => {
      active = false;
    };
    // Re-query server cache status only when enabled/model/language/translation selection changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.enabled, statusQueryKey]);

  const updateDraft = (patch: Partial<SttSettings>) => {
    const next: SttSettings = { ...s, ...patch };
    setSavedNotice(false);
    if (settingsEqual(next, saved)) {
      setDraftPatch(null);
    } else {
      setDraftPatch(prev => ({ ...(prev ?? {}), ...patch }));
    }
    if (modelConfigKey(next) !== currentModelKey) {
      setTest(null);
    }
  };

  const commitSave = () => {
    saveSttSettings(s);
    setDraftPatch(null);
    setSavedNotice(true);
  };

  const discardChanges = () => {
    setDraftPatch(null);
    setSavedNotice(false);
    setTest(null);
  };

  const pickEngine = (id: SttEngine) => {
    const e = STT_ENGINES[id];
    updateDraft({
      engine: id,
      model: e.models[0].value,
      language: e.languages ? e.languages[0].value : '',
    });
  };

  // Keep the dub engine only if it can speak the new target language.
  const pickTarget = (target: string) =>
    updateDraft({
      target,
      dub: s.dub && DUB_ENGINES[s.dub].languages.includes(target) ? s.dub : '',
    });

  const record = () => {
    // Browsers only allow the mic on localhost or HTTPS. The sample is stored in the stt container,
    // so recording on the studio's HTTPS port applies to this page too.
    if (!window.isSecureContext) {
      const text = 'This browser only allows the microphone on a secure page.';
      fetch('/api/studio-info')
        .then(r => r.json())
        .then(({ httpsPort }) => {
          const { hostname, pathname } = window.location;
          setVoice(
            httpsPort
              ? { kind: 'error', text: `${text} Record it on the HTTPS page:`, href: `https://${hostname}:${httpsPort}${pathname}` }
              : { kind: 'error', text: `${text} Open the studio on localhost to record.` }
          );
        })
        .catch(() => setVoice({ kind: 'error', text: `${text} Open the studio on localhost to record.` }));
      return;
    }
    setVoice({ kind: 'busy', text: 'Allow the microphone…' });
    recordVoice(VOICE_SECONDS, e => {
      if (e.type === 'saved') setVoice({ kind: 'ok', text: 'Voice sample saved. Load & test to clone it.' });
      else if ('message' in e) setVoice({ kind: e.type === 'error' ? 'error' : 'busy', text: e.message });
    });
  };

  const playSample = () => {
    setVoice({ kind: 'busy', text: 'Loading voice sample…' });
    fetchVoiceSample()
      .then(blob => {
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.onended = () => URL.revokeObjectURL(url);
        return audio.play().then(() => setVoice({ kind: 'ok', text: 'Playing your voice sample.' }));
      })
      .catch(e => setVoice({ kind: 'error', text: (e as Error).message }));
  };

  const loadModel = () => {
    const targetSettings = s;
    const targetKey = modelConfigKey(targetSettings);
    const targetQueryKey = `${targetKey}|${targetSettings.language}`;
    const wasDirty = !settingsEqual(targetSettings, saved);

    setSavedNotice(false);
    setTest({ kind: 'busy', text: 'Connecting…', modelKey: targetKey });
    const ws = new WebSocket(sttSocketUrl(targetSettings));
    ws.onmessage = e => {
      const msg = JSON.parse(e.data) as SttEvent;
      if (msg.type === 'ready') {
        if (wasDirty) {
          saveSttSettings(targetSettings);
          setDraftPatch(null);
        }
        setTest({
          kind: 'ok',
          modelKey: targetKey,
          text: wasDirty
            ? targetSettings.target
              ? 'All models loaded, tested, and saved.'
              : 'Model loaded, tested, and saved.'
            : targetSettings.target
            ? 'All models loaded and ready.'
            : 'Model loaded and ready.',
        });
        checkSttStatus(targetSettings)
          .then(info => setCacheStatus({ queryKey: targetQueryKey, info }))
          .catch(() => {});
        ws.close();
      } else if (msg.type === 'progress') {
        setTest({
          kind: 'busy',
          modelKey: targetKey,
          text: msg.message,
          pct: (100 * msg.done) / msg.total,
        });
      } else if (msg.type === 'status' || msg.type === 'error') {
        setTest({
          kind: msg.type === 'error' ? 'error' : 'busy',
          modelKey: targetKey,
          text: msg.message,
        });
        if (msg.type === 'error') ws.close();
      }
    };
    ws.onerror = () =>
      setTest({ kind: 'error', modelKey: targetKey, text: 'Could not reach the studio server.' });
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
        {isDirty ? (
          <span className="ml-auto px-2 py-0.5 rounded bg-amber-950/50 border border-amber-500/40 text-amber-300 text-[11px] font-mono">
            Unsaved changes
          </span>
        ) : (
          <span className="ml-auto px-2 py-0.5 rounded bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-[11px] font-mono">
            Saved locally
          </span>
        )}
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
            onChange={e => updateDraft({ enabled: e.target.checked })}
            className="w-5 h-5 accent-blue-500"
          />
        </label>

        {s.enabled && (
          <>
            <section className="bg-[#161922] border border-[#262b3a] rounded-xl p-4 grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="stt-engine" className={label}>Engine</label>
                <select id="stt-engine" value={s.engine} onChange={e => pickEngine(e.target.value as SttEngine)} className={field}>
                  {(Object.keys(STT_ENGINES) as SttEngine[]).map(id => (
                    <option key={id} value={id}>{STT_ENGINES[id].label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="stt-model" className={label}>Model</label>
                <select id="stt-model" value={s.model} onChange={e => updateDraft({ model: e.target.value })} className={field}>
                  {engine.models.map(m => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="stt-lang" className={label}>Language</label>
                {engine.languages ? (
                  <select id="stt-lang" value={s.language} onChange={e => updateDraft({ language: e.target.value })} className={field}>
                    {engine.languages.map(l => (
                      <option key={l.value} value={l.value}>{l.label}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="stt-lang"
                    value={s.language}
                    onChange={e => updateDraft({ language: e.target.value.trim().toLowerCase() })}
                    placeholder="auto, or a code: en, hi, fr…"
                    className={field}
                  />
                )}
              </div>
              <p className="sm:col-span-3 -mt-2 text-xs text-[#8a90a2]">{engine.blurb}</p>
              <details className="sm:col-span-3 group">
                <summary className="cursor-pointer select-none text-[11px] font-mono uppercase tracking-wider text-[#8a90a2] hover:text-white">
                  Advanced
                </summary>
                <div className="mt-3">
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
                    onChange={e => updateDraft({ threshold: Number(e.target.value) })}
                    className="w-full accent-blue-500"
                  />
                  <p className="text-xs text-[#8a90a2] mt-1">
                    Lower picks up quiet speakers; raise it if room noise produces junk subtitles.
                  </p>
                </div>
              </details>
            </section>

            <section className="bg-[#161922] border border-[#262b3a] rounded-xl p-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="stt-target" className={label}>Translate into</label>
                <select id="stt-target" value={s.target} onChange={e => pickTarget(e.target.value)} className={field}>
                  <option value="">Off — original language only</option>
                  {TARGET_LANGUAGES.map(l => (
                    <option key={l.value} value={l.value}>{l.label}</option>
                  ))}
                </select>
              </div>
              {s.target && (
                <>
                  <div>
                    <label htmlFor="stt-translator" className={label}>Translator</label>
                    <select
                      id="stt-translator"
                      value={s.translator}
                      onChange={e => updateDraft({ translator: e.target.value as Translator })}
                      className={field}
                    >
                      {(Object.keys(TRANSLATORS) as Translator[]).map(id => (
                        <option key={id} value={id}>{TRANSLATORS[id].label}</option>
                      ))}
                    </select>
                  </div>
                  <p className="sm:col-span-2 -mt-2 text-xs text-[#8a90a2]">{TRANSLATORS[s.translator].blurb}</p>

                  <div>
                    <label htmlFor="stt-dub" className={label}>Voice dub</label>
                    <select
                      id="stt-dub"
                      value={s.dub}
                      onChange={e => updateDraft({ dub: e.target.value as DubEngine | '' })}
                      className={field}
                    >
                      <option value="">Off — subtitles only</option>
                      {(Object.keys(DUB_ENGINES) as DubEngine[]).map(id => {
                        const ok = DUB_ENGINES[id].languages.includes(s.target);
                        return (
                          <option key={id} value={id} disabled={!ok}>
                            {DUB_ENGINES[id].label}
                            {ok ? '' : ' — not this language'}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </>
              )}
              {s.dub && (
                <div className="sm:col-span-2 flex flex-col gap-2">
                  <p className="-mt-2 text-xs text-[#8a90a2]">{DUB_ENGINES[s.dub].blurb}</p>
                  <div className="flex flex-wrap items-center gap-3">
                    <button onClick={record} disabled={voice?.kind === 'busy'} className={button}>
                      {voice?.kind === 'busy' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
                      Record {VOICE_SECONDS} s voice sample
                    </button>
                    <button onClick={playSample} disabled={voice?.kind === 'busy'} className={button}>
                      <Play className="w-3.5 h-3.5" />
                      Play voice sample
                    </button>
                    <StatusText status={voice} />
                  </div>
                  <p className="text-xs text-[#8a90a2]">Read anything aloud near this computer&apos;s mic; recording again replaces it.</p>
                </div>
              )}
            </section>
          </>
        )}

        {(s.enabled || isDirty) && (
          <section className="bg-[#161922] border border-[#262b3a] rounded-xl p-4 flex flex-col gap-3">
            {s.enabled && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#8a90a2]">
                  Runs in the <code className="text-[#e2e4ea]">stt</code> container
                  {s.target && s.translator === 'openrouter' ? '; subtitle text goes to OpenRouter.' : '; nothing leaves this machine.'}{' '}
                  Models download once into the <code className="text-[#e2e4ea]">stt-models</code> volume and load from disk cache afterwards.
                </p>
                {visibleCacheStatus && (
                  <span
                    className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                      visibleCacheStatus.loaded
                        ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                        : visibleCacheStatus.cached
                        ? 'bg-blue-950/50 border-blue-500/40 text-blue-300'
                        : 'bg-amber-950/40 border-amber-500/40 text-amber-300'
                    }`}
                  >
                    {visibleCacheStatus.loaded
                      ? 'Loaded in RAM'
                      : visibleCacheStatus.cached
                      ? 'Cached on disk (no re-download)'
                      : 'Not downloaded yet'}
                  </span>
                )}
              </div>
            )}

            {isDirty && (
              <p className="text-xs text-amber-300 bg-amber-950/30 border border-amber-500/30 rounded-lg px-3 py-2">
                {s.enabled
                  ? 'Settings differ from local saved configuration. Save settings directly, or click Load, test & save to verify the new models before applying.'
                  : 'Subtitles disabled locally — click Save settings to apply this change to Studio.'}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              {s.enabled && (
                <button
                  onClick={loadModel}
                  disabled={visibleTest?.kind === 'busy'}
                  className={button}
                >
                  {visibleTest?.kind === 'busy' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {isDirty
                    ? s.target
                      ? 'Load, test & save models'
                      : 'Load, test & save model'
                    : s.target
                    ? 'Load & test models'
                    : 'Load & test model'}
                </button>
              )}

              <button
                onClick={commitSave}
                disabled={!isDirty || visibleTest?.kind === 'busy'}
                className={saveButton}
              >
                <Check className="w-3.5 h-3.5" />
                {isDirty ? 'Save settings' : 'Saved'}
              </button>

              {isDirty && (
                <button
                  onClick={discardChanges}
                  disabled={visibleTest?.kind === 'busy'}
                  className={ghostButton}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Discard
                </button>
              )}

              <StatusText
                status={
                  visibleTest ??
                  (savedNotice ? { kind: 'ok', text: 'Settings saved locally.' } : null)
                }
              />
            </div>

            {visibleTest?.kind === 'busy' && visibleTest.pct !== undefined && (
              <ProgressBar pct={visibleTest.pct} />
            )}
          </section>
        )}
      </main>
    </div>
  );
}
