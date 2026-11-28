'use client';

import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  CameraSlotData,
  MultiCamLayout,
  PipPosition,
  VideoFxSettings,
  AutoDirectorConfig,
  ObsSubtitleState,
} from '@/types/cam-studio';
import { computeVideoFilterCss } from '@/lib/video-fx';
import { VisualFxControlPanel } from './VisualFxControlPanel';
import { LiveSubtitles } from './LiveSubtitles';
import { Panel } from './Panel';
import { isDubbing, useSttSettings } from '@/lib/stt';
import {
  Radio,
  Camera,
  Volume2,
  VolumeX,
  Maximize,
  Tv,
  Grid3X3,
  Check,
  Layout,
  Layers,
  SplitSquareVertical,
  LayoutGrid,
  Bot,
  Sliders,
  ChevronDown,
  ChevronUp,
  QrCode,
  Tv2,
  VideoOff,
} from 'lucide-react';

interface ProgramMonitorProps {
  liveSlot: CameraSlotData | null;
  previewSlot?: CameraSlotData | null;
  slots?: CameraSlotData[];
  masterVolume: number;
  onVolumeChange: (vol: number) => void;
  onTakeSnapshot: (video: HTMLVideoElement | null) => void;
  onStandby: () => void;
  onTakeLive?: (cameraId: string | null) => void;
  onTakePreview?: (cameraId: string | null) => void;
  multiCamLayout?: MultiCamLayout;
  onMultiCamLayoutChange?: (layout: MultiCamLayout) => void;
  pipPosition?: PipPosition;
  onPipPositionChange?: (pos: PipPosition) => void;
  videoFx?: VideoFxSettings;
  onVideoFxChange?: (fx: VideoFxSettings) => void;
  autoDirector?: AutoDirectorConfig;
  onAutoDirectorChange?: (cfg: AutoDirectorConfig) => void;
  autoDirectorLog?: string | null;
  onSubtitleSync?: (state: ObsSubtitleState) => void;
  onOpenMobileModal?: () => void;
  onToggleSimulator?: () => void;
}

export function ProgramMonitor({
  liveSlot,
  previewSlot,
  slots = [],
  masterVolume,
  onVolumeChange,
  onTakeSnapshot,
  onStandby,
  onTakeLive,
  onTakePreview,
  multiCamLayout = 'SOLO',
  onMultiCamLayoutChange,
  pipPosition = 'bottom-right',
  onPipPositionChange,
  videoFx,
  onVideoFxChange,
  autoDirector,
  onAutoDirectorChange,
  autoDirectorLog,
  onSubtitleSync,
  onOpenMobileModal,
  onToggleSimulator,
}: ProgramMonitorProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const secondaryVideoRef = useRef<HTMLVideoElement>(null);
  const quad3VideoRef = useRef<HTMLVideoElement>(null);
  const quad4VideoRef = useRef<HTMLVideoElement>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const [isMuted, setIsMuted] = useState(true);
  const [isPgmVideoActive, setIsPgmVideoActive] = useState(false);
  const [showSafeGrid, setShowSafeGrid] = useState(false);
  const [isFxDrawerOpen, setIsFxDrawerOpen] = useState(false);

  // Identify connected status, secondary, and quad slots
  const hasConnectedCameras = slots.some(s => s.isConnected);
  const secondarySlot =
    previewSlot ||
    slots.find(s => s.isConnected && s.id && s.id !== liveSlot?.id) ||
    null;

  const quadSlots = useMemo(() => {
    const list: (CameraSlotData | null)[] = [
      liveSlot || slots[0] || null,
      secondarySlot,
    ];
    const remaining = slots.filter(
      s => s.id !== list[0]?.id && s.id !== list[1]?.id
    );
    list.push(remaining[0] || slots[2] || null);
    list.push(remaining[1] || slots[3] || null);
    return list;
  }, [liveSlot, secondarySlot, slots]);

  // Compute CSS filter string
  const filterCss = useMemo(() => computeVideoFilterCss(videoFx), [videoFx]);

  // Primary video stream binding
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (liveSlot?.stream) {
      if (video.srcObject !== liveSlot.stream) {
        video.srcObject = liveSlot.stream;
      }
      video.playsInline = true;
      video.muted = isMuted;

      const checkActive = () => {
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          setIsPgmVideoActive(true);
        }
      };

      const playVideo = () => {
        video.play().catch(() => {
          video.muted = true;
          video.play().catch(e => console.warn('PGM play fallback failed:', e));
        });
        checkActive();
      };

      video.addEventListener('loadedmetadata', playVideo);
      video.addEventListener('playing', checkActive);
      video.addEventListener('timeupdate', checkActive);
      video.addEventListener('resize', checkActive);
      playVideo();
      checkActive();

      return () => {
        video.removeEventListener('loadedmetadata', playVideo);
        video.removeEventListener('playing', checkActive);
        video.removeEventListener('timeupdate', checkActive);
        video.removeEventListener('resize', checkActive);
      };
    } else {
      setIsPgmVideoActive(false);
      video.srcObject = null;
    }
  }, [liveSlot?.stream, isMuted]);

  // Secondary video stream binding (PiP / Split)
  useEffect(() => {
    const video = secondaryVideoRef.current;
    if (!video) return;

    if (secondarySlot?.stream) {
      video.srcObject = secondarySlot.stream;
      video.muted = true;
      video.play().catch(() => {});
    } else {
      video.srcObject = null;
    }
  }, [secondarySlot?.stream]);

  // Quad slots 3 and 4 bindings
  useEffect(() => {
    const video3 = quad3VideoRef.current;
    if (video3) {
      if (quadSlots[2]?.stream) {
        video3.srcObject = quadSlots[2].stream;
        video3.muted = true;
        video3.play().catch(() => {});
      } else {
        video3.srcObject = null;
      }
    }

    const video4 = quad4VideoRef.current;
    if (video4) {
      if (quadSlots[3]?.stream) {
        video4.srcObject = quadSlots[3].stream;
        video4.muted = true;
        video4.play().catch(() => {});
      } else {
        video4.srcObject = null;
      }
    }
  }, [quadSlots]);

  const stt = useSttSettings();
  const duck = isDubbing(stt) ? stt.duck : 1; // quiet the original under the translated dub

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = isMuted ? 0 : (masterVolume / 100) * duck;
      videoRef.current.muted = isMuted;
    }
  }, [masterVolume, isMuted, duck]);

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  // Approximate dB readout from volume (0-100 -> -60dB to 0dB)
  const dbReadout =
    masterVolume === 0
      ? '-INF'
      : (20 * Math.log10(masterVolume / 100)).toFixed(1);

  const audioLevel = liveSlot?.audioLevel || 0;

  return (
    <div className="flex flex-col gap-3">
      {/* Top Monitor Quick Actions Bar: Layout Switcher & Visual FX Drawer Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        {/* Multi-Cam Layout Quick Switcher */}
        <div className="flex items-center gap-1.5 bg-[#161922] p-1 rounded-xl border border-[#262b3a] shadow-sm">
          <span className="text-[10px] font-mono text-[#8a90a2] px-1 font-bold uppercase tracking-wider flex items-center gap-1">
            <Layout className="w-3 h-3 text-red-400" />
            Layout:
          </span>
          {(['SOLO', 'PIP', 'SPLIT', 'QUAD'] as MultiCamLayout[]).map(lay => {
            const isActive = multiCamLayout === lay;
            return (
              <button
                key={lay}
                onClick={() => onMultiCamLayoutChange?.(lay)}
                className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold transition-all flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-red-600 text-white shadow-[0_0_12px_rgba(239,68,68,0.5)]'
                    : 'text-[#8a90a2] hover:text-white hover:bg-[#262b3a]'
                }`}
              >
                {lay === 'SOLO' && <Layers className="w-3 h-3" />}
                {lay === 'PIP' && <Layout className="w-3 h-3" />}
                {lay === 'SPLIT' && <SplitSquareVertical className="w-3 h-3" />}
                {lay === 'QUAD' && <LayoutGrid className="w-3 h-3" />}
                <span>{lay}</span>
              </button>
            );
          })}
        </div>

        {/* Visual FX & AI Auto-Director Drawer Toggle Button */}
        <button
          onClick={() => setIsFxDrawerOpen(!isFxDrawerOpen)}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all border shadow-sm ${
            isFxDrawerOpen || autoDirector?.enabled || videoFx?.preset !== 'none'
              ? 'bg-gradient-to-r from-amber-500/20 via-purple-500/20 to-red-500/20 text-amber-300 border-amber-500/40 shadow-[0_0_12px_rgba(245,158,11,0.25)]'
              : 'bg-[#161922] hover:bg-[#262b3a] text-[#8a90a2] hover:text-white border-[#262b3a]'
          }`}
        >
          <Sliders className="w-3.5 h-3.5 text-amber-400" />
          <span>Visual FX &amp; Auto-Director</span>
          {autoDirector?.enabled && (
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" title="AI Auto-Director Active" />
          )}
          {isFxDrawerOpen ? (
            <ChevronUp className="w-3.5 h-3.5 text-[#8a90a2]" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-[#8a90a2]" />
          )}
        </button>
      </div>

      {/* 16:9 Master Viewport Card */}
      <div
        ref={containerRef}
        className={`relative w-full aspect-video rounded-xl overflow-hidden bg-black flex flex-col justify-between transition-all duration-300 shadow-2xl ${
          liveSlot
            ? 'ring-2 ring-red-500 shadow-[0_0_24px_rgba(239,68,68,0.35)]'
            : 'border border-[#262b3a]'
        }`}
      >
        {/* Background Video Stream, Multi-Cam Layouts or Standby Slate */}
        {liveSlot && liveSlot.stream ? (
          <>
            {/* Buffering Indicator if frame dimensions not decoded yet */}
            {!isPgmVideoActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-[#0b0d13]/95 z-20 pointer-events-none">
                <div className="w-10 h-10 border-2 border-red-500 border-t-transparent rounded-full animate-spin mb-3" />
                <span className="text-sm font-mono font-bold text-red-400 tracking-wider">
                  BUFFERING LIVE FEED...
                </span>
                <span className="text-xs font-mono text-[#8a90a2] mt-1 max-w-[200px] truncate">
                  {liveSlot.name}
                </span>
              </div>
            )}

            {/* 1. SOLO Layout */}
            {multiCamLayout === 'SOLO' && (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted={isMuted}
                style={{ filter: filterCss }}
                className={`absolute inset-0 w-full h-full object-contain bg-black transition-opacity duration-300 ${
                  isPgmVideoActive ? 'opacity-100' : 'opacity-0'
                }`}
              />
            )}

            {/* 2. PIP Layout (Picture-in-Picture) */}
            {multiCamLayout === 'PIP' && (
              <div className="absolute inset-0 w-full h-full bg-black">
                {/* Main Fullscreen Camera */}
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted={isMuted}
                  style={{ filter: filterCss }}
                  className={`w-full h-full object-contain transition-opacity duration-300 ${
                    isPgmVideoActive ? 'opacity-100' : 'opacity-0'
                  }`}
                />

                {/* Floating Inset Picture Camera */}
                {secondarySlot && secondarySlot.stream && (
                  <div
                    onClick={() => secondarySlot.id && onTakeLive?.(secondarySlot.id)}
                    title={`Click to cut ${secondarySlot.name} LIVE`}
                    className={`absolute z-30 w-[30%] aspect-video rounded-xl overflow-hidden border-2 border-emerald-400 shadow-[0_0_24px_rgba(0,0,0,0.9)] cursor-pointer transition-all hover:scale-105 group/pip ${
                      pipPosition === 'top-left'
                        ? 'top-14 left-4'
                        : pipPosition === 'top-right'
                        ? 'top-14 right-4'
                        : pipPosition === 'bottom-left'
                        ? 'bottom-12 left-4'
                        : 'bottom-12 right-4'
                    }`}
                  >
                    <video
                      ref={secondaryVideoRef}
                      autoPlay
                      playsInline
                      muted
                      style={{ filter: filterCss }}
                      className="w-full h-full object-cover bg-black"
                    />
                    <div className="absolute top-1.5 left-1.5 bg-black/80 backdrop-blur-sm text-emerald-400 font-mono text-[9px] px-2 py-0.5 rounded font-bold border border-emerald-500/30">
                      PIP: {secondarySlot.name}
                    </div>
                    <div className="absolute inset-0 bg-emerald-500/15 opacity-0 group-hover/pip:opacity-100 flex items-center justify-center text-white text-[10px] font-mono font-bold transition-opacity">
                      Click to Take LIVE
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 3. SPLIT Layout (Side-by-Side 2-Up) */}
            {multiCamLayout === 'SPLIT' && (
              <div className="absolute inset-0 grid grid-cols-2 gap-1.5 p-1.5 bg-black">
                {/* Left: Primary Live */}
                <div className="relative h-full w-full rounded-lg overflow-hidden border-2 border-red-500 bg-[#0b0d13]">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted={isMuted}
                    style={{ filter: filterCss }}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-2 left-2 bg-red-600 text-white font-mono text-[10px] font-bold px-2 py-0.5 rounded shadow">
                    ● LIVE: {liveSlot.name}
                  </div>
                </div>

                {/* Right: Secondary Feed */}
                <div
                  onClick={() => secondarySlot?.id && onTakeLive?.(secondarySlot.id)}
                  className="relative h-full w-full rounded-lg overflow-hidden border-2 border-[#262b3a] hover:border-emerald-500 bg-[#0b0d13] cursor-pointer group/split transition-all"
                >
                  {secondarySlot && secondarySlot.stream ? (
                    <>
                      <video
                        ref={secondaryVideoRef}
                        autoPlay
                        playsInline
                        muted
                        style={{ filter: filterCss }}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-2 left-2 bg-emerald-600 text-white font-mono text-[10px] font-bold px-2 py-0.5 rounded shadow">
                        PVW: {secondarySlot.name}
                      </div>
                      <div className="absolute inset-0 bg-emerald-500/10 opacity-0 group-hover/split:opacity-100 flex items-center justify-center text-white text-xs font-mono font-bold transition-opacity">
                        Click to Switch LIVE
                      </div>
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-[#8a90a2] text-xs font-mono">
                      <span>SLOT 2 STANDBY</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 4. QUAD Layout (4-Up Grid) */}
            {multiCamLayout === 'QUAD' && (
              <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-1.5 p-1.5 bg-black">
                {quadSlots.map((qSlot, idx) => {
                  const isQuadLive = qSlot?.id === liveSlot?.id;
                  const vRef =
                    idx === 0
                      ? videoRef
                      : idx === 1
                      ? secondaryVideoRef
                      : idx === 2
                      ? quad3VideoRef
                      : quad4VideoRef;
                  return (
                    <div
                      key={idx}
                      onClick={() => qSlot?.id && onTakeLive?.(qSlot.id)}
                      className={`relative h-full w-full rounded-lg overflow-hidden border bg-[#0b0d13] transition-all cursor-pointer group/quad ${
                        isQuadLive
                          ? 'border-2 border-red-500 shadow-[0_0_16px_rgba(239,68,68,0.5)]'
                          : 'border border-[#262b3a] hover:border-emerald-500'
                      }`}
                    >
                      {qSlot && qSlot.stream ? (
                        <>
                          <video
                            ref={vRef}
                            autoPlay
                            playsInline
                            muted={!isQuadLive || isMuted}
                            style={{ filter: filterCss }}
                            className="w-full h-full object-cover"
                          />
                          <div
                            className={`absolute top-1.5 left-1.5 font-mono text-[9px] font-bold px-1.5 py-0.5 rounded shadow ${
                              isQuadLive ? 'bg-red-600 text-white' : 'bg-black/80 text-emerald-400 border border-emerald-500/30'
                            }`}
                          >
                            {isQuadLive ? '● ' : ''}
                            {qSlot.name}
                          </div>
                        </>
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#8a90a2] text-[10px] font-mono">
                          QUAD {idx + 1} READY
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Lower-Third Broadcast Graphic */}
            {videoFx?.showLowerThird && (
              <div className="absolute bottom-11 left-4 z-30 max-w-[80%] flex flex-col pointer-events-none animate-in fade-in slide-in-from-bottom-2 duration-300">
                <div className="flex items-center gap-2 bg-gradient-to-r from-red-600 to-red-800 text-white font-mono font-bold text-xs px-3 py-1 rounded-t-md uppercase tracking-wider w-fit shadow-md">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  <span>{videoFx.lowerThirdTitle || 'LIVE BROADCAST'}</span>
                </div>
                <div className="bg-black/90 backdrop-blur-md border-l-4 border-red-500 text-zinc-200 font-sans text-xs md:text-sm font-medium px-3.5 py-1.5 rounded-b-md shadow-2xl">
                  {videoFx.lowerThirdSubtitle || 'Cam Studio Multi-Camera Production'}
                </div>
              </div>
            )}

            <LiveSubtitles stream={liveSlot.stream} raised={videoFx?.showLowerThird} onSubtitleSync={onSubtitleSync} />

            {/* Live Watermark Bug */}
            {videoFx?.showWatermark && (
              <div className="absolute top-14 right-4 z-30 flex items-center gap-1.5 bg-black/60 backdrop-blur-sm border border-white/10 px-2 py-0.5 rounded-md pointer-events-none">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
                <span className="font-mono text-[9px] font-bold text-white tracking-widest">
                  LIVE • CAMSTUDIO
                </span>
              </div>
            )}

            {/* Auto-Director Notification Toast */}
            {autoDirectorLog && (
              <div className="absolute top-14 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 bg-emerald-950/95 backdrop-blur-md border border-emerald-500 text-emerald-300 px-3.5 py-1.5 rounded-full text-xs font-mono font-bold shadow-[0_0_24px_rgba(16,185,129,0.5)] animate-in fade-in slide-in-from-top-2">
                <Bot className="w-3.5 h-3.5 text-emerald-400" />
                <span>{autoDirectorLog}</span>
              </div>
            )}
          </>
        ) : liveSlot ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-[#0b0d13] via-[#0f1117] to-[#0b0d13] select-none p-6 text-center">
            <div className="w-12 h-12 border-2 border-red-500 border-t-transparent rounded-full animate-spin mb-3 shadow-[0_0_16px_rgba(239,68,68,0.5)]" />
            <h3 className="text-sm font-bold text-white tracking-widest uppercase font-mono mb-1">
              CONNECTING LIVE FEED • CAM {liveSlot.slot}
            </h3>
            <span className="text-xs font-mono font-semibold text-red-400">
              {liveSlot.name}
            </span>
            <p className="text-[11px] text-[#8a90a2] mt-2 max-w-xs leading-relaxed font-sans">
              Waiting for phone camera frames to stream... Please ensure phone screen is unlocked with camera open.
            </p>
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-[#0b0d13] via-[#0f1117] to-[#0b0d13] select-none">
            <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#e2e4ea_1px,transparent_1px)] [background-size:20px_20px] pointer-events-none" />
            <div className="relative z-30 flex flex-col items-center text-center p-6 max-w-md pointer-events-auto">
              <div className="w-16 h-16 rounded-2xl bg-[#161922] border border-[#262b3a] flex items-center justify-center mb-4 text-[#8a90a2] shadow-xl">
                {hasConnectedCameras ? (
                  <Tv className="w-8 h-8 text-red-500" />
                ) : (
                  <VideoOff className="w-8 h-8 text-[#8a90a2]" />
                )}
              </div>
              <h3 className="text-base font-bold text-white tracking-widest uppercase font-mono mb-1">
                {hasConnectedCameras ? 'PROGRAM MONITOR • STANDBY' : 'NO CAMERAS CONNECTED'}
              </h3>
              <p className="text-xs text-[#8a90a2] mb-4 leading-relaxed font-sans">
                {hasConnectedCameras
                  ? 'Cameras ready. Click any camera slot below or press keys [1–8] / CUT to switch live.'
                  : 'Pair a phone via QR/PIN, attach a local webcam in any slot below, or launch the virtual test simulator.'}
              </p>
              {hasConnectedCameras ? (
                <div className="flex items-center gap-2 text-[11px] font-mono text-[#8a90a2] px-3 py-1 rounded-full bg-[#161922] border border-[#262b3a]">
                  <Radio className="w-3.5 h-3.5 text-red-500" />
                  <span>{slots.filter(s => s.isConnected).length} Source{slots.filter(s => s.isConnected).length === 1 ? '' : 's'} Ready</span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {onOpenMobileModal && (
                    <button
                      type="button"
                      onClick={onOpenMobileModal}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 text-xs font-mono font-bold transition-all"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Connect Phone</span>
                    </button>
                  )}
                  {onToggleSimulator && (
                    <button
                      type="button"
                      onClick={onToggleSimulator}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 text-xs font-mono font-bold transition-all"
                    >
                      <Tv2 className="w-3.5 h-3.5" />
                      <span>Start Simulator</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Reticle / Safe Title & Action Framing Guides */}
        {showSafeGrid && (
          <div className="absolute inset-0 pointer-events-none z-10">
            {/* 90% Action Safe */}
            <div className="absolute inset-[5%] border border-red-500/25 pointer-events-none flex items-start justify-start p-1.5">
              <span className="text-[9px] font-mono text-red-400/50 uppercase">
                Action Safe 90%
              </span>
            </div>
            {/* 80% Title Safe */}
            <div className="absolute inset-[10%] border border-amber-500/25 pointer-events-none flex items-start justify-start p-1.5">
              <span className="text-[9px] font-mono text-amber-400/50 uppercase">
                Title Safe 80%
              </span>
            </div>
            {/* Center Crosshair */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-8 h-px bg-red-400/50" />
              <div className="h-8 w-px bg-red-400/50 -ml-4" />
            </div>
          </div>
        )}

        {/* Top Overlay Banner */}
        <div className="relative z-20 p-3 bg-gradient-to-b from-black/85 via-black/40 to-transparent flex items-center justify-between text-white pointer-events-auto">
          {/* Top-Left Live PGM Plaque */}
          <div className="flex items-center gap-2">
            <div
              className={`flex items-center gap-1.5 px-3 py-1 rounded font-mono text-xs font-black tracking-wider uppercase shadow-lg ${
                liveSlot
                  ? 'bg-red-600 text-white shadow-[0_0_12px_rgba(239,68,68,0.6)] animate-pulse'
                  : 'bg-[#161922] text-[#8a90a2] border border-[#262b3a]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  liveSlot ? 'bg-white shadow-[0_0_6px_white]' : 'bg-zinc-600'
                }`}
              />
              <span>
                {liveSlot
                  ? '● LIVE • PGM'
                  : hasConnectedCameras
                  ? 'PGM • STANDBY'
                  : 'NO CAMERAS'}
              </span>
              {liveSlot && (
                <span className="opacity-90 pl-1 border-l border-white/30">
                  CAM {liveSlot.slot}
                </span>
              )}
            </div>

            {liveSlot && (
              <span className="hidden sm:inline text-xs font-mono font-bold text-white drop-shadow bg-black/50 px-2 py-0.5 rounded border border-white/10">
                {liveSlot.name}
              </span>
            )}
          </div>

          {/* Top-Right Telemetry & Viewport Controls */}
          <div className="flex items-center gap-2 text-xs font-mono">
            {liveSlot ? (
              <div className="flex items-center gap-2 bg-[#0f1117]/85 backdrop-blur-md px-2.5 py-1 rounded border border-[#262b3a] shadow-md">
                <span className="text-emerald-400 font-bold">1080p60</span>
                <span className="text-[#8a90a2]">•</span>
                <span className="text-[#e2e4ea]">4.2 Mbps</span>
                <span className="text-[#8a90a2]">•</span>
                <span className="text-amber-400">PRO 4:2:2</span>
              </div>
            ) : (
              <span className="text-[11px] font-mono text-[#8a90a2] bg-[#0f1117]/80 px-2 py-0.5 rounded border border-[#262b3a]">
                {hasConnectedCameras ? 'FEED IDLE' : 'NO INPUTS'}
              </span>
            )}

            {/* Safe Grid Toggle */}
            <button
              onClick={() => setShowSafeGrid(!showSafeGrid)}
              title={showSafeGrid ? 'Hide Safe Grid' : 'Show Safe Area & Title Framing Grid'}
              className={`p-1.5 rounded transition-all ${
                showSafeGrid
                  ? 'bg-red-600/30 text-red-400 border border-red-500/50'
                  : 'bg-[#161922]/80 hover:bg-[#262b3a] text-[#8a90a2] hover:text-white border border-[#262b3a]'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
            </button>

            {/* Snapshot Trigger */}
            {liveSlot && (
              <button
                onClick={() => onTakeSnapshot(videoRef.current)}
                title="Capture Snapshot Image (PNG)"
                className="p-1.5 rounded bg-[#161922]/80 hover:bg-[#262b3a] text-[#8a90a2] hover:text-white border border-[#262b3a] transition-all"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Fullscreen Expand */}
            <button
              onClick={toggleFullscreen}
              title="Fullscreen Program Monitor"
              className="p-1.5 rounded bg-[#161922]/80 hover:bg-[#262b3a] text-[#8a90a2] hover:text-white border border-[#262b3a] transition-all"
            >
              <Maximize className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Lower Telemetry Control Scrim */}
        <div className="relative z-20 px-4 py-2 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-center justify-between font-mono text-xs pointer-events-auto">
          <div className="flex items-center gap-3">
            <span className="text-white font-semibold text-xs">
              {liveSlot
                ? `CAM ${liveSlot.slot}: ${liveSlot.name.toUpperCase()}`
                : 'NO PROGRAM SOURCE'}
            </span>
            <span className="text-emerald-400 text-[10px] bg-emerald-950/70 border border-emerald-800/40 px-2 py-0.5 rounded font-bold">
              0 DROPPED
            </span>
            <span className="hidden sm:inline text-[#8a90a2] text-[10px]">
              WEBRTC HIGH PROFILE
            </span>
          </div>

          {/* Dual Embedded Mini Peak Meter */}
          <div className="flex items-center gap-1.5 bg-[#161922]/90 border border-[#262b3a] px-2.5 py-1 rounded">
            <span className="text-[9px] text-[#8a90a2] font-mono">L</span>
            <div className="w-14 bg-[#262b3a] h-1.5 rounded-sm overflow-hidden flex">
              <div
                className={`h-full transition-all duration-75 ${
                  audioLevel > 80
                    ? 'bg-red-500'
                    : audioLevel > 50
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
                }`}
                style={{ width: `${audioLevel}%` }}
              />
            </div>
            <span className="text-[9px] text-[#8a90a2] font-mono">R</span>
            <div className="w-14 bg-[#262b3a] h-1.5 rounded-sm overflow-hidden flex">
              <div
                className={`h-full transition-all duration-75 ${
                  audioLevel > 80
                    ? 'bg-red-500'
                    : audioLevel > 50
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.max(0, audioLevel - 2)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Expandable Visual FX & AI Auto-Director Control Drawer */}
      {isFxDrawerOpen && (
        <div className="animate-in fade-in slide-in-from-top-3 duration-200">
          <VisualFxControlPanel
            layout={multiCamLayout}
            onLayoutChange={onMultiCamLayoutChange || (() => {})}
            pipPosition={pipPosition}
            onPipPositionChange={onPipPositionChange || (() => {})}
            videoFx={
              videoFx || {
                preset: 'none',
                brightness: 100,
                contrast: 100,
                saturate: 100,
                blur: 0,
                showLowerThird: false,
                lowerThirdTitle: 'Cam Studio Host',
                lowerThirdSubtitle: 'Live Studio Production',
                showWatermark: true,
              }
            }
            onVideoFxChange={onVideoFxChange || (() => {})}
            autoDirector={
              autoDirector || {
                enabled: false,
                sensitivity: 45,
                minShotDurationSeconds: 4,
                prioritizeMotion: true,
                prioritizeClarity: true,
              }
            }
            onAutoDirectorChange={onAutoDirectorChange || (() => {})}
            slots={slots}
            onTakeLive={onTakeLive || (() => {})}
          />
        </div>
      )}

      {/* Master PGM Audio VU Meter & Quick Controls Strip */}
      <Panel
        title="PGM Master Audio"
        icon={<Volume2 className="w-4 h-4 text-emerald-400" />}
        badge={
          <span className="flex items-baseline gap-1 font-mono">
            <span className="text-sm font-bold text-white">{dbReadout}</span>
            <span className="text-[10px] text-[#8a90a2]">dBFS</span>
          </span>
        }
      >
      <div className="flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Left: limiter & Horizontal VU scale */}
        <div className="flex items-center gap-3 w-full md:w-auto">
          <span className="text-[9px] bg-red-500/20 text-red-400 border border-red-500/30 px-1.5 py-0.5 rounded font-mono font-bold uppercase">
            Limiter On
          </span>

          {/* Calibrated Horizontal Stereo VU Scale */}
          <div className="flex-1 md:w-72 flex flex-col gap-1">
            <div className="flex justify-between text-[8px] font-mono text-[#8a90a2] px-0.5">
              <span>-48</span>
              <span>-36</span>
              <span>-24</span>
              <span>-18</span>
              <span>-12</span>
              <span>-6</span>
              <span>0</span>
              <span className="text-red-400 font-bold">+3</span>
            </div>
            {/* L Channel */}
            <div className="h-2 w-full bg-[#262b3a] rounded-sm overflow-hidden flex gap-0.5 p-0.5">
              {[15, 30, 45, 60, 75, 85, 95, 100].map((threshold, idx) => (
                <div
                  key={idx}
                  className={`h-full flex-1 rounded-[1px] transition-colors duration-75 ${
                    audioLevel >= threshold
                      ? threshold > 85
                        ? 'bg-red-500'
                        : threshold > 60
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                      : 'bg-[#1d212d]'
                  }`}
                />
              ))}
            </div>
            {/* R Channel */}
            <div className="h-2 w-full bg-[#262b3a] rounded-sm overflow-hidden flex gap-0.5 p-0.5">
              {[15, 30, 45, 60, 75, 85, 95, 100].map((threshold, idx) => (
                <div
                  key={idx}
                  className={`h-full flex-1 rounded-[1px] transition-colors duration-75 ${
                    Math.max(0, audioLevel - 2) >= threshold
                      ? threshold > 85
                        ? 'bg-red-500'
                        : threshold > 60
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                      : 'bg-[#1d212d]'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Right: Master Volume Slider, Mute & Take Standby */}
        <div className="flex items-center gap-3 w-full md:w-auto justify-end">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsMuted(!isMuted)}
              title={isMuted ? 'Unmute Master' : 'Mute Master'}
              className="text-[#8a90a2] hover:text-white"
            >
              {isMuted || masterVolume === 0 ? (
                <VolumeX className="w-4 h-4 text-red-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              )}
            </button>
            <input
              type="range"
              min="0"
              max="100"
              value={isMuted ? 0 : masterVolume}
              onChange={e => {
                if (isMuted) setIsMuted(false);
                onVolumeChange(parseInt(e.target.value, 10));
              }}
              className="w-24 accent-red-500 bg-[#262b3a] h-1.5 rounded cursor-pointer"
            />
          </div>

          <button
            onClick={() => setIsMuted(!isMuted)}
            className={`px-3 py-1.5 rounded font-mono text-xs font-bold transition-all flex items-center gap-1.5 ${
              isMuted
                ? 'bg-red-600 text-white shadow-[0_0_8px_rgba(239,68,68,0.5)]'
                : 'bg-[#1d212d] hover:bg-[#262b3a] text-[#e2e4ea]'
            }`}
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{isMuted ? 'MUTED' : 'MUTE PGM'}</span>
          </button>

          <button
            onClick={onStandby}
            className="px-3.5 py-1.5 bg-emerald-950/70 hover:bg-emerald-900/80 text-emerald-400 border border-emerald-800/60 rounded font-mono text-xs font-bold transition-all flex items-center gap-1.5"
            title="Switch Live output back to Standby"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>TAKE STANDBY</span>
          </button>
        </div>
      </div>
      </Panel>

      {/* Crosspoint Switcher Direct Bus (PGM & PVW) */}
      <Panel
        title="Crosspoint Switcher Direct Bus"
        defaultOpen={false}
        badge={<span className="hidden sm:inline text-[#8a90a2] text-[10px] font-mono">DIRECT HARDWARE CUT SELECTOR</span>}
      >
      <div className="flex flex-col gap-2">

        {/* PGM Bus Row (Red Tally) */}
        <div className="flex items-center gap-2">
          <div className="w-12 text-right pr-2 font-mono text-[10px] text-red-500 font-bold tracking-widest uppercase">
            PGM
          </div>
          <div className="grid grid-cols-8 gap-1.5 flex-1">
            {Array.from({ length: 8 }, (_, i) => {
              const slotNum = i + 1;
              const slot = slots.find(s => s.slot === slotNum);
              const isLive = slot && liveSlot?.id === slot.id && slot.isConnected;
              const isConnected = slot?.isConnected;

              return (
                <button
                  key={slotNum}
                  onClick={() => slot?.isConnected && onTakeLive?.(slot.id)}
                  disabled={!isConnected}
                  title={
                    isConnected
                      ? `Cut to CAM ${slotNum} (${slot?.name || 'Ready'})`
                      : `CAM ${slotNum} Offline`
                  }
                  className={`py-2 rounded text-xs font-mono font-bold transition-all ${
                    isLive
                      ? 'bg-red-600 text-white shadow-[0_0_12px_rgba(239,68,68,0.7)] ring-1 ring-white/50'
                      : isConnected
                      ? 'bg-[#1d212d] hover:bg-[#262b3a] text-white hover:text-red-400'
                      : 'bg-[#161922] text-[#8a90a2]/30 cursor-not-allowed'
                  }`}
                >
                  {slotNum}
                </button>
              );
            })}
          </div>
        </div>

        {/* PVW Bus Row (Emerald Green Tally) */}
        <div className="flex items-center gap-2">
          <div className="w-12 text-right pr-2 font-mono text-[10px] text-emerald-400 font-bold tracking-widest uppercase">
            PVW
          </div>
          <div className="grid grid-cols-8 gap-1.5 flex-1">
            {Array.from({ length: 8 }, (_, i) => {
              const slotNum = i + 1;
              const slot = slots.find(s => s.slot === slotNum);
              const isPvw = slot && previewSlot?.id === slot.id && slot.isConnected;
              const isConnected = slot?.isConnected;

              return (
                <button
                  key={slotNum}
                  onClick={() => slot?.isConnected && onTakePreview?.(slot.id)}
                  disabled={!isConnected}
                  title={
                    isConnected
                      ? `Arm CAM ${slotNum} to Preview (${slot?.name || 'Ready'})`
                      : `CAM ${slotNum} Offline`
                  }
                  className={`py-2 rounded text-xs font-mono font-bold transition-all ${
                    isPvw
                      ? 'bg-emerald-500 text-black font-extrabold shadow-[0_0_12px_rgba(16,185,129,0.7)] ring-1 ring-white/50'
                      : isConnected
                      ? 'bg-[#1d212d] hover:bg-[#262b3a] text-white hover:text-emerald-400'
                      : 'bg-[#161922] text-[#8a90a2]/30 cursor-not-allowed'
                  }`}
                >
                  {slotNum}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      </Panel>
    </div>
  );
}
