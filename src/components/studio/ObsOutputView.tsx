'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ObsSlotMeta, ObsStandbyMode } from '@/types/cam-studio';
import { useStudioRelayViewer } from '@/hooks/useStudioRelayViewer';
import { computeVideoFilterCss } from '@/lib/video-fx';
import { Tv, VolumeX } from 'lucide-react';

function normalizeSourceParam(rawSlot: string | null, rawSource: string | null): string {
  if (rawSlot) {
    const n = parseInt(rawSlot, 10);
    if (n >= 1 && n <= 8) return `slot-${n}`;
  }
  const value = (rawSource || 'program').trim().toLowerCase();
  if (value === 'program' || value === 'pgm') return 'program';
  const match = value.match(/^(?:slot[-_]?|cam[-_]?)?([1-8])$/);
  if (match) return `slot-${match[1]}`;
  return 'program';
}

function StreamVideo({
  stream,
  filterCss,
  fit,
  className = '',
}: {
  stream: MediaStream | null;
  filterCss: string;
  fit: 'contain' | 'cover';
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (stream) {
      if (video.srcObject !== stream) {
        video.srcObject = stream;
      }
      video.muted = true;
      video.playsInline = true;
      video.play().catch(() => {});
    } else {
      video.srcObject = null;
    }
  }, [stream]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      style={{ filter: filterCss }}
      className={`w-full h-full ${fit === 'cover' ? 'object-cover' : 'object-contain'} ${className}`}
    />
  );
}

export function ObsOutputView() {
  const searchParams = useSearchParams();

  const source = useMemo(
    () => normalizeSourceParam(searchParams.get('slot'), searchParams.get('source')),
    [searchParams]
  );
  const urlLock = searchParams.get('lock') === '1';
  const urlAudioEnabled = searchParams.get('audio') !== '0';
  const urlFxEnabled = searchParams.get('fx') !== '0';
  const urlCcEnabled = searchParams.get('cc') !== '0';
  const urlShowLabels = searchParams.get('labels') === '1';
  const urlFit: 'contain' | 'cover' = searchParams.get('fit') === 'cover' ? 'cover' : 'contain';
  const standbyParam = searchParams.get('standby');
  const urlStandby: ObsStandbyMode =
    standbyParam === 'transparent' || standbyParam === 'slate' ? standbyParam : 'black';

  const { directorOnline, programState, subtitles, videoStreams, audioStream } =
    useStudioRelayViewer({ source, videoTrackCount: 4 });
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const liveSettings = !urlLock ? programState?.obsSettings : undefined;
  const audioEnabled = liveSettings ? liveSettings.audio : urlAudioEnabled;
  const fxEnabled = liveSettings ? liveSettings.fx : urlFxEnabled;
  const ccEnabled = liveSettings ? liveSettings.cc : urlCcEnabled;
  const showLabels = liveSettings ? liveSettings.labels : urlShowLabels;
  const fit: 'contain' | 'cover' = liveSettings ? liveSettings.fit : urlFit;
  const standby: ObsStandbyMode = liveSettings ? liveSettings.standby : urlStandby;

  const audioRef = useRef<HTMLAudioElement>(null);

  // Apply genuine page transparency for OBS Browser Source when standby=transparent
  useEffect(() => {
    const root = document.documentElement;
    if (standby === 'transparent') {
      root.classList.add('obs-transparent');
    } else {
      root.classList.remove('obs-transparent');
    }
    return () => {
      root.classList.remove('obs-transparent');
    };
  }, [standby]);

  // Derived active state
  const isProgramMode = source === 'program';
  const slotNum = isProgramMode ? null : parseInt(source.replace('slot-', ''), 10);

  const slots = useMemo(() => programState?.slots ?? [], [programState?.slots]);
  const liveSlot: ObsSlotMeta | null =
    slots.find(s => s.id && s.id === programState?.liveCameraId) || null;
  const previewSlot: ObsSlotMeta | null =
    slots.find(s => s.id && s.id === programState?.previewCameraId) || null;
  const secondarySlot: ObsSlotMeta | null =
    previewSlot ||
    slots.find(s => s.isConnected && s.id && s.id !== liveSlot?.id) ||
    null;

  const quadSlots = useMemo(() => {
    const first = liveSlot || slots[0] || null;
    const second = secondarySlot;
    const remaining = slots.filter(s => s.id !== first?.id && s.id !== second?.id);
    return [first, second, remaining[0] || slots[2] || null, remaining[1] || slots[3] || null];
  }, [liveSlot, secondarySlot, slots]);

  const targetSlot: ObsSlotMeta | null = slotNum
    ? slots.find(s => s.slot === slotNum) || null
    : null;

  const isFeedActive = isProgramMode
    ? !!(directorOnline && liveSlot?.hasStream && videoStreams[0])
    : !!(directorOnline && targetSlot?.isConnected && targetSlot?.hasStream && videoStreams[0]);

  const effectiveLayout =
    !isProgramMode
      ? 'SOLO'
      : programState?.uiMode === 'easy'
      ? 'SOLO'
      : programState?.multiCamLayout ?? 'SOLO';

  const filterCss = useMemo(
    () => (fxEnabled ? computeVideoFilterCss(programState?.videoFx) : 'none'),
    [fxEnabled, programState?.videoFx]
  );

  // Audio playback element (kept mounted separately from layout video nodes)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const shouldPlayAudio = audioEnabled && isFeedActive && !!audioStream;
    if (!shouldPlayAudio) {
      audio.muted = true;
      if (!audioStream) audio.srcObject = null;
      return;
    }

    if (audio.srcObject !== audioStream) {
      audio.srcObject = audioStream;
    }
    audio.muted = false;
    audio.volume = 1;
    audio
      .play()
      .then(() => setAutoplayBlocked(false))
      .catch(err => {
        if (err?.name === 'NotAllowedError') {
          setAutoplayBlocked(true);
        }
      });
  }, [audioEnabled, isFeedActive, audioStream]);

  const unlockAudio = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = false;
    audio
      .play()
      .then(() => setAutoplayBlocked(false))
      .catch(() => {});
  };

  const containerBgClass =
    standby === 'transparent' && (!isFeedActive || (effectiveLayout === 'SOLO' && fit === 'contain'))
      ? 'bg-transparent'
      : 'bg-black';

  return (
    <div className={`relative w-screen h-screen overflow-hidden select-none ${containerBgClass}`}>
      {/* Hidden continuous audio element for OBS Browser Source audio mixer */}
      <audio ref={audioRef} autoPlay playsInline className="hidden" />

      {isFeedActive ? (
        <>
          {/* 1. SOLO (or Single Slot feed) */}
          {effectiveLayout === 'SOLO' && (
            <StreamVideo
              stream={videoStreams[0]}
              filterCss={filterCss}
              fit={fit}
              className="absolute inset-0"
            />
          )}

          {/* 2. PIP (Picture-in-Picture) */}
          {effectiveLayout === 'PIP' && (
            <div className="absolute inset-0 w-full h-full bg-black">
              <StreamVideo stream={videoStreams[0]} filterCss={filterCss} fit={fit} />
              {secondarySlot && secondarySlot.hasStream && videoStreams[1] && (
                <div
                  className={`absolute z-20 w-[28%] aspect-video rounded-xl overflow-hidden border-2 border-white/25 shadow-2xl ${
                    programState?.pipPosition === 'top-left'
                      ? 'top-6 left-6'
                      : programState?.pipPosition === 'top-right'
                      ? 'top-6 right-6'
                      : programState?.pipPosition === 'bottom-left'
                      ? 'bottom-6 left-6'
                      : 'bottom-6 right-6'
                  }`}
                >
                  <StreamVideo stream={videoStreams[1]} filterCss={filterCss} fit="cover" />
                  {showLabels && (
                    <div className="absolute top-2 left-2 bg-black/75 text-white font-mono text-xs px-2 py-0.5 rounded">
                      {secondarySlot.name}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 3. SPLIT (Side-by-Side 2-Up) */}
          {effectiveLayout === 'SPLIT' && (
            <div className="absolute inset-0 grid grid-cols-2 gap-2 p-2 bg-black">
              <div className="relative h-full w-full rounded-lg overflow-hidden bg-[#0b0d13]">
                <StreamVideo stream={videoStreams[0]} filterCss={filterCss} fit="cover" />
                {showLabels && liveSlot && (
                  <div className="absolute top-3 left-3 bg-red-600 text-white font-mono text-xs font-bold px-2.5 py-0.5 rounded">
                    ● {liveSlot.name}
                  </div>
                )}
              </div>
              <div className="relative h-full w-full rounded-lg overflow-hidden bg-[#0b0d13]">
                {secondarySlot && secondarySlot.hasStream && videoStreams[1] ? (
                  <>
                    <StreamVideo stream={videoStreams[1]} filterCss={filterCss} fit="cover" />
                    {showLabels && (
                      <div className="absolute top-3 left-3 bg-black/75 text-white font-mono text-xs font-bold px-2.5 py-0.5 rounded">
                        {secondarySlot.name}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="w-full h-full bg-black" />
                )}
              </div>
            </div>
          )}

          {/* 4. QUAD (4-Up Grid) */}
          {effectiveLayout === 'QUAD' && (
            <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-2 p-2 bg-black">
              {quadSlots.map((qSlot, idx) => (
                <div
                  key={idx}
                  className="relative h-full w-full rounded-lg overflow-hidden bg-[#0b0d13]"
                >
                  {qSlot && qSlot.hasStream && videoStreams[idx] ? (
                    <>
                      <StreamVideo
                        stream={videoStreams[idx]}
                        filterCss={filterCss}
                        fit="cover"
                      />
                      {showLabels && (
                        <div
                          className={`absolute top-2.5 left-2.5 font-mono text-xs font-bold px-2 py-0.5 rounded ${
                            qSlot.id === liveSlot?.id
                              ? 'bg-red-600 text-white'
                              : 'bg-black/75 text-white'
                          }`}
                        >
                          {qSlot.name}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="w-full h-full bg-black" />
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Optional Corner Label for single-camera / SOLO mode */}
          {showLabels && effectiveLayout === 'SOLO' && (isProgramMode ? liveSlot : targetSlot) && (
            <div className="absolute top-5 left-5 z-30 flex items-center gap-2 bg-black/70 backdrop-blur-sm border border-white/15 px-3 py-1 rounded-md font-mono text-xs font-bold text-white">
              {(isProgramMode ? liveSlot?.isLive : targetSlot?.isLive) && (
                <span className="w-2 h-2 rounded-full bg-red-500" />
              )}
              <span>
                CAM {(isProgramMode ? liveSlot : targetSlot)?.slot} •{' '}
                {(isProgramMode ? liveSlot : targetSlot)?.name}
              </span>
            </div>
          )}

          {/* Lower-Third Broadcast Banner (Program mode with fx=1) */}
          {isProgramMode && fxEnabled && programState?.videoFx?.showLowerThird && (
            <div className="absolute bottom-10 left-8 z-30 max-w-[75%] flex flex-col pointer-events-none">
              <div className="flex items-center gap-2 bg-gradient-to-r from-red-600 to-red-800 text-white font-mono font-bold text-sm px-4 py-1.5 rounded-t-md uppercase tracking-wider w-fit shadow-md">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                <span>{programState.videoFx.lowerThirdTitle || 'LIVE BROADCAST'}</span>
              </div>
              <div className="bg-black/90 backdrop-blur-md border-l-4 border-red-500 text-zinc-100 font-sans text-base font-medium px-4 py-2 rounded-b-md shadow-2xl">
                {programState.videoFx.lowerThirdSubtitle || 'Cam Studio Multi-Camera Production'}
              </div>
            </div>
          )}

          {/* Synced Live Subtitles */}
          {isProgramMode && ccEnabled && subtitles?.enabled && subtitles.lines.length > 0 && (
            <div
              aria-live="polite"
              className={`absolute inset-x-0 ${
                fxEnabled && programState?.videoFx?.showLowerThird ? 'bottom-32' : 'bottom-10'
              } z-30 flex flex-col items-center gap-1.5 px-10 pointer-events-none`}
            >
              {subtitles.lines.map((line, i) => (
                <p
                  key={line.id ?? i}
                  className="max-w-[85%] text-center leading-snug bg-black/80 px-4 py-1.5 rounded-md shadow-lg"
                >
                  {line.tr !== undefined && (
                    <span className="block text-sm md:text-base text-white/70">{line.orig}</span>
                  )}
                  <span className="block text-lg md:text-2xl font-semibold text-white">
                    {line.tr ?? line.orig}
                  </span>
                </p>
              ))}
            </div>
          )}

          {/* Watermark Bug */}
          {isProgramMode && fxEnabled && programState?.videoFx?.showWatermark && (
            <div className="absolute top-6 right-6 z-30 flex items-center gap-2 bg-black/60 backdrop-blur-sm border border-white/10 px-3 py-1 rounded-md pointer-events-none">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span className="font-mono text-xs font-bold text-white tracking-widest">
                LIVE • CAMSTUDIO
              </span>
            </div>
          )}
        </>
      ) : standby === 'slate' ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-[#0b0d13] via-[#0f1117] to-[#0b0d13] text-center p-8">
          <div className="w-16 h-16 rounded-2xl bg-[#161922] border border-[#262b3a] flex items-center justify-center mb-4 shadow-xl">
            <Tv className="w-8 h-8 text-red-500" />
          </div>
          <p className="text-lg font-mono font-bold text-white uppercase tracking-widest">
            {!directorOnline
              ? 'CAMSTUDIO • WAITING FOR DIRECTOR'
              : isProgramMode
              ? 'CAMSTUDIO • PROGRAM STANDBY'
              : `CAM ${slotNum} • OFFLINE`}
          </p>
          <p className="text-xs font-mono text-[#8a90a2] mt-2">
            {!directorOnline
              ? 'Keep the CamStudio Director tab open in your browser.'
              : isProgramMode
              ? 'Take a camera LIVE in CamStudio to begin output.'
              : `Connect a camera to slot ${slotNum} in CamStudio.`}
          </p>
        </div>
      ) : null}

      {/* Shown only in normal desktop browsers if autoplay with sound was blocked (never in OBS CEF) */}
      {autoplayBlocked && audioEnabled && isFeedActive && (
        <button
          type="button"
          onClick={unlockAudio}
          className="absolute bottom-4 right-4 z-50 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-black/85 hover:bg-black text-white border border-white/20 text-xs font-mono shadow-xl"
        >
          <VolumeX className="w-3.5 h-3.5 text-amber-400" />
          <span>Click to unmute browser preview</span>
        </button>
      )}
    </div>
  );
}
