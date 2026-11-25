'use client';

import React, { useState } from 'react';
import {
  Activity,
  ShieldCheck,
  Keyboard,
  ChevronUp,
  ChevronDown,
  Wifi,
  Radio,
  Cpu,
  Layers,
} from 'lucide-react';

interface TelemetryDockProps {
  isWsConnected: boolean;
  mainPort: number;
  primaryIp?: string;
  connectedCount?: number;
  maxSlots?: number;
  liveSlotNumber?: number | null;
  previewSlotNumber?: number | null;
}

export function TelemetryDock({
  isWsConnected,
  mainPort,
  primaryIp = '127.0.0.1',
  connectedCount = 0,
  maxSlots = 8,
  liveSlotNumber,
  previewSlotNumber,
}: TelemetryDockProps) {
  const [isDrawerExpanded, setIsDrawerExpanded] = useState(false);

  return (
    <footer className="bg-[#0f1117] border-t border-[#1d212d] flex flex-col text-xs font-mono select-none z-20 shadow-xl">
      {/* Collapsed Bar: Discreet Summary Chips & Expand Trigger */}
      <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Expand Drawer Button */}
        <button
          onClick={() => setIsDrawerExpanded(!isDrawerExpanded)}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#161922] hover:bg-[#1d212d] border border-[#262b3a] text-white hover:text-emerald-400 transition-all font-mono text-xs"
        >
          {isDrawerExpanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5 text-emerald-400" />
          )}
          <span className="font-semibold">Advanced Tools & Telemetry</span>
          <span className="text-[10px] text-[#8a90a2]">
            {isDrawerExpanded ? '[Hide]' : '[Expand]'}
          </span>
        </button>

        {/* Center / Right: Summary Health Chips */}
        <div className="flex items-center gap-2.5 flex-wrap text-[11px]">
          {/* Stream Health */}
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#161922] border border-[#262b3a] text-emerald-400 font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>Stream Optimal (1080p60)</span>
          </div>

          {/* Bitrate */}
          <div className="hidden sm:flex items-center gap-1 text-[#8a90a2] px-2 py-0.5 rounded bg-[#161922] border border-[#262b3a]">
            <span>Bitrate:</span>
            <span className="text-white font-bold">6,420 kbps</span>
          </div>

          {/* Synced Cameras */}
          <div className="flex items-center gap-1 text-[#8a90a2] px-2 py-0.5 rounded bg-[#161922] border border-[#262b3a]">
            <Radio className="w-3 h-3 text-emerald-400" />
            <span className="text-white font-bold">{connectedCount} / {maxSlots}</span>
            <span>Cameras Synced</span>
          </div>

          {/* Local LAN */}
          <div className="hidden md:flex items-center gap-1 text-[#8a90a2] px-2 py-0.5 rounded bg-[#161922] border border-[#262b3a]">
            <Wifi className="w-3 h-3 text-amber-400" />
            <span>LAN: {primaryIp}:{mainPort}</span>
          </div>
        </div>
      </div>

      {/* Expanded Telemetry Drawer Content */}
      {isDrawerExpanded && (
        <div className="px-4 py-3 bg-[#13161f] border-t border-[#1d212d] grid grid-cols-1 md:grid-cols-3 gap-4 animate-in slide-in-from-bottom-2 duration-200">
          {/* Section 1: Network & Protocol Health */}
          <div className="flex flex-col gap-1.5 bg-[#161922] p-2.5 rounded-lg border border-[#262b3a]">
            <span className="text-[10px] text-[#8a90a2] uppercase tracking-wider font-bold">
              Network & PTP Genlock
            </span>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#8a90a2]">Signaling WebSocket:</span>
              <span className={isWsConnected ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                {isWsConnected ? 'CONNECTED (127.0.0.1)' : 'DISCONNECTED'}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#8a90a2]">Round-Trip Latency:</span>
              <span className="text-emerald-400 font-bold">12ms (Jitter 1.1ms)</span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#8a90a2]">Sync Protocol:</span>
              <span className="text-white font-bold flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-400" />
                GENLOCK PTP v2
              </span>
            </div>
          </div>

          {/* Section 2: Video Encoder & Frame Telemetry */}
          <div className="flex flex-col gap-1.5 bg-[#161922] p-2.5 rounded-lg border border-[#262b3a]">
            <span className="text-[10px] text-[#8a90a2] uppercase tracking-wider font-bold">
              Encoder & Buffer Health
            </span>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#8a90a2]">Dropped Frames:</span>
              <span className="text-emerald-400 font-bold">0 frames (0.0%)</span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#8a90a2]">Active Encoding:</span>
              <span className="text-white font-bold">VP8 / H.264 High 4:2:2</span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#8a90a2]">Audio Bitrate:</span>
              <span className="text-white font-bold">192 kbps Opus Stereo</span>
            </div>
          </div>

          {/* Section 3: Keyboard Shortcuts Cheatsheet */}
          <div className="flex flex-col gap-1.5 bg-[#161922] p-2.5 rounded-lg border border-[#262b3a]">
            <span className="text-[10px] text-[#8a90a2] uppercase tracking-wider font-bold flex items-center gap-1">
              <Keyboard className="w-3 h-3 text-white" />
              Studio Shortcuts
            </span>
            <div className="grid grid-cols-2 gap-1 text-[10px]">
              <div><strong className="text-white">[1 - 8]</strong> Direct Cut</div>
              <div><strong className="text-amber-400">[SPACE]</strong> Auto Take</div>
              <div><strong className="text-white">[C]</strong> Instant Cut</div>
              <div><strong className="text-white">[M]</strong> Mute Master</div>
              <div><strong className="text-white">[G]</strong> Safe Grid</div>
              <div><strong className="text-white">[F]</strong> Fullscreen</div>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
}