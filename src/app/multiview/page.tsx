'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useStudioDirector } from '@/hooks/useStudioDirector';
import { MultiviewGrid } from '@/components/studio/MultiviewGrid';
import { MobileConnectModal } from '@/components/studio/MobileConnectModal';
import {
  LayoutGrid,
  Wifi,
  ExternalLink,
  Maximize2,
  Minimize2,
  Tv2,
  QrCode,
  Radio,
} from 'lucide-react';

export default function MultiviewPage() {
  const {
    slots,
    liveCameraId,
    previewCameraId,
    otp,
    hostIps,
    mainPort,
    auxPort,
    httpsPort,
    isWsConnected,
    takeLive,
    takePreview,
    executeCut,
    executeAutoTake,
    renameCamera,
    kickCamera,
    addVirtualCamera,
    removeVirtualCamera,
    addWebcamCamera,
  } = useStudioDirector();

  const [isMobileModalOpen, setIsMobileModalOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const liveSlot = liveCameraId ? slots.find(s => s.id === liveCameraId) || null : null;
  const connectedCount = slots.filter(s => s.isConnected).length;

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  // Keyboard shortcuts in Multiview window
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (e.key >= '1' && e.key <= '8') {
        const slotNum = parseInt(e.key, 10);
        const targetSlot = slots.find(s => s.slot === slotNum);
        if (targetSlot && targetSlot.isConnected) {
          takeLive(targetSlot.id);
        }
      } else if (e.code === 'Space') {
        e.preventDefault();
        executeAutoTake();
      } else if (e.key === 'c' || e.key === 'C') {
        executeCut();
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [slots, takeLive, executeAutoTake, executeCut]);

  return (
    <div className="min-h-screen bg-[#0b0d13] text-[#e2e4ea] flex flex-col font-sans select-none p-3 md:p-4 gap-3">
      {/* Top Multiview Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 bg-[#0f1117] border border-[#262b3a] px-4 py-2.5 rounded-xl shadow-lg">
        {/* Left: Branding & Status */}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <LayoutGrid className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xs font-mono font-bold uppercase tracking-wider text-white">
                CamStudio Multiview Wall
              </h1>
              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30">
                8 CHANNELS
              </span>
            </div>
            <p className="text-[10px] text-[#8a90a2] font-mono">
              Secondary Monitor / TV Multiviewer Display
            </p>
          </div>
        </div>

        {/* Center: Live Tally & OTP */}
        <div className="flex items-center gap-2">
          {/* Tally Indicator */}
          <div
            className={`flex items-center gap-2 px-3 py-1 rounded font-mono text-xs font-bold uppercase tracking-wider transition-all ${
              liveCameraId
                ? 'bg-red-600 text-white shadow-[0_0_12px_rgba(239,68,68,0.5)] animate-pulse'
                : 'bg-[#161922] text-[#8a90a2] border border-[#262b3a]'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                liveCameraId ? 'bg-white shadow-[0_0_8px_white]' : 'bg-zinc-600'
              }`}
            />
            <span>{liveSlot ? `ON AIR: CAM ${liveSlot.slot} - ${liveSlot.name}` : 'STANDBY READY'}</span>
          </div>

          {/* OTP PIN */}
          <div className="hidden sm:flex items-center gap-1.5 bg-[#161922] border border-[#262b3a] px-2.5 py-1 rounded text-xs font-mono text-[#8a90a2]">
            <Wifi className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-[10px] tracking-wider uppercase">PIN:</span>
            <span className="text-white font-bold font-mono">#{otp}</span>
          </div>
        </div>

        {/* Right: Connected Nodes, Fullscreen, Switcher Link */}
        <div className="flex items-center gap-2">
          {/* Connected Nodes */}
          <div className="flex items-center gap-1.5 bg-emerald-950/60 text-emerald-400 border border-emerald-800/40 px-2.5 py-1 rounded font-mono text-xs font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span>{connectedCount} / 8 CAMERAS</span>
          </div>

          {/* Fullscreen Button */}
          <button
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen Monitor (F)'}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#161922] hover:bg-[#262b3a] border border-[#262b3a] text-xs font-mono text-white transition-all"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5 text-amber-400" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
          </button>

          {/* Link back to Main Switcher */}
          <Link
            href="/"
            title="Open Master Switcher Console"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1d212d] hover:bg-[#262b3a] border border-[#262b3a] text-xs font-mono text-emerald-400 hover:text-emerald-300 transition-all font-semibold"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Master Switcher</span>
          </Link>
        </div>
      </header>

      {/* Multiview 4x2 Grid filling the screen */}
      <main className="flex-1 flex flex-col justify-start">
        <MultiviewGrid
          slots={slots}
          onTakeLive={takeLive}
          onTakePreview={takePreview}
          onRename={renameCamera}
          onKick={kickCamera}
          onAddVirtual={addVirtualCamera}
          onRemoveVirtual={removeVirtualCamera}
          onAddWebcam={addWebcamCamera}
          onOpenMobileModal={() => setIsMobileModalOpen(true)}
        />
      </main>

      {/* Mobile Connect QR Modal */}
      <MobileConnectModal
        isOpen={isMobileModalOpen}
        onClose={() => setIsMobileModalOpen(false)}
        slots={slots}
        otp={otp}
        hostIps={hostIps}
        mainPort={mainPort}
        auxPort={auxPort}
        httpsPort={httpsPort}
      />
    </div>
  );
}
