'use client';

import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { CameraSlotData } from '@/types/cam-studio';
import { useStudioRelayViewer } from '@/hooks/useStudioRelayViewer';
import { MultiviewGrid } from '@/components/studio/MultiviewGrid';
import { MobileConnectModal } from '@/components/studio/MobileConnectModal';
import {
  LayoutGrid,
  Wifi,
  ExternalLink,
  Maximize2,
  Minimize2,
  ArrowDownToLine,
} from 'lucide-react';

const TOTAL_SLOTS = 8;
const noopSubscribe = () => () => {};

export default function MultiviewPage() {
  const {
    directorOnline,
    isWsConnected,
    programState,
    studioMeta,
    videoStreams,
    telemetryBySlot,
    sendMultiviewCommand,
  } = useStudioRelayViewer({ source: 'multiview', videoTrackCount: TOTAL_SLOTS });

  const [isMobileModalOpen, setIsMobileModalOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const isPopoutWindow = useSyncExternalStore(
    noopSubscribe,
    () => window.name === 'CamStudio_Multiview_Popout',
    () => false
  );

  const liveCameraId = directorOnline && programState
    ? programState.liveCameraId
    : studioMeta?.liveCameraId ?? null;
  const otp = studioMeta?.otp ?? '------';
  const hostIps = useMemo(() => studioMeta?.hostIps ?? [], [studioMeta?.hostIps]);
  const mainPort = studioMeta?.mainPort ?? 3000;
  const auxPort = studioMeta?.auxPort ?? null;
  const httpsPort = studioMeta?.httpsPort ?? null;

  const slots: CameraSlotData[] = useMemo(() => {
    const stateSlots = directorOnline ? programState?.slots ?? null : null;
    const serverCameras = studioMeta?.cameras ?? [];

    return Array.from({ length: TOTAL_SLOTS }, (_, i) => {
      const slotNum = i + 1;
      const meta = stateSlots?.find(s => s.slot === slotNum);
      if (meta) {
        const telemetry = telemetryBySlot[slotNum];
        const stream =
          meta.isConnected && meta.hasStream ? videoStreams[slotNum - 1] ?? null : null;
        return {
          slot: slotNum,
          id: meta.id,
          name: meta.name,
          isLive: meta.isLive,
          isPreview: meta.isPreview,
          isAudioMuted: !meta.isLive,
          profile: meta.isLive ? 'PROGRAM' : 'PREVIEW',
          isConnected: meta.isConnected,
          isVirtual: !!meta.localSource,
          localSource: meta.localSource,
          sourceType: meta.sourceType,
          stream,
          audioLevel: telemetry?.audioLevel ?? 0,
          fps: telemetry?.fps ?? (meta.isLive || meta.localSource ? 30 : 20),
          resolution: telemetry?.resolution ?? (meta.isLive ? '1280x720' : '640x360'),
          visionScore: telemetry?.visionScore,
        };
      }

      const cam = serverCameras.find(c => c.slot === slotNum);
      if (cam) {
        return {
          slot: slotNum,
          id: cam.id,
          name: cam.name,
          isLive: cam.isLive,
          isPreview: false,
          isAudioMuted: cam.isAudioMuted,
          profile: cam.profile,
          sourceType: cam.sourceType || 'camera',
          isConnected: true,
          stream: null,
          audioLevel: 0,
          resolution: cam.profile === 'PROGRAM' ? '1280x720' : '640x360',
          fps: cam.profile === 'PROGRAM' ? 30 : 20,
        };
      }

      return {
        slot: slotNum,
        id: null,
        name: `CAM ${slotNum}`,
        isLive: false,
        isPreview: false,
        isAudioMuted: true,
        profile: 'PREVIEW',
        isConnected: false,
        stream: null,
        audioLevel: 0,
        resolution: '640x360',
        fps: 20,
      };
    });
  }, [directorOnline, programState?.slots, studioMeta?.cameras, telemetryBySlot, videoStreams]);

  const liveSlot = liveCameraId ? slots.find(s => s.id === liveCameraId) || null : null;
  const connectedCount = slots.filter(s => s.isConnected).length;

  const takeLive = useCallback(
    (cameraId: string | null) => sendMultiviewCommand({ action: 'takeLive', cameraId }),
    [sendMultiviewCommand]
  );
  const takePreview = useCallback(
    (cameraId: string | null) => sendMultiviewCommand({ action: 'takePreview', cameraId }),
    [sendMultiviewCommand]
  );
  const executeCut = useCallback(
    () => sendMultiviewCommand({ action: 'cut' }),
    [sendMultiviewCommand]
  );
  const executeAutoTake = useCallback(
    () => sendMultiviewCommand({ action: 'autoTake' }),
    [sendMultiviewCommand]
  );
  const renameCamera = useCallback(
    (cameraId: string, newName: string) =>
      sendMultiviewCommand({ action: 'rename', cameraId, newName }),
    [sendMultiviewCommand]
  );
  const kickCamera = useCallback(
    (cameraId: string) => sendMultiviewCommand({ action: 'kick', cameraId }),
    [sendMultiviewCommand]
  );
  const addVirtualCamera = useCallback(
    (slot: number) => sendMultiviewCommand({ action: 'addVirtual', slot }),
    [sendMultiviewCommand]
  );
  const removeVirtualCamera = useCallback(
    (slot: number) => sendMultiviewCommand({ action: 'removeVirtual', slot }),
    [sendMultiviewCommand]
  );

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const syncFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', syncFs);
    return () => document.removeEventListener('fullscreenchange', syncFs);
  }, []);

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
  }, [slots, takeLive, executeAutoTake, executeCut, toggleFullscreen]);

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

          {isPopoutWindow && (
            <button
              onClick={() => window.close()}
              title="Close popup window and re-dock Multiview inside Master Switcher"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-blue-500/20 hover:bg-blue-500/30 border border-blue-500/40 text-xs font-mono text-blue-300 font-semibold transition-all"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Re-dock Here</span>
            </button>
          )}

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

      {/* Notice banner if Master Switcher host tab is offline */}
      {isWsConnected && !directorOnline && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 rounded-lg bg-amber-950/40 border border-amber-500/30 text-amber-200 text-xs font-mono">
          <span>
            Master Switcher tab is offline — keep the main Studio Console open to relay live camera and virtual feeds here.
          </span>
          <Link
            href="/"
            className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 font-bold transition-all"
          >
            Open Master Switcher
          </Link>
        </div>
      )}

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
