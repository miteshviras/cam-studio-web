'use client';

import React, { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { copyToClipboard } from '@/lib/clipboard';
import { saveObsSettings, useObsSettings } from '@/lib/obs-settings';
import {
  CameraSlotData,
  ObsStandbyMode,
  ObsViewerSummary,
} from '@/types/cam-studio';
import {
  X,
  Copy,
  Check,
  ExternalLink,
  MonitorPlay,
  Radio,
  Volume2,
  VolumeX,
  Sliders,
  Captions,
  Tag,
} from 'lucide-react';

const noopSubscribe = () => () => {};

interface ObsConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  hostIps: string[];
  mainPort: number;
  slots: CameraSlotData[];
  obsViewers: ObsViewerSummary[];
}

export function ObsConnectModal({
  isOpen,
  onClose,
  hostIps,
  mainPort,
  slots,
  obsViewers,
}: ObsConnectModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAnnouncementRef = useRef<string>('');

  const [selectedSource, setSelectedSource] = useState<'program' | number>('program');
  const [hostModeOverride, setHostModeOverride] = useState<'localhost' | 'lan' | null>(null);
  const obsSettings = useObsSettings();
  const {
    audio: includeAudio,
    fx: includeFx,
    cc: includeCc,
    labels: showLabels,
    fit,
    standby,
  } = obsSettings;

  const [copyFeedback, setCopyFeedback] = useState<{ key: string; ok: boolean } | null>(null);
  const [statusMessage, setStatusMessage] = useState('');

  const browserLocation = useSyncExternalStore(
    noopSubscribe,
    () => {
      const proto = window.location.protocol === 'https:' ? 'https:' : 'http:';
      const host = window.location.hostname || 'localhost';
      const port = window.location.port || String(mainPort);
      return `${proto}|${host}|${port}`;
    },
    () => `http:|localhost|${mainPort}`
  );

  const [browserProto, browserHost, browserPort] = browserLocation.split('|');
  const isLocalhostUrl =
    browserHost === 'localhost' || browserHost === '127.0.0.1' || browserHost === '::1';
  const hostMode: 'localhost' | 'lan' =
    hostModeOverride ?? (isLocalhostUrl ? 'localhost' : 'lan');

  // Sync open/close with native modal <dialog>
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Light-dismiss fallback for browsers without native <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const primaryIp = !isLocalhostUrl ? browserHost : hostIps[0] || '127.0.0.1';
  const targetOrigin = useMemo(() => {
    const host = hostMode === 'localhost' ? 'localhost' : primaryIp;
    return `${browserProto}//${host}:${browserPort}`;
  }, [hostMode, primaryIp, browserProto, browserPort]);

  const buildObsUrl = (sourceTarget: 'program' | number) => {
    if (sourceTarget === 'program') {
      return `${targetOrigin}/obs`;
    }
    return `${targetOrigin}/obs?slot=${sourceTarget}`;
  };

  const activeUrl = buildObsUrl(selectedSource);

  const handleCopy = async (text: string, key: string) => {
    const ok = await copyToClipboard(text);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);

    let msg = ok ? 'Copied' : 'Copy failed';
    if (msg === lastAnnouncementRef.current) msg += '\u00A0';
    lastAnnouncementRef.current = msg;

    setCopyFeedback({ key, ok });
    setStatusMessage(msg);

    copyTimerRef.current = setTimeout(() => {
      setCopyFeedback(null);
      setStatusMessage('');
    }, 2000);
  };

  const handleClose = () => {
    setHostModeOverride(null);
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        handleClose();
      }}
      {...({ closedby: 'any' } as Record<string, unknown>)}
      className="m-auto w-[calc(100%-2rem)] max-w-2xl rounded-2xl bg-[#0f1117] border border-[#262b3a] p-6 text-white shadow-2xl max-h-[90vh] overflow-y-auto"
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-4 border-b border-[#262b3a]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-500/35 flex items-center justify-center text-purple-300">
            <MonitorPlay className="w-5 h-5" />
          </div>
          <div>
            <h1
              id={titleId}
              className="text-base font-bold text-white font-mono uppercase tracking-wide"
            >
              Connect to OBS Studio
            </h1>
            <p className="text-xs text-[#8a90a2]">
              Add CamStudio as a clean Browser Source in OBS Studio (video, audio, FX &amp; subtitles)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close OBS Studio setup dialog"
          className="min-w-8 min-h-8 p-1.5 rounded-lg hover:bg-[#1d212d] text-[#8a90a2] hover:text-white transition-colors flex items-center justify-center"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="py-5 space-y-5">
        {/* Live OBS Connection Status */}
        <div
          className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
            obsViewers.length > 0
              ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-300'
              : 'bg-[#161922] border-[#262b3a] text-[#8a90a2]'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-mono">
            <span
              className={`w-2 h-2 rounded-full ${
                obsViewers.length > 0 ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-600'
              }`}
            />
            <span className="font-bold text-white">
              {obsViewers.length > 0
                ? `${obsViewers.length} OBS Browser Source${obsViewers.length > 1 ? 's' : ''} Active`
                : 'Waiting for OBS Browser Source'}
            </span>
          </div>

          {obsViewers.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {obsViewers.map(v => (
                <span
                  key={v.id}
                  className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-mono font-bold text-emerald-300 uppercase"
                >
                  <Radio className="w-2.5 h-2.5 inline mr-1" />
                  {v.source === 'program' ? 'PROGRAM' : v.source.toUpperCase()}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Browser Source URL Builder */}
        <div className="p-4 rounded-xl bg-[#161922] border border-[#262b3a] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-white">
              Browser Source URL
            </span>

            {/* Localhost vs LAN Host Switch */}
            <div className="flex items-center gap-1 bg-[#0b0d13] p-0.5 rounded-lg border border-[#262b3a] text-[11px] font-mono">
              <button
                type="button"
                onClick={() => setHostModeOverride('localhost')}
                className={`px-2.5 py-1 rounded transition-all ${
                  hostMode === 'localhost'
                    ? 'bg-[#262b3a] text-white font-bold'
                    : 'text-[#8a90a2] hover:text-white'
                }`}
              >
                This PC (localhost)
              </button>
              <button
                type="button"
                onClick={() => setHostModeOverride('lan')}
                className={`px-2.5 py-1 rounded transition-all ${
                  hostMode === 'lan'
                    ? 'bg-purple-500/25 text-purple-200 font-bold'
                    : 'text-[#8a90a2] hover:text-white'
                }`}
              >
                Network PC ({primaryIp})
              </button>
            </div>
          </div>

          {/* Source Selection */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedSource('program')}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-all ${
                selectedSource === 'program'
                  ? 'bg-red-600/25 border-red-500 text-white'
                  : 'bg-[#0b0d13] border-[#262b3a] text-[#8a90a2] hover:text-white'
              }`}
            >
              Master Program (Recommended)
            </button>
            {slots.map(s => (
              <button
                key={s.slot}
                type="button"
                onClick={() => setSelectedSource(s.slot)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-mono border transition-all flex items-center gap-1.5 ${
                  selectedSource === s.slot
                    ? 'bg-purple-600/25 border-purple-500 text-white font-bold'
                    : 'bg-[#0b0d13] border-[#262b3a] text-[#8a90a2] hover:text-white'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    s.isLive ? 'bg-red-500' : s.isConnected ? 'bg-emerald-400' : 'bg-zinc-600'
                  }`}
                />
                <span>CAM {s.slot}</span>
              </button>
            ))}
          </div>

          {/* Generated URL Display + Copy */}
          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[#0b0d13] border border-purple-500/40 font-mono text-xs">
            <input
              id="obs-active-url"
              type="text"
              readOnly
              aria-label="OBS Browser Source URL"
              value={activeUrl}
              onFocus={e => e.currentTarget.select()}
              className="text-purple-200 bg-transparent border-0 outline-none flex-1 min-w-0 select-all"
            />
            <span className="relative flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                autoFocus
                onClick={() => handleCopy(activeUrl, 'main')}
                aria-label="Copy OBS Browser Source URL"
                className="min-w-8 min-h-8 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold flex items-center gap-1.5 transition-colors"
              >
                {copyFeedback?.key === 'main' && copyFeedback.ok ? (
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {copyFeedback?.key === 'main'
                    ? copyFeedback.ok
                      ? 'Copied'
                      : 'Failed'
                    : 'Copy URL'}
                </span>
              </button>
              <span
                role="status"
                className={`text-[10px] font-mono transition-opacity ${
                  copyFeedback?.key === 'main' && statusMessage
                    ? copyFeedback.ok
                      ? 'opacity-100 text-emerald-400'
                      : 'opacity-100 text-red-400'
                    : 'opacity-0 pointer-events-none w-0 overflow-hidden'
                }`}
              >
                {copyFeedback?.key === 'main' ? statusMessage : ''}
              </span>
              <a
                href={activeUrl}
                target="_blank"
                rel="noreferrer"
                title="Preview OBS feed in a browser tab"
                className="min-w-8 min-h-8 px-2.5 py-1.5 rounded-lg bg-[#1d212d] hover:bg-[#262b3a] text-[#e2e4ea] border border-[#262b3a] flex items-center gap-1 transition-colors"
              >
                <span>Test</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </span>
          </div>

          {/* Output Customization Toggles (Live Synced to OBS) */}
          <div className="flex items-center justify-between text-[11px] font-mono pt-1">
            <span className="text-[#8a90a2] uppercase tracking-wider font-bold">
              Live Output Settings
            </span>
            <span className="text-emerald-400">
              Changes apply real-time in OBS
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <button
              type="button"
              onClick={() => saveObsSettings({ audio: !includeAudio })}
              className={`flex items-center justify-between px-3 py-2 rounded-lg border font-mono transition-all ${
                includeAudio
                  ? 'bg-[#0b0d13] border-emerald-500/40 text-white'
                  : 'bg-[#0b0d13]/50 border-[#262b3a] text-[#8a90a2]'
              }`}
            >
              <span className="flex items-center gap-2">
                {includeAudio ? (
                  <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-zinc-500" />
                )}
                <span>Stream Audio</span>
              </span>
              <span className={includeAudio ? 'text-emerald-400 font-bold' : 'text-zinc-500'}>
                {includeAudio ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => saveObsSettings({ labels: !showLabels })}
              className={`flex items-center justify-between px-3 py-2 rounded-lg border font-mono transition-all ${
                showLabels
                  ? 'bg-[#0b0d13] border-blue-500/40 text-white'
                  : 'bg-[#0b0d13]/50 border-[#262b3a] text-[#8a90a2]'
              }`}
            >
              <span className="flex items-center gap-2">
                <Tag className="w-3.5 h-3.5 text-blue-400" />
                <span>Camera Labels</span>
              </span>
              <span className={showLabels ? 'text-blue-400 font-bold' : 'text-zinc-500'}>
                {showLabels ? 'SHOWN' : 'CLEAN'}
              </span>
            </button>

            {selectedSource === 'program' && (
              <>
                <button
                  type="button"
                  onClick={() => saveObsSettings({ fx: !includeFx })}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg border font-mono transition-all ${
                    includeFx
                      ? 'bg-[#0b0d13] border-amber-500/40 text-white'
                      : 'bg-[#0b0d13]/50 border-[#262b3a] text-[#8a90a2]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Sliders className="w-3.5 h-3.5 text-amber-400" />
                    <span>FX &amp; Lower Thirds</span>
                  </span>
                  <span className={includeFx ? 'text-amber-400 font-bold' : 'text-zinc-500'}>
                    {includeFx ? 'ON' : 'RAW'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => saveObsSettings({ cc: !includeCc })}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg border font-mono transition-all ${
                    includeCc
                      ? 'bg-[#0b0d13] border-blue-500/40 text-white'
                      : 'bg-[#0b0d13]/50 border-[#262b3a] text-[#8a90a2]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Captions className="w-3.5 h-3.5 text-blue-400" />
                    <span>Live Subtitles (CC)</span>
                  </span>
                  <span className={includeCc ? 'text-blue-400 font-bold' : 'text-zinc-500'}>
                    {includeCc ? 'SYNCED' : 'OFF'}
                  </span>
                </button>
              </>
            )}
          </div>

          {/* Standby & Framing selectors */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-[11px] font-mono">
            <div className="flex items-center gap-1.5">
              <span className="text-[#8a90a2]">Standby:</span>
              {(['transparent', 'black', 'slate'] as ObsStandbyMode[]).map(mode => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => saveObsSettings({ standby: mode })}
                  className={`px-2 py-1 rounded border capitalize transition-all ${
                    standby === mode
                      ? 'bg-purple-500/20 border-purple-500/50 text-white font-bold'
                      : 'bg-[#0b0d13] border-[#262b3a] text-[#8a90a2] hover:text-white'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[#8a90a2]">Framing:</span>
              {(['contain', 'cover'] as const).map(mode => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => saveObsSettings({ fit: mode })}
                  className={`px-2 py-1 rounded border capitalize transition-all ${
                    fit === mode
                      ? 'bg-[#262b3a] border-[#3b4358] text-white font-bold'
                      : 'bg-[#0b0d13] border-[#262b3a] text-[#8a90a2] hover:text-white'
                  }`}
                >
                  {mode === 'contain' ? 'Fit' : 'Fill 16:9'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Individual Camera Slot Quick Copy Grid */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#8a90a2]">
              Individual Camera Sources (Multi-Scene OBS)
            </h2>
            <span className="text-[11px] text-[#8a90a2]">Optional per-camera URLs</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {slots.map(s => {
              const slotUrl = buildObsUrl(s.slot);
              const key = `slot-${s.slot}`;
              const isCopied = copyFeedback?.key === key && copyFeedback.ok;
              return (
                <div
                  key={s.slot}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#161922] border border-[#262b3a] text-xs font-mono"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-white font-bold">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          s.isLive ? 'bg-red-500' : s.isConnected ? 'bg-emerald-400' : 'bg-zinc-600'
                        }`}
                      />
                      <span>CAM {s.slot}</span>
                    </div>
                    <div className="text-[10px] text-[#8a90a2] truncate">
                      {s.isConnected ? s.name : 'Standby'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(slotUrl, key)}
                    aria-label={`Copy OBS URL for Camera ${s.slot}`}
                    className="min-w-7 min-h-7 p-1.5 rounded bg-[#0b0d13] hover:bg-[#262b3a] border border-[#262b3a] text-[#8a90a2] hover:text-white transition-colors shrink-0 flex items-center justify-center"
                  >
                    {isCopied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Step-by-Step OBS Instructions */}
        <div className="space-y-2">
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#8a90a2]">
            Setup in OBS Studio
          </h2>
          <div className="space-y-1.5 text-xs text-zinc-300">
            <div className="flex items-start gap-2.5 p-2 rounded-lg bg-[#161922]/70 border border-[#262b3a]">
              <span className="w-5 h-5 rounded-full bg-[#262b3a] flex items-center justify-center font-bold text-white shrink-0">
                1
              </span>
              <span>
                Open <strong>OBS Studio</strong>, go to the <strong>Sources</strong> panel, click{' '}
                <strong>+</strong>, and select <strong>Browser</strong>.
              </span>
            </div>
            <div className="flex items-start gap-2.5 p-2 rounded-lg bg-[#161922]/70 border border-[#262b3a]">
              <span className="w-5 h-5 rounded-full bg-[#262b3a] flex items-center justify-center font-bold text-white shrink-0">
                2
              </span>
              <span>
                Paste the copied URL, set <strong>Width</strong> to <strong>1920</strong> and{' '}
                <strong>Height</strong> to <strong>1080</strong> (or 1280×720).
              </span>
            </div>
            <div className="flex items-start gap-2.5 p-2 rounded-lg bg-[#161922]/70 border border-[#262b3a]">
              <span className="w-5 h-5 rounded-full bg-[#262b3a] flex items-center justify-center font-bold text-white shrink-0">
                3
              </span>
              <span>
                Check <strong>Control audio via OBS</strong> if you want CamStudio&apos;s live
                switched audio in the OBS Audio Mixer (or turn Stream Audio off for video-only).
              </span>
            </div>
            <div className="flex items-start gap-2.5 p-2 rounded-lg bg-[#161922]/70 border border-[#262b3a]">
              <span className="w-5 h-5 rounded-full bg-[#262b3a] flex items-center justify-center font-bold text-white shrink-0">
                4
              </span>
              <span>
                Keep this CamStudio Director tab open while streaming or recording through OBS.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="pt-4 border-t border-[#262b3a] flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded-lg bg-[#1d212d] hover:bg-[#262b3a] text-sm font-medium text-white border border-[#262b3a] transition-colors"
        >
          Done
        </button>
      </div>
    </dialog>
  );
}
