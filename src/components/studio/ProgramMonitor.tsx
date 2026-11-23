'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CameraSlotData } from '@/types/cam-studio';
import {
  Radio,
  Camera,
  Volume2,
  VolumeX,
  Maximize,
  Sliders,
  Tv,
  Sparkles,
} from 'lucide-react';

interface ProgramMonitorProps {
  liveSlot: CameraSlotData | null;
  masterVolume: number;
  onVolumeChange: (vol: number) => void;
  onTakeSnapshot: (video: HTMLVideoElement | null) => void;
  onStandby: () => void;
}

export function ProgramMonitor({
  liveSlot,
  masterVolume,
  onVolumeChange,
  onTakeSnapshot,
  onStandby,
}: ProgramMonitorProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isMuted, setIsMuted] = useState(false);

  useEffect(() => {
    if (videoRef.current && liveSlot?.stream) {
      videoRef.current.srcObject = liveSlot.stream;
      videoRef.current.play().catch(() => {});
    } else if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, [liveSlot?.stream]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = isMuted ? 0 : masterVolume / 100;
      videoRef.current.muted = isMuted;
    }
  }, [masterVolume, isMuted]);

  return (
    <div
      className={`relative w-full aspect-video max-h-[46vh] rounded-xl overflow-hidden bg-zinc-950 flex flex-col justify-between transition-all duration-300 shadow-2xl ${
        liveSlot
          ? 'border-[3px] border-red-600 ring-4 ring-red-600/20'
          : 'border border-zinc-800'
      }`}
    >
      {/* Background Video or Standby Display */}
      {liveSlot && liveSlot.stream ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          className="absolute inset-0 w-full h-full object-contain bg-black"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-zinc-950 via-zinc-900 to-zinc-950 select-none">
          {/* Subtle Broadcast Grid Lines */}
          <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px]" />

          <div className="relative z-10 flex flex-col items-center text-center p-6 max-w-md">
            <div className="w-16 h-16 rounded-2xl bg-zinc-800/80 border border-zinc-700/60 flex items-center justify-center mb-4 text-zinc-400 shadow-xl">
              <Tv className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-zinc-200 tracking-wide mb-1">
              PROGRAM MONITOR • STANDBY
            </h3>
            <p className="text-xs text-zinc-400 mb-4 leading-relaxed">
              No live camera selected. Tap <span className="text-red-400 font-semibold">TAKE LIVE</span> or click any camera slot in the multiview grid below to broadcast to Program output.
            </p>
            <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-400 px-3 py-1.5 rounded-full bg-zinc-900 border border-zinc-800">
              <Sparkles className="w-3.5 h-3.5 text-red-500" />
              Ready for 8 Camera Inputs
            </div>
          </div>
        </div>
      )}

      {/* Top Overlay Banner */}
      <div className="relative z-20 p-3 bg-gradient-to-b from-black/80 via-black/40 to-transparent flex items-center justify-between text-white pointer-events-auto">
        <div className="flex items-center gap-2">
          {/* PGM Badge */}
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-900/90 border border-zinc-700/80 font-bold text-xs tracking-wider shadow">
            <span className="w-2 h-2 rounded-full bg-red-500" />
            PROGRAM (PGM)
          </div>

          {liveSlot ? (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-red-600 text-white font-bold text-xs tracking-wide shadow-lg shadow-red-600/40 animate-pulse">
                <Radio className="w-3.5 h-3.5" />
                LIVE: CAM {liveSlot.slot}
              </div>
              <span className="text-sm font-semibold text-zinc-100 drop-shadow">
                {liveSlot.name}
              </span>
            </div>
          ) : (
            <span className="text-xs font-semibold text-zinc-400 px-2 py-0.5 rounded bg-zinc-800/60">
              STANDBY
            </span>
          )}
        </div>

        {/* Stream Metrics & Snapshot */}
        <div className="flex items-center gap-2 text-xs font-mono">
          {liveSlot && (
            <>
              <span className="px-2 py-0.5 rounded bg-black/60 border border-zinc-700/60 text-zinc-300">
                1280x720 @ 30fps
              </span>
              <span className="px-2 py-0.5 rounded bg-black/60 border border-zinc-700/60 text-emerald-400">
                3.5 Mbps HD
              </span>
            </>
          )}

          {liveSlot && (
            <button
              onClick={() => onTakeSnapshot(videoRef.current)}
              title="Capture Snapshot Image (PNG)"
              className="p-1.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-700 border border-zinc-600/60 text-white transition-all shadow"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
          )}

          {liveSlot && (
            <button
              onClick={onStandby}
              title="Return to Standby"
              className="px-2 py-1 rounded-lg bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-white border border-zinc-600/60 text-[11px] font-sans font-medium transition-all"
            >
              Cut to Standby
            </button>
          )}
        </div>
      </div>

      {/* Bottom Overlay: Audio VU Meter & Master Volume Controls */}
      <div className="relative z-20 p-3 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex items-center justify-between pointer-events-auto">
        {/* Audio VU Meter */}
        <div className="flex items-center gap-2 bg-black/60 backdrop-blur-sm px-3 py-1.5 rounded-lg border border-zinc-800">
          <button
            onClick={() => setIsMuted(!isMuted)}
            className="text-zinc-400 hover:text-white transition-colors"
            title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {isMuted || masterVolume === 0 ? (
              <VolumeX className="w-4 h-4 text-red-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-emerald-400" />
            )}
          </button>

          {/* Level Bars */}
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-mono text-zinc-400 w-3">L</span>
              <div className="w-28 h-2 bg-zinc-800 rounded-sm overflow-hidden flex">
                <div
                  className={`h-full transition-all duration-75 ${
                    (liveSlot?.audioLevel || 0) > 85
                      ? 'bg-red-500'
                      : (liveSlot?.audioLevel || 0) > 60
                      ? 'bg-amber-400'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${liveSlot ? liveSlot.audioLevel || 0 : 0}%` }}
                />
              </div>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-mono text-zinc-400 w-3">R</span>
              <div className="w-28 h-2 bg-zinc-800 rounded-sm overflow-hidden flex">
                <div
                  className={`h-full transition-all duration-75 ${
                    (liveSlot?.audioLevel || 0) > 85
                      ? 'bg-red-500'
                      : (liveSlot?.audioLevel || 0) > 60
                      ? 'bg-amber-400'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${liveSlot ? Math.max(0, (liveSlot.audioLevel || 0) - 2) : 0}%` }}
                />
              </div>
            </div>
          </div>

          {/* Volume Slider */}
          <input
            type="range"
            min="0"
            max="100"
            value={masterVolume}
            onChange={e => onVolumeChange(parseInt(e.target.value, 10))}
            className="w-16 h-1.5 bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-500 ml-2"
            title={`Master Volume: ${masterVolume}%`}
          />
          <span className="text-[10px] font-mono text-zinc-400 w-7">
            {masterVolume}%
          </span>
        </div>

        {/* Status Indicator */}
        <div className="text-[11px] font-mono text-zinc-400 bg-black/60 backdrop-blur-sm px-2.5 py-1 rounded border border-zinc-800">
          PROGRAM OUT • MASTER FEED
        </div>
      </div>
    </div>
  );
}
