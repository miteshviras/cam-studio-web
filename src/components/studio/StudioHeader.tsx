'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { copyToClipboard } from '@/lib/clipboard';
import { saveSttSettings, useSttSettings } from '@/lib/stt';
import {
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
  Camera,
  Activity,
  Sliders,
  Captions,
  MonitorPlay,
  Languages,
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
  uptimeSeconds?: number;
  uiMode?: 'easy' | 'pro';
  onToggleUiMode?: () => void;
  onSelectUiMode?: (mode: 'easy' | 'pro') => void;
  onRegenerateOtp: () => void;
  onOpenMobileModal: () => void;
  onOpenObsModal?: () => void;
  obsConnectedCount?: number;
  onToggleRecord: () => void;
  onTakeSnapshot?: () => void;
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
  uptimeSeconds = 0,
  uiMode = 'easy',
  onToggleUiMode,
  onSelectUiMode,
  onRegenerateOtp,
  onOpenMobileModal,
  onOpenObsModal,
  obsConnectedCount = 0,
  onToggleRecord,
  onTakeSnapshot,
  onToggleSimulator,
  isSimulatorActive,
}: StudioHeaderProps) {
  const stt = useSttSettings();
  const [copiedIp, setCopiedIp] = useState(false);
  const [copiedOtp, setCopiedOtp] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const primaryIp = hostIps[0] || '127.0.0.1';
  const connectionAddress = `${primaryIp}:${mainPort}`;

  const copyIp = async () => {
    await copyToClipboard(connectionAddress);
    setCopiedIp(true);
    setTimeout(() => setCopiedIp(false), 2000);
  };

  const copyOtp = async () => {
    await copyToClipboard(otp);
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

  const formatUptime = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins
      .toString()
      .padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const formatRecordDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <header className="bg-[#0f1117] border-b border-[#1d212d] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[#e2e4ea] select-none shadow-md z-30">
      {/* Left: Studio Branding, On-Air Tally & Pairing PIN */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <Image src="/logo.svg" alt="CamStudio" width={32} height={32} unoptimized className="rounded-lg ring-1 ring-[#262b3a]" />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-sm tracking-tight text-white uppercase font-sans">
                CamStudio
              </span>
              <span className="text-[11px] font-mono font-bold text-red-500 uppercase tracking-widest">
                Director
              </span>
            </div>
            <div className="text-[10px] font-mono text-[#8a90a2] flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isWsConnected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                }`}
              />
              {isWsConnected ? 'CORE SIGNALING ACTIVE' : 'CONNECTING...'}
            </div>
          </div>
        </div>

        {/* Fixed Segmented Mode Switcher: Easy Mode | Pro Mode */}
        <div className="flex items-center bg-[#13161f] p-0.5 rounded-lg border border-[#262b3a] shadow-inner shrink-0">
          <button
            onClick={() => onSelectUiMode ? onSelectUiMode('easy') : (uiMode !== 'easy' && onToggleUiMode?.())}
            className={`px-3 py-1 rounded text-xs font-mono font-bold transition-all flex items-center gap-1.5 ${
              uiMode === 'easy'
                ? 'bg-emerald-500 text-black shadow-[0_0_10px_rgba(16,185,129,0.5)] font-extrabold'
                : 'text-[#8a90a2] hover:text-white hover:bg-[#1d212d]'
            }`}
            title="Easy Mode: Clean Two-Up stage with collapsible drawers"
          >
            <span className={`w-1.5 h-1.5 rounded-full ${uiMode === 'easy' ? 'bg-black' : 'bg-emerald-400'}`} />
            <span>Easy</span>
          </button>
          <button
            onClick={() => onSelectUiMode ? onSelectUiMode('pro') : (uiMode !== 'pro' && onToggleUiMode?.())}
            className={`px-3 py-1 rounded text-xs font-mono font-bold transition-all flex items-center gap-1.5 ${
              uiMode === 'pro'
                ? 'bg-red-600 text-white shadow-[0_0_10px_rgba(239,68,68,0.5)] font-extrabold'
                : 'text-[#8a90a2] hover:text-white hover:bg-[#1d212d]'
            }`}
            title="Pro Mode: Full hardware broadcast matrix with T-bar and 4-Ch audio strips"
          >
            <span className={`w-1.5 h-1.5 rounded-full ${uiMode === 'pro' ? 'bg-white' : 'bg-red-500'}`} />
            <span>Pro</span>
          </button>
        </div>

        {/* Live Tally Plaque */}
        <div
          className={`flex items-center gap-2 px-3 py-1.5 rounded font-mono text-xs font-bold uppercase tracking-wider transition-all duration-300 ${
            isLive
              ? 'bg-red-600 text-white shadow-[0_0_12px_rgba(239,68,68,0.5)] animate-pulse'
              : 'bg-[#161922] text-[#8a90a2] border border-[#262b3a]'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isLive ? 'bg-white shadow-[0_0_8px_white]' : 'bg-zinc-600'
            }`}
          />
          <span>{isLive ? `ON AIR: ${liveCameraName || 'PGM'}` : 'STANDBY READY'}</span>
        </div>

        <div className="hidden sm:block h-5 w-px bg-[#262b3a]" />

        {/* Uptime Clock */}
        <div className="hidden md:flex items-center gap-1.5 font-mono text-xs text-[#8a90a2]">
          <span className="text-[10px] tracking-widest uppercase">UPTIME</span>
          <span className="text-white font-semibold tracking-wider">
            {formatUptime(uptimeSeconds)}
          </span>
        </div>

        {/* 6-Digit OTP Pairing Code */}
        <div className="flex items-center gap-2 bg-[#161922] border border-[#262b3a] px-2.5 py-1 rounded text-xs font-mono shadow-inner">
          <Wifi className="w-3.5 h-3.5 text-amber-400" />
          <span className="text-[10px] text-[#8a90a2] uppercase tracking-wider">PAIR PIN:</span>
          <span className="text-white font-bold tracking-widest font-mono">
            #{otp}
          </span>
          <button
            onClick={copyOtp}
            title="Copy 6-digit PIN"
            className="p-1 rounded hover:bg-[#262b3a] text-[#8a90a2] hover:text-white transition-colors"
          >
            {copiedOtp ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          </button>
          <button
            onClick={onRegenerateOtp}
            title="Generate new PIN"
            className="p-1 rounded hover:bg-[#262b3a] text-[#8a90a2] hover:text-white transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Center: Master Recording Deck */}
      <div className="flex items-center gap-2.5 bg-[#161922] border border-[#262b3a] px-3 py-1.5 rounded-lg shadow-inner">
        <div className="flex items-center gap-2 bg-[#1d212d] px-2.5 py-1 rounded">
          <span
            className={`w-2 h-2 rounded-full ${
              isRecording ? 'bg-red-500 animate-ping' : 'bg-zinc-600'
            }`}
          />
          <span className="font-mono text-xs font-bold text-red-500 tracking-wider">
            {isRecording ? `● REC ${formatRecordDuration(recordDuration)}` : 'REC ARMED'}
          </span>
        </div>

        <button
          onClick={onToggleRecord}
          className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-mono font-bold transition-all shadow-sm ${
            isRecording
              ? 'bg-red-600 hover:bg-red-500 text-white shadow-[0_0_12px_rgba(239,68,68,0.5)]'
              : 'bg-[#262b3a] hover:bg-[#32394c] text-white'
          }`}
        >
          <Disc className={`w-3.5 h-3.5 ${isRecording ? 'text-white' : 'text-red-400'}`} />
          <span>{isRecording ? 'STOP REC' : 'START REC'}</span>
        </button>

        {onTakeSnapshot && (
          <button
            onClick={onTakeSnapshot}
            title="Capture Snapshot Image"
            className="flex items-center gap-1 px-2.5 py-1 bg-[#262b3a] hover:bg-[#32394c] text-white rounded text-xs font-mono transition-all"
          >
            <Camera className="w-3.5 h-3.5 text-zinc-300" />
            <span className="hidden sm:inline">SNAP</span>
          </button>
        )}

        <div className="h-4 w-px bg-[#262b3a] hidden sm:block" />

        <div className="hidden sm:flex items-center gap-1.5 text-xs font-mono">
          <span className="text-[10px] text-[#8a90a2]">BITRATE</span>
          <span className="text-emerald-400 font-bold">
            {isLive ? '6,420 kbps' : 'STANDBY'}
          </span>
          <span className="text-[10px] text-[#8a90a2]">CBR</span>
        </div>
      </div>

      {/* Right: Network IP, Nodes Count, Simulator, Fullscreen */}
      <div className="flex items-center gap-2.5 font-mono text-xs">
        {/* Network IP Address */}
        <div className="hidden lg:flex items-center gap-1.5 text-[#8a90a2] bg-[#161922] border border-[#262b3a] px-2.5 py-1 rounded">
          <Wifi className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-[11px] text-[#e2e4ea]">LAN: {connectionAddress}</span>
          <button
            onClick={copyIp}
            title="Copy Host IP"
            className="p-0.5 rounded hover:bg-[#262b3a] text-[#8a90a2] hover:text-white"
          >
            {copiedIp ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          </button>
        </div>

        {/* Connected Nodes Badge */}
        <div className="flex items-center gap-1.5 bg-emerald-950/60 text-emerald-400 border border-emerald-800/40 px-2.5 py-1 rounded font-bold">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          <span>{connectedCount} / {maxSlots} NODES</span>
        </div>

        {/* Mobile QR Modal Button */}
        <button
          onClick={onOpenMobileModal}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 transition-all font-mono"
          title="Connect Phone as Camera"
        >
          <QrCode className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Connect Phone</span>
        </button>

        {/* OBS Studio Output Button */}
        {onOpenObsModal && (
          <button
            onClick={onOpenObsModal}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded border transition-all font-mono ${
              obsConnectedCount > 0
                ? 'bg-purple-500/20 text-purple-200 border-purple-500/50 shadow-[0_0_12px_rgba(168,85,247,0.25)]'
                : 'bg-[#161922] hover:bg-[#1d212d] text-[#8a90a2] hover:text-white border-[#262b3a]'
            }`}
            title="Connect CamStudio feeds to OBS Studio via Browser Source"
          >
            <MonitorPlay className={`w-3.5 h-3.5 ${obsConnectedCount > 0 ? 'text-purple-300' : 'text-purple-400'}`} />
            <span className="hidden sm:inline">
              {obsConnectedCount > 0 ? `OBS (${obsConnectedCount})` : 'OBS Studio'}
            </span>
          </button>
        )}

        {/* Virtual Test Feeds Simulator */}
        <button
          onClick={onToggleSimulator}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded border transition-all font-mono ${
            isSimulatorActive
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
              : 'bg-[#161922] hover:bg-[#1d212d] text-[#8a90a2] hover:text-white border-[#262b3a]'
          }`}
          title="Toggle SMPTE Virtual Test Cameras"
        >
          <Tv2 className="w-3.5 h-3.5 text-amber-400" />
          <span className="hidden md:inline">Simulator</span>
        </button>

        {/* Live Subtitles (STT) Settings */}
        <Link
          href="/settings/stt"
          title="Live subtitles (speech-to-text) settings"
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded border transition-all font-mono ${
            stt.enabled
              ? 'bg-blue-500/20 text-blue-300 border-blue-500/50'
              : 'bg-[#161922] hover:bg-[#1d212d] text-[#8a90a2] hover:text-white border-[#262b3a]'
          }`}
        >
          <Captions className="w-3.5 h-3.5 text-blue-400" />
          <span className="hidden md:inline">CC</span>
        </Link>

        {/* Live audio translation: on = only the dub is heard, off = original audio */}
        {stt.enabled && stt.target && stt.dub && (
          <button
            onClick={() => saveSttSettings({ dubLive: !stt.dubLive })}
            aria-pressed={stt.dubLive}
            title={
              stt.dubLive
                ? `Translated audio on (${stt.target.toUpperCase()}), original muted. Click for original audio.`
                : 'Original audio. Click to play the translated audio instead.'
            }
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded border transition-all font-mono ${
              stt.dubLive
                ? 'bg-violet-500/20 text-violet-300 border-violet-500/50'
                : 'bg-[#161922] hover:bg-[#1d212d] text-[#8a90a2] hover:text-white border-[#262b3a]'
            }`}
          >
            <Languages className="w-3.5 h-3.5 text-violet-400" />
            <span className="hidden md:inline">Dub {stt.dubLive ? stt.target.toUpperCase() : 'off'}</span>
          </button>
        )}

        {/* Fullscreen Toggle */}
        <button
          onClick={toggleFullscreen}
          title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          className="p-1.5 rounded bg-[#161922] hover:bg-[#262b3a] border border-[#262b3a] text-[#8a90a2] hover:text-white transition-colors"
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
      </div>
    </header>
  );
}
