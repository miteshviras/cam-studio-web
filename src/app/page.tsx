'use client';

import React, { useState } from 'react';
import { useStudioDirector } from '@/hooks/useStudioDirector';
import { StudioHeader } from '@/components/studio/StudioHeader';
import { ProgramMonitor } from '@/components/studio/ProgramMonitor';
import { MultiviewGrid } from '@/components/studio/MultiviewGrid';
import { MobileConnectModal } from '@/components/studio/MobileConnectModal';

export default function StudioHomePage() {
  const {
    slots,
    liveCameraId,
    otp,
    hostIps,
    mainPort,
    auxPort,
    isWsConnected,
    masterVolume,
    setMasterVolume,
    isRecording,
    recordDuration,
    takeLive,
    renameCamera,
    kickCamera,
    regenerateOtp,
    addVirtualCamera,
    removeVirtualCamera,
    startRecording,
    stopRecording,
    takeSnapshot,
  } = useStudioDirector();

  const [isMobileModalOpen, setIsMobileModalOpen] = useState(false);
  const [isSimulatorPanelOpen, setIsSimulatorPanelOpen] = useState(false);

  // Active live slot
  const liveSlot = slots.find(s => s.id === liveCameraId) || null;
  const connectedCount = slots.filter(s => s.isConnected).length;

  // Toggle Virtual Simulator for all empty slots
  const handleToggleSimulator = () => {
    const hasVirtual = slots.some(s => s.isVirtual);
    if (hasVirtual) {
      // Remove all virtual cameras
      slots.forEach(s => {
        if (s.isVirtual) removeVirtualCamera(s.slot);
      });
      setIsSimulatorPanelOpen(false);
    } else {
      // Spawn virtual cameras for first 4 empty slots (or all)
      const emptySlots = slots.filter(s => !s.isConnected);
      emptySlots.slice(0, 4).forEach(s => {
        addVirtualCamera(s.slot);
      });
      setIsSimulatorPanelOpen(true);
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

  return (
    <div className="min-h-screen bg-zinc-950 text-white flex flex-col font-sans select-none">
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
        onRegenerateOtp={regenerateOtp}
        onOpenMobileModal={() => setIsMobileModalOpen(true)}
        onToggleRecord={handleToggleRecord}
        onToggleSimulator={handleToggleSimulator}
        isSimulatorActive={slots.some(s => s.isVirtual)}
      />

      {/* Main Studio Viewport */}
      <main className="flex-1 p-3 md:p-4 flex flex-col gap-4 max-w-[1600px] w-full mx-auto">
        {/* Top: Program (PGM) Monitor */}
        <section className="w-full flex justify-center">
          <div className="w-full max-w-4xl">
            <ProgramMonitor
              liveSlot={liveSlot}
              masterVolume={masterVolume}
              onVolumeChange={setMasterVolume}
              onTakeSnapshot={takeSnapshot}
              onStandby={() => takeLive(null)}
            />
          </div>
        </section>

        {/* Bottom: 8-Slot Multiview Grid */}
        <section className="w-full flex-1">
          <MultiviewGrid
            slots={slots}
            onTakeLive={takeLive}
            onRename={renameCamera}
            onKick={kickCamera}
            onAddVirtual={addVirtualCamera}
            onRemoveVirtual={removeVirtualCamera}
          />
        </section>
      </main>

      {/* Mobile Connect QR Code & Instructions Modal */}
      <MobileConnectModal
        isOpen={isMobileModalOpen}
        onClose={() => setIsMobileModalOpen(false)}
        otp={otp}
        hostIps={hostIps}
        mainPort={mainPort}
        auxPort={auxPort}
      />
    </div>
  );
}
