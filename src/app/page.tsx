'use client';

import React, { useState, useEffect, useCallback, useRef, useSyncExternalStore } from 'react';
import { useStudioDirector } from '@/hooks/useStudioDirector';
import { StudioHeader } from '@/components/studio/StudioHeader';
import { EasyProductionStage } from '@/components/studio/EasyProductionStage';
import { ProgramMonitor } from '@/components/studio/ProgramMonitor';
import { TransitionConsole } from '@/components/studio/TransitionConsole';
import { MultiviewGrid } from '@/components/studio/MultiviewGrid';
import { TelemetryDock } from '@/components/studio/TelemetryDock';
import { MobileConnectModal } from '@/components/studio/MobileConnectModal';
import { ObsConnectModal } from '@/components/studio/ObsConnectModal';
import { AppWindow, ArrowDownToLine } from 'lucide-react';

type UiMode = 'easy' | 'pro';
const UI_MODE_STORAGE_KEY = 'camstudio.uiMode';
const uiModeListeners = new Set<() => void>();

function readStoredUiMode(): UiMode {
  try {
    return localStorage.getItem(UI_MODE_STORAGE_KEY) === 'pro' ? 'pro' : 'easy';
  } catch {
    return 'easy';
  }
}

function subscribeUiMode(cb: () => void) {
  uiModeListeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === UI_MODE_STORAGE_KEY) cb();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    uiModeListeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

function writeStoredUiMode(next: UiMode) {
  try {
    localStorage.setItem(UI_MODE_STORAGE_KEY, next);
  } catch {}
  uiModeListeners.forEach(cb => cb());
}

export default function StudioHomePage() {
  const uiMode = useSyncExternalStore(
    subscribeUiMode,
    readStoredUiMode,
    () => 'easy' as const
  );
  const setUiMode = useCallback((next: UiMode | ((prev: UiMode) => UiMode)) => {
    const resolved = typeof next === 'function' ? next(readStoredUiMode()) : next;
    writeStoredUiMode(resolved);
  }, []);
  const [isMobileModalOpen, setIsMobileModalOpen] = useState(false);
  const [isObsModalOpen, setIsObsModalOpen] = useState(false);
  const [isMultiviewPoppedOut, setIsMultiviewPoppedOut] = useState(false);
  const popoutWindowRef = useRef<Window | null>(null);

  const handleClosePopout = useCallback(() => {
    const win = popoutWindowRef.current;
    popoutWindowRef.current = null;
    if (win && !win.closed) {
      try {
        win.close();
      } catch {}
    }
    setIsMultiviewPoppedOut(false);
  }, []);

  const handleOpenPopout = useCallback(() => {
    const existing = popoutWindowRef.current;
    if (existing && !existing.closed) {
      setIsMultiviewPoppedOut(true);
      try {
        existing.focus();
      } catch {}
      return;
    }

    const width = 1400;
    const height = 850;
    const left = window.screenX + Math.max(0, (window.outerWidth - width) / 2);
    const top = window.screenY + Math.max(0, (window.outerHeight - height) / 2);
    const win = window.open(
      '/multiview',
      'CamStudio_Multiview_Popout',
      `width=${width},height=${height},left=${Math.round(left)},top=${Math.round(top)},menubar=no,toolbar=no,location=no,status=no,resizable=yes,scrollbars=yes`
    );

    if (!win) {
      alert('Pop-up window was blocked by the browser. Please allow pop-ups for this site to use the separate window feature.');
      return;
    }

    popoutWindowRef.current = win;
    setIsMultiviewPoppedOut(true);
    try {
      win.focus();
    } catch {}
  }, []);

  useEffect(() => {
    if (!isMultiviewPoppedOut) return;
    const timer = setInterval(() => {
      const win = popoutWindowRef.current;
      if (!win || win.closed) {
        popoutWindowRef.current = null;
        setIsMultiviewPoppedOut(false);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [isMultiviewPoppedOut]);

  useEffect(() => {
    return () => {
      const win = popoutWindowRef.current;
      if (win && !win.closed) {
        try {
          win.close();
        } catch {}
      }
    };
  }, []);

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
    masterVolume,
    setMasterVolume,
    isRecording,
    recordDuration,
    uptimeSeconds,
    transitionType,
    setTransitionType,
    tbarPosition,
    setTbarPosition,
    isTransitioning,
    takeLive,
    takePreview,
    executeCut,
    executeAutoTake,
    renameCamera,
    kickCamera,
    regenerateOtp,
    addVirtualCamera,
    removeVirtualCamera,
    addWebcamCamera,
    addScreenShareCamera,
    startRecording,
    stopRecording,
    takeSnapshot,
    multiCamLayout,
    setMultiCamLayout,
    pipPosition,
    setPipPosition,
    videoFx,
    setVideoFx,
    autoDirectorConfig,
    setAutoDirectorConfig,
    autoDirectorLog,
    obsViewers,
    publishObsSubtitles,
  } = useStudioDirector({ publishObs: true, uiMode });

  // Active live & preview slots
  const liveSlot = liveCameraId ? slots.find(s => s.id === liveCameraId) || null : null;
  const previewSlot = previewCameraId ? slots.find(s => s.id === previewCameraId) || null : null;
  const connectedCount = slots.filter(s => s.isConnected).length;

  // Toggle Virtual Simulator for all empty slots
  const handleToggleSimulator = () => {
    const hasVirtual = slots.some(s => s.localSource === 'simulator');
    if (hasVirtual) {
      slots.forEach(s => {
        if (s.localSource === 'simulator') removeVirtualCamera(s.slot);
      });
    } else {
      const emptySlots = slots.filter(s => !s.isConnected);
      emptySlots.slice(0, 4).forEach(s => {
        addVirtualCamera(s.slot);
      });
    }
  };

  const handleToggleRecord = () => {
    if (isRecording) {
      stopRecording();
    } else {
      if (liveSlot && liveSlot.stream) {
        startRecording(liveSlot.stream);
      } else {
        alert('Please take a camera LIVE before starting recording.');
      }
    }
  };

  // Keyboard broadcast switcher hotkeys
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
      } else if (e.key === 'e' || e.key === 'E') {
        setUiMode(prev => (prev === 'easy' ? 'pro' : 'easy'));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [slots, takeLive, executeAutoTake, executeCut, setUiMode]);

  return (
    <div className="min-h-screen bg-[#0b0d13] text-[#e2e4ea] flex flex-col font-sans select-none">
      {/* Studio Top Header */}
      <StudioHeader
        otp={otp}
        hostIps={hostIps}
        mainPort={mainPort}
        auxPort={auxPort}
        isLive={!!liveCameraId}
        liveCameraName={liveSlot ? `CAM ${liveSlot.slot} - ${liveSlot.name}` : undefined}
        isWsConnected={isWsConnected}
        connectedCount={connectedCount}
        maxSlots={8}
        isRecording={isRecording}
        recordDuration={recordDuration}
        uptimeSeconds={uptimeSeconds}
        uiMode={uiMode}
        onToggleUiMode={() => setUiMode(prev => (prev === 'easy' ? 'pro' : 'easy'))}
        onSelectUiMode={setUiMode}
        onRegenerateOtp={regenerateOtp}
        onOpenMobileModal={() => setIsMobileModalOpen(true)}
        onOpenObsModal={() => setIsObsModalOpen(true)}
        obsConnectedCount={obsViewers.length}
        onToggleRecord={handleToggleRecord}
        onTakeSnapshot={() => {
          const video = document.querySelector('video') as HTMLVideoElement | null;
          takeSnapshot(video);
        }}
        onToggleSimulator={handleToggleSimulator}
        isSimulatorActive={slots.some(s => s.localSource === 'simulator')}
      />

      {/* Main Studio Viewport */}
      <main className="flex-1 p-3 md:p-4 flex flex-col gap-4 max-w-[1720px] w-full mx-auto">
        {/* Production Stage: Either Easy (Two-Up) or Pro (Hardware Deck) */}
        {uiMode === 'easy' ? (
          /* Easy Mode: Streamlined Two-Up Stage (Preview + Live) with Collapsible Audio Drawer */
          <section className="w-full">
            <EasyProductionStage
              liveSlot={liveSlot}
              previewSlot={previewSlot}
              slots={slots}
              masterVolume={masterVolume}
              onVolumeChange={setMasterVolume}
              onTakeSnapshot={takeSnapshot}
              onStandby={() => takeLive(null)}
              onCut={executeCut}
              onAutoTake={executeAutoTake}
              transitionType={transitionType}
              onTransitionTypeChange={setTransitionType}
              isTransitioning={isTransitioning}
              onSubtitleSync={publishObsSubtitles}
              onOpenMobileModal={() => setIsMobileModalOpen(true)}
              onToggleSimulator={handleToggleSimulator}
            />
          </section>
        ) : (
          /* Pro Mode: 12-Col Split with Master Monitor, Crosspoint Bus, T-Bar & 4-Ch Audio DSP */
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-4 w-full">
            {/* Left Column: Program (PGM) Master Monitor & Crosspoint Bus */}
            <div className="xl:col-span-8 flex flex-col gap-3">
              <ProgramMonitor
                liveSlot={liveSlot}
                previewSlot={previewSlot}
                slots={slots}
                masterVolume={masterVolume}
                onVolumeChange={setMasterVolume}
                onTakeSnapshot={takeSnapshot}
                onStandby={() => takeLive(null)}
                onTakeLive={takeLive}
                onTakePreview={takePreview}
                multiCamLayout={multiCamLayout}
                onMultiCamLayoutChange={setMultiCamLayout}
                pipPosition={pipPosition}
                onPipPositionChange={setPipPosition}
                videoFx={videoFx}
                onVideoFxChange={setVideoFx}
                autoDirector={autoDirectorConfig}
                onAutoDirectorChange={setAutoDirectorConfig}
                autoDirectorLog={autoDirectorLog}
                onSubtitleSync={publishObsSubtitles}
                onOpenMobileModal={() => setIsMobileModalOpen(true)}
                onToggleSimulator={handleToggleSimulator}
              />
            </div>

            {/* Right Column: Tactile Transition Deck & 4-Channel Audio DSP Strips */}
            <div className="xl:col-span-4 flex flex-col gap-3">
              <TransitionConsole
                transitionType={transitionType}
                onTransitionTypeChange={setTransitionType}
                tbarPosition={tbarPosition}
                onTbarChange={setTbarPosition}
                isTransitioning={isTransitioning}
                onCut={executeCut}
                onAutoTake={executeAutoTake}
                slots={slots}
                previewSlot={previewSlot}
                liveSlot={liveSlot}
              />
            </div>
          </section>
        )}

        {/* Multiview Switcher Grid with Filter Tabs & Friendly Camera Cards */}
        <section className="w-full flex-1">
          {isMultiviewPoppedOut ? (
            /* In-page Re-dock Slate Placeholder */
            <div className="w-full py-12 px-6 rounded-2xl bg-[#0f1117] border border-dashed border-[#262b3a] flex flex-col items-center justify-center text-center gap-3 shadow-inner">
              <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400 shadow-lg">
                <AppWindow className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-sm font-mono font-bold text-white tracking-wide uppercase">
                  Multiview Popped Out in Separate Window
                </h3>
                <p className="text-xs text-[#8a90a2] mt-1 max-w-md">
                  The 8-channel camera matrix is currently floating in an independent monitor window. Ideal for dual-monitor or TV setups.
                </p>
              </div>
              <div className="flex items-center gap-2 mt-2">
                <button
                  onClick={handleClosePopout}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border border-blue-500/40 text-xs font-mono font-bold transition-all shadow-sm"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                  <span>Re-dock Multiview Here</span>
                </button>
                <a
                  href="/multiview"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-[#161922] hover:bg-[#262b3a] text-[#8a90a2] hover:text-white border border-[#262b3a] text-xs font-mono transition-all"
                >
                  Open New Tab
                </a>
              </div>
            </div>
          ) : (
            <MultiviewGrid
              slots={slots}
              onTakeLive={takeLive}
              onTakePreview={takePreview}
              onRename={renameCamera}
              onKick={kickCamera}
              onAddVirtual={addVirtualCamera}
              onRemoveVirtual={removeVirtualCamera}
              onAddWebcam={addWebcamCamera}
              onAddScreen={addScreenShareCamera}
              onOpenMobileModal={() => setIsMobileModalOpen(true)}
              onPopoutWindow={handleOpenPopout}
              newTabHref="/multiview"
            />
          )}
        </section>
      </main>

      {/* Collapsible Telemetry & Shortcuts Bottom Dock */}
      <TelemetryDock
        isWsConnected={isWsConnected}
        mainPort={mainPort}
        primaryIp={hostIps[0] || '127.0.0.1'}
        connectedCount={connectedCount}
        maxSlots={8}
        liveSlotNumber={liveSlot?.slot}
        previewSlotNumber={previewSlot?.slot}
      />

      {/* Mobile Connect QR Code & Instructions Modal */}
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

      {/* OBS Studio Browser Source Setup Modal */}
      <ObsConnectModal
        isOpen={isObsModalOpen}
        onClose={() => setIsObsModalOpen(false)}
        hostIps={hostIps}
        mainPort={mainPort}
        slots={slots}
        obsViewers={obsViewers}
      />
    </div>
  );
}