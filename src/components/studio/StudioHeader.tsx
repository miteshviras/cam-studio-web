'use client';

import React, { useState } from 'react';
import {
  Video,
  Radio,
  Wifi,
  Copy,
  Check,
  RefreshCw,
  QrCode,
  CircleDot,
  Disc,
  Maximize2,
  Minimize2,
  Tv2,
} from 'lucide-react';

interface StudioHeaderProps {
  otp: string;
  hostIps: string[];
  mainPort: number;
  auxPort: number | null;
  isLive: boolean;
  liveCameraName?: string;
  isWsConnected: boolean;
  connectedCount: number;
  maxSlots: number;
  isRecording: boolean;
  recordDuration: number;
  onRegenerateOtp: () => void;
  onOpenMobileModal: () => void;
  onToggleRecord: () => void;
  onToggleSimulator: () => void;
  isSimulatorActive: boolean;
}

export function StudioHeader({
  otp,
  hostIps,
  mainPort,
  auxPort,
  isLive,
  liveCameraName,
  isWsConnected,
  connectedCount,
  maxSlots,
  isRecording,
  recordDuration,
  onRegenerateOtp,
  onOpenMobileModal,
  onToggleRecord,
  onToggleSimulator,
  isSimulatorActive,
}: StudioHeaderProps) {
  const [copiedIp, setCopiedIp] = useState(false);
  const [copiedOtp, setCopiedOtp] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const primaryIp = hostIps[0] || '127.0.0.1';
  const connectionAddress = `${primaryIp}:${mainPort}`;

  const copyIp = () => {
    navigator.clipboard.writeText(connectionAddress);
    setCopiedIp(true);
    setTimeout(() => setCopiedIp(false), 2000);
  };

  const copyOtp = () => {
    navigator.clipboard.writeText(otp);
    setCopiedOtp(true);
    setTimeout(() => setCopiedOtp(false), 2000);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <header className="bg-zinc-950 border-b border-zinc-800/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-white select-none">
      {/* Studio Brand & Broadcast Status */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-red-600 flex items-center justify-center shadow-lg shadow-red-900/40">
            <Video className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm tracking-wide text-zinc-100 uppercase">
                CamStudio
              </span>
              <span className="text-[10px] font-semibold tracking-wider px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
                DIRECTOR HOST
              </span>
            </div>
            <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  isWsConnected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
                }`}
              />
              {isWsConnected ? 'Signaling Active' : 'Connecting to Server...'}
            </div>
          </div>
        </div>

        {/* ON AIR / STANDBY Badge */}
        <div
          className={`px-3 py-1 rounded-md flex items-center gap-2 font-bold text-xs tracking-wider transition-all duration-300 ${
            isLive
              ? 'bg-red-600 text-white shadow-lg shadow-red-600/30 animate-pulse'
              : 'bg-zinc-900 border border-zinc-700/80 text-zinc-400'
          }`}
        >
          <Radio className="w-3.5 h-3.5" />
          {isLive ? `ON AIR: ${liveCameraName || 'LIVE'}` : 'STANDBY'}
        </div>
      </div>

      {/* Center: 6-Digit OTP Pairing Code & Host IP */}
      <div className="flex items-center gap-3 bg-zinc-900/90 border border-zinc-800 px-3 py-1.5 rounded-lg shadow-inner">
        {/* OTP Code */}
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] uppercase font-bold text-zinc-400 tracking-wider">
            OTP:
          </span>
          <div className="flex items-center gap-1">
            {otp.split('').map((digit, idx) => (
              <span
                key={idx}
                className="w-6 h-7 rounded bg-zinc-950 border border-zinc-700/80 text-zinc-100 font-mono font-bold text-base flex items-center justify-center shadow-sm"
              >
                {digit}
              </span>
            ))}
          </div>
          <button
            onClick={copyOtp}
            title="Copy 6-digit OTP code"
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors ml-0.5"
          >
            {copiedOtp ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={onRegenerateOtp}
            title="Regenerate Pairing OTP"
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="h-5 w-px bg-zinc-700/60" />

        {/* Host IP & Port */}
        <div className="flex items-center gap-1.5 text-xs font-mono">
          <Wifi className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-zinc-300 font-semibold">{connectionAddress}</span>
          {auxPort && (
            <span className="text-[10px] text-zinc-500 font-sans">
              (aux :{auxPort})
            </span>
          )}
          <button
            onClick={copyIp}
            title="Copy Host IP Address"
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
          >
            {copiedIp ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Right Controls: Connect Mobile, Simulator, Record, Fullscreen */}
      <div className="flex items-center gap-2">
        {/* Connected Badge */}
        <div className="text-xs px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-300 font-medium flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          {connectedCount}/{maxSlots} Cameras
        </div>

        {/* Connect Mobile App Modal Trigger */}
        <button
          onClick={onOpenMobileModal}
          className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-emerald-700/20 hover:bg-emerald-700/30 text-emerald-400 border border-emerald-600/40 hover:border-emerald-500 transition-all"
        >
          <QrCode className="w-3.5 h-3.5" />
          Connect Mobile
        </button>

        {/* Virtual Simulator */}
        <button
          onClick={onToggleSimulator}
          className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border transition-all ${
            isSimulatorActive
              ? 'bg-indigo-950/80 text-indigo-300 border-indigo-500/60'
              : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border-zinc-700/60'
          }`}
          title="Toggle Virtual Test Cameras"
        >
          <Tv2 className="w-3.5 h-3.5 text-indigo-400" />
          Simulator
        </button>

        {/* Record Program */}
        <button
          onClick={onToggleRecord}
          className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border transition-all ${
            isRecording
              ? 'bg-red-950 text-red-200 border-red-600 animate-pulse'
              : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border-zinc-700/60'
          }`}
        >
          <Disc className={`w-3.5 h-3.5 ${isRecording ? 'text-red-500' : 'text-zinc-400'}`} />
          {isRecording ? `REC ${formatDuration(recordDuration)}` : 'Record PGM'}
        </button>

        {/* Fullscreen */}
        <button
          onClick={toggleFullscreen}
          title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white transition-colors"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
}
