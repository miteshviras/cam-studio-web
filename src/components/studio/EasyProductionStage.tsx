'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CameraSlotData, ObsSubtitleState, TransitionType } from '@/types/cam-studio';
import { LiveSubtitles } from './LiveSubtitles';
import { isDubbing, useSttSettings } from '@/lib/stt';
import {
  Radio,
  Tv,
  Maximize,
  Camera,
  Volume2,
  VolumeX,
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Check,
  ShieldCheck,
  QrCode,
  Tv2,
  VideoOff,
} from 'lucide-react';

interface EasyProductionStageProps {
  liveSlot: CameraSlotData | null;
  previewSlot: CameraSlotData | null;
  slots: CameraSlotData[];
  masterVolume: number;
  onVolumeChange: (vol: number) => void;
  onTakeSnapshot: (video: HTMLVideoElement | null) => void;
  onStandby: () => void;
  onCut: () => void;
  onAutoTake: () => void;
  transitionType: TransitionType;
  onTransitionTypeChange: (type: TransitionType) => void;
  isTransitioning: boolean;
  onSubtitleSync?: (state: ObsSubtitleState) => void;
  onOpenMobileModal?: () => void;
  onToggleSimulator?: () => void;
}

export function EasyProductionStage({
  liveSlot,
  previewSlot,
  slots,
  masterVolume,
  onVolumeChange,
  onTakeSnapshot,
  onStandby,
  onCut,
  onAutoTake,
  transitionType,
  onTransitionTypeChange,
  isTransitioning,
  onSubtitleSync,
  onOpenMobileModal,
  onToggleSimulator,
}: EasyProductionStageProps) {
  const pgmVideoRef = useRef<HTMLVideoElement>(null);
  const pvwVideoRef = useRef<HTMLVideoElement>(null);
  const pgmContainerRef = useRef<HTMLDivElement>(null);

  const [isMuted, setIsMuted] = useState(false);
  const [isAudioDrawerOpen, setIsAudioDrawerOpen] = useState(false);
  const [isStyleMenuOpen, setIsStyleMenuOpen] = useState(false);

  // Per-channel mute states for collapsible drawer
  const [channelMutes, setChannelMutes] = useState<Record<number, boolean>>({});

  // Bind live stream
  useEffect(() => {
    const video = pgmVideoRef.current;
    if (!video) return;

    if (liveSlot?.stream) {
      if (video.srcObject !== liveSlot.stream) {
        video.srcObject = liveSlot.stream;
      }
      video.muted = isMuted;
      video.play().catch(() => {
        video.muted = true;
        video.play().catch(() => {});
      });
    } else {
      video.srcObject = null;
    }
  }, [liveSlot?.stream, isMuted]);

  // Bind preview stream
  useEffect(() => {
    const video = pvwVideoRef.current;
    if (!video) return;

    if (previewSlot?.stream) {
      if (video.srcObject !== previewSlot.stream) {
        video.srcObject = previewSlot.stream;
      }
      video.muted = true;
      video.play().catch(() => {});
    } else {
      video.srcObject = null;
    }
  }, [previewSlot?.stream]);

  // Master volume (ducked under the translated dub)
  const stt = useSttSettings();
  const duck = isDubbing(stt) ? 0 : 1; // only the translated dub is heard
  useEffect(() => {
    if (pgmVideoRef.current) {
      pgmVideoRef.current.volume = isMuted ? 0 : (masterVolume / 100) * duck;
      pgmVideoRef.current.muted = isMuted;
    }
  }, [masterVolume, isMuted, duck]);

  const toggleFullscreen = () => {
    if (!pgmContainerRef.current) return;
    if (!document.fullscreenElement) {
      pgmContainerRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const activeConnectedSlots = slots.filter(s => s.isConnected);
  const pgmAudioLevel = liveSlot?.audioLevel || 0;

  return (
    <div className="flex flex-col gap-3 w-full">
      {/* Two-Up Production Stage: Preview (Next Up) + Transition Center + Program (Live) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
        {/* Left Monitor: Next Up / Preview (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs font-mono px-1">
            <span className="text-[#8a90a2] font-semibold text-[11px] uppercase tracking-wider">
              Preview / Next Up
            </span>
            <span className="text-emerald-400 font-bold text-[10px] bg-emerald-950/70 border border-emerald-800/40 px-2 py-0.5 rounded">
              {previewSlot ? `CAM ${previewSlot.slot} ARMED` : 'CUE READY'}
            </span>
          </div>

          <div
            className={`relative w-full aspect-video rounded-xl overflow-hidden bg-black flex flex-col justify-between transition-all duration-300 shadow-xl ${
              previewSlot
                ? 'ring-2 ring-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.35)]'
                : 'border border-[#262b3a]'
            }`}
          >
            {previewSlot && previewSlot.stream ? (
              <video
                ref={pvwVideoRef}
                autoPlay
                playsInline
                muted
                className={`absolute inset-0 w-full h-full ${
                  previewSlot.localSource === 'screen' || previewSlot.sourceType === 'screen'
                    ? 'object-contain'
                    : 'object-cover'
                } bg-black`}
              />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-gradient-to-b from-[#0f1117] to-[#0b0d13] select-none">
                <div className="w-12 h-12 rounded-xl bg-[#161922] border border-[#262b3a] flex items-center justify-center text-[#8a90a2] mb-2">
                  <Tv className="w-6 h-6 text-emerald-400" />
                </div>
                <span className="text-xs font-mono font-bold text-white uppercase tracking-wider">
                  NO PREVIEW SELECTED
                </span>
                <span className="text-[11px] text-[#8a90a2] mt-1 max-w-[200px] leading-tight">
                  Click any camera card below to queue it for the next live switch
                </span>
              </div>
            )}

            {/* Top Overlay Badge */}
            <div className="relative z-10 p-2.5 bg-gradient-to-b from-black/80 via-black/30 to-transparent flex items-center justify-between pointer-events-auto">
              <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded font-mono text-[10px] font-bold uppercase tracking-wider bg-emerald-500 text-black shadow-sm">
                <span>NEXT UP</span>
                {previewSlot && <span>• CAM {previewSlot.slot}</span>}
              </div>

              {previewSlot && (
                <span className="text-[10px] font-mono bg-black/60 backdrop-blur-sm px-2 py-0.5 rounded border border-white/10 text-white truncate max-w-[150px]">
                  {previewSlot.name}
                </span>
              )}
            </div>

            {/* Bottom Scrim */}
            <div className="relative z-10 px-3 py-1.5 bg-gradient-to-t from-black/80 to-transparent flex items-center justify-between text-[10px] font-mono text-[#8a90a2]">
              <span>1080p • 60 FPS</span>
              <span className="text-emerald-400">STANDBY OK</span>
            </div>
          </div>
        </div>

        {/* Center Transition Column (2 cols) */}
        <div className="lg:col-span-2 flex flex-col items-center justify-center gap-2 py-2">
          {/* Big High-Contrast SWITCH LIVE Button */}
          <button
            onClick={onCut}
            title="Instant Switch / Cut (or press Spacebar)"
            className="w-full max-w-[160px] py-4 px-3 bg-red-600 hover:bg-red-500 active:scale-95 text-white font-mono font-extrabold text-sm tracking-wider uppercase rounded-xl shadow-[0_0_20px_rgba(239,68,68,0.45)] border border-red-400/40 transition-all flex flex-col items-center justify-center gap-1 group"
          >
            <div className="flex items-center gap-1.5">
              <ArrowLeftRight className="w-5 h-5 group-hover:scale-110 transition-transform" />
              <span>SWITCH</span>
            </div>
            <span className="text-[9px] font-normal text-white/80 tracking-normal">
              CUT TO LIVE [SPACE]
            </span>
          </button>

          {/* Transition Style Dropdown Pill */}
          <div className="relative">
            <button
              onClick={() => setIsStyleMenuOpen(!isStyleMenuOpen)}
              className="flex items-center gap-1 text-[11px] font-mono px-2.5 py-1 rounded-full bg-[#161922] hover:bg-[#262b3a] border border-[#262b3a] text-white transition-all shadow-sm"
            >
              <span className="text-[#8a90a2]">Style:</span>
              <span className="text-amber-400 font-bold">{transitionType}</span>
              <ChevronDown className="w-3 h-3 text-[#8a90a2]" />
            </button>

            {isStyleMenuOpen && (
              <div className="absolute top-full mt-1 left-1/2 -translate-x-1/2 w-32 bg-[#161922] border border-[#262b3a] rounded-lg shadow-2xl py-1 z-30 font-mono text-xs">
                {(['MIX', 'DIP', 'WIPE', 'STINGER'] as TransitionType[]).map(type => (
                  <button
                    key={type}
                    onClick={() => {
                      onTransitionTypeChange(type);
                      setIsStyleMenuOpen(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 hover:bg-[#262b3a] flex items-center justify-between ${
                      transitionType === type ? 'text-amber-400 font-bold' : 'text-[#8a90a2]'
                    }`}
                  >
                    <span>{type}</span>
                    {transitionType === type && <Check className="w-3 h-3" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Auto Fade Pill Trigger */}
          <button
            onClick={onAutoTake}
            disabled={isTransitioning}
            className={`text-[10px] font-mono px-3 py-1 rounded bg-[#451a03] hover:brightness-110 text-amber-400 border border-amber-600/40 transition-all font-semibold ${
              isTransitioning ? 'animate-pulse text-white' : ''
            }`}
          >
            {isTransitioning ? 'TRANSITIONING...' : 'Auto Dissolve'}
          </button>
        </div>

        {/* Right Monitor: Program / Live On Air (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs font-mono px-1">
            <span className="text-[#8a90a2] font-semibold text-[11px] uppercase tracking-wider">
              Live Broadcast / Program
            </span>
            <span className="text-red-400 font-bold text-[10px] bg-red-950/70 border border-red-800/40 px-2 py-0.5 rounded">
              {liveSlot ? `CAM ${liveSlot.slot} ON AIR` : 'STANDBY'}
            </span>
          </div>

          <div
            ref={pgmContainerRef}
            className={`relative w-full aspect-video rounded-xl overflow-hidden bg-black flex flex-col justify-between transition-all duration-300 shadow-xl ${
              liveSlot
                ? 'ring-2 ring-red-500 shadow-[0_0_24px_rgba(239,68,68,0.4)]'
                : 'border border-[#262b3a]'
            }`}
          >
            {liveSlot && liveSlot.stream ? (
              <video
                ref={pgmVideoRef}
                autoPlay
                playsInline
                muted={isMuted}
                className={`absolute inset-0 w-full h-full ${
                  liveSlot.localSource === 'screen' || liveSlot.sourceType === 'screen'
                    ? 'object-contain'
                    : 'object-cover'
                } bg-black`}
              />
            ) : liveSlot ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-gradient-to-b from-[#0f1117] to-[#0b0d13] select-none">
                <div className="w-10 h-10 border-2 border-red-500 border-t-transparent rounded-full animate-spin mb-2" />
                <span className="text-xs font-mono font-bold text-white uppercase tracking-wider">
                  CONNECTING LIVE FEED • CAM {liveSlot.slot}
                </span>
                <span className="text-[11px] text-red-400 font-mono mt-0.5">
                  {liveSlot.name}
                </span>
                <span className="text-[10px] text-[#8a90a2] mt-1 max-w-[200px] leading-tight">
                  Awaiting camera video signal...
                </span>
              </div>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-gradient-to-b from-[#0f1117] to-[#0b0d13] select-none">
                <div className="w-12 h-12 rounded-xl bg-[#161922] border border-[#262b3a] flex items-center justify-center text-[#8a90a2] mb-2">
                  {activeConnectedSlots.length > 0 ? (
                    <Tv className="w-6 h-6 text-red-500" />
                  ) : (
                    <VideoOff className="w-6 h-6 text-[#8a90a2]" />
                  )}
                </div>
                <span className="text-xs font-mono font-bold text-white uppercase tracking-wider">
                  {activeConnectedSlots.length > 0 ? 'PROGRAM ON STANDBY' : 'NO CAMERAS CONNECTED'}
                </span>
                <span className="text-[11px] text-[#8a90a2] mt-1 max-w-[240px] leading-tight">
                  {activeConnectedSlots.length > 0
                    ? 'Tap SWITCH LIVE or choose a camera card below to broadcast'
                    : 'Connect a phone, open a webcam below, or run the simulator to get started.'}
                </span>
                {activeConnectedSlots.length === 0 && (onOpenMobileModal || onToggleSimulator) && (
                  <div className="relative z-20 flex flex-wrap items-center justify-center gap-2 mt-3 pointer-events-auto">
                    {onOpenMobileModal && (
                      <button
                        type="button"
                        onClick={onOpenMobileModal}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 text-[11px] font-mono font-bold transition-all"
                      >
                        <QrCode className="w-3 h-3" />
                        <span>Connect Phone</span>
                      </button>
                    )}
                    {onToggleSimulator && (
                      <button
                        type="button"
                        onClick={onToggleSimulator}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 text-[11px] font-mono font-bold transition-all"
                      >
                        <Tv2 className="w-3 h-3" />
                        <span>Simulator</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            <LiveSubtitles stream={liveSlot?.stream} onSubtitleSync={onSubtitleSync} />

            {/* Top Overlay Badge */}
            <div className="relative z-10 p-2.5 bg-gradient-to-b from-black/80 via-black/30 to-transparent flex items-center justify-between pointer-events-auto">
              <div
                className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded font-mono text-[10px] font-bold uppercase tracking-wider shadow-sm ${
                  liveSlot
                    ? 'bg-red-600 text-white animate-pulse'
                    : 'bg-[#161922] text-[#8a90a2] border border-[#262b3a]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    liveSlot ? 'bg-white shadow-[0_0_6px_white]' : 'bg-zinc-600'
                  }`}
                />
                <span>
                  {liveSlot
                    ? '● ON AIR'
                    : activeConnectedSlots.length > 0
                    ? 'STANDBY'
                    : 'NO INPUTS'}
                </span>
                {liveSlot && <span>• CAM {liveSlot.slot}</span>}
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                {liveSlot && (
                  <button
                    onClick={() => onTakeSnapshot(pgmVideoRef.current)}
                    title="Take Snapshot (PNG)"
                    className="p-1 rounded bg-black/60 hover:bg-[#262b3a] text-[#8a90a2] hover:text-white border border-[#262b3a] transition-all"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  onClick={toggleFullscreen}
                  title="Fullscreen Program"
                  className="p-1 rounded bg-black/60 hover:bg-[#262b3a] text-[#8a90a2] hover:text-white border border-[#262b3a] transition-all"
                >
                  <Maximize className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Bottom Scrim: Camera Title & Audio VU Bar */}
            <div className="relative z-10 px-3 py-1.5 bg-gradient-to-t from-black/90 to-transparent flex items-center justify-between font-mono text-[10px] pointer-events-auto">
              <span className="text-white font-semibold truncate max-w-[180px]">
                {liveSlot ? `CAM ${liveSlot.slot}: ${liveSlot.name}` : 'NO LIVE CAMERA'}
              </span>

              {/* Clean LED Audio Bar */}
              <div className="flex items-center gap-1.5 bg-[#161922]/90 border border-[#262b3a] px-2 py-0.5 rounded">
                <span className="text-[9px] text-[#8a90a2]">AUDIO</span>
                <div className="w-16 bg-[#262b3a] h-1.5 rounded overflow-hidden flex">
                  <div
                    className={`h-full transition-all duration-75 ${
                      pgmAudioLevel > 80
                        ? 'bg-red-500'
                        : pgmAudioLevel > 50
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                    }`}
                    style={{ width: `${pgmAudioLevel}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Simplified Master Audio Control Bar (with Collapsible Channels Drawer) */}
      <div className="bg-[#13161f] border border-[#1d212d] rounded-xl p-3 shadow-md flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Master Audio Mute & Volume */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsMuted(!isMuted)}
              className={`p-1.5 rounded transition-colors ${
                isMuted
                  ? 'bg-red-600/20 text-red-400 border border-red-500/40'
                  : 'bg-[#1d212d] hover:bg-[#262b3a] text-emerald-400'
              }`}
              title={isMuted ? 'Unmute Master' : 'Mute Master Audio'}
            >
              {isMuted || masterVolume === 0 ? (
                <VolumeX className="w-4 h-4 text-red-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              )}
            </button>

            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono text-[#8a90a2] uppercase">
                Volume:
              </span>
              <input
                type="range"
                min="0"
                max="100"
                value={isMuted ? 0 : masterVolume}
                onChange={e => {
                  if (isMuted) setIsMuted(false);
                  onVolumeChange(parseInt(e.target.value, 10));
                }}
                className="w-28 accent-red-500 bg-[#262b3a] h-1.5 rounded cursor-pointer"
              />
              <span className="text-xs font-mono font-bold text-white w-8">
                {isMuted ? 'MUTE' : `${masterVolume}%`}
              </span>
            </div>

            <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-mono bg-[#161922] border border-[#262b3a] px-2 py-0.5 rounded text-emerald-400">
              <ShieldCheck className="w-3 h-3 text-emerald-400" />
              <span>Limiter Safe (-0.1 dB)</span>
            </div>
          </div>

          {/* Quick Actions & Collapsible Audio Channels Button */}
          <div className="flex items-center gap-2">
            <button
              onClick={onStandby}
              className="px-3 py-1 rounded bg-[#1d212d] hover:bg-[#262b3a] text-[#8a90a2] hover:text-white font-mono text-xs transition-colors border border-[#262b3a]"
            >
              Cut to Standby
            </button>

            {/* Collapsible Audio Channels Drawer Toggle */}
            <button
              onClick={() => setIsAudioDrawerOpen(!isAudioDrawerOpen)}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#161922] hover:bg-[#1d212d] text-white border border-[#262b3a] text-xs font-mono transition-all"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
              <span>Audio Channels ({activeConnectedSlots.length} Active)</span>
              {isAudioDrawerOpen ? (
                <ChevronUp className="w-3.5 h-3.5 text-[#8a90a2]" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-[#8a90a2]" />
              )}
            </button>
          </div>
        </div>

        {/* Collapsible Audio Channels Drawer Content */}
        {isAudioDrawerOpen && (
          <div className="pt-3 border-t border-[#1d212d] grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2 animate-in fade-in duration-200">
            {slots.map(slot => {
              const isChMuted = !!channelMutes[slot.slot];
              const isChLive = liveSlot?.id === slot.id;
              const chLevel = slot.audioLevel || 0;

              return (
                <div
                  key={slot.slot}
                  className="bg-[#161922] border border-[#262b3a] p-2 rounded-lg flex flex-col items-center gap-1.5 text-center shadow-inner"
                >
                  <div className="text-[10px] font-mono font-bold text-white">
                    CAM {slot.slot}
                  </div>
                  <div className="text-[9px] font-mono text-[#8a90a2] truncate w-full">
                    {slot.isConnected ? slot.name : 'Offline'}
                  </div>

                  {/* Mini Level Bar */}
                  <div className="w-full bg-[#262b3a] h-1.5 rounded-full overflow-hidden flex">
                    <div
                      className={`h-full transition-all duration-75 ${
                        isChMuted
                          ? 'bg-zinc-700'
                          : chLevel > 80
                          ? 'bg-red-500'
                          : 'bg-emerald-400'
                      }`}
                      style={{ width: `${slot.isConnected && !isChMuted ? chLevel : 0}%` }}
                    />
                  </div>

                  {/* Mute button */}
                  <button
                    onClick={() =>
                      setChannelMutes(prev => ({
                        ...prev,
                        [slot.slot]: !prev[slot.slot],
                      }))
                    }
                    disabled={!slot.isConnected}
                    className={`w-full py-0.5 rounded text-[9px] font-mono font-bold transition-all ${
                      isChMuted
                        ? 'bg-red-600 text-white'
                        : slot.isConnected
                        ? 'bg-[#1d212d] hover:bg-[#262b3a] text-[#8a90a2]'
                        : 'bg-transparent text-zinc-700 cursor-not-allowed'
                    }`}
                  >
                    {isChMuted ? 'MUTED' : 'MUTE'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}