'use client';

import React, { useState } from 'react';
import { CameraSlotData } from '@/types/cam-studio';
import { CameraSlotCard } from './CameraSlotCard';
import { WebcamDevice } from '@/lib/webcam';
import {
  LayoutGrid,
  QrCode,
  AppWindow,
  ExternalLink,
  Maximize2,
  Minimize2,
  ArrowDownToLine,
} from 'lucide-react';

interface MultiviewGridProps {
  slots: CameraSlotData[];
  onTakeLive: (cameraId: string | null) => void;
  onTakePreview?: (cameraId: string | null) => void;
  onRename: (cameraId: string, newName: string) => void;
  onKick: (cameraId: string) => void;
  onAddVirtual: (slot: number) => void;
  onRemoveVirtual: (slot: number) => void;
  onAddWebcam?: (slot: number, device: WebcamDevice) => Promise<void>;
  onAddScreen?: (slot: number) => Promise<void>;
  onOpenMobileModal?: () => void;
  onPopoutWindow?: () => void;
  newTabHref?: string;
  isPopout?: boolean;
  onRedock?: () => void;
}

export function MultiviewGrid({
  slots,
  onTakeLive,
  onTakePreview,
  onRename,
  onKick,
  onAddVirtual,
  onRemoveVirtual,
  onAddWebcam,
  onAddScreen,
  onOpenMobileModal,
  onPopoutWindow,
  newTabHref,
  isPopout = false,
  onRedock,
}: MultiviewGridProps) {
  const usedWebcamIds = slots.flatMap(s => (s.localSource === 'webcam' && s.deviceId ? [s.deviceId] : []));
  const [activeFilter, setActiveFilter] = useState<'all' | 'online' | 'virtual'>('all');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const onlineCount = slots.filter(s => s.isConnected).length;
  const virtualCount = slots.filter(s => s.localSource === 'simulator').length;

  const filteredSlots = slots.filter(slot => {
    if (activeFilter === 'online') return slot.isConnected;
    if (activeFilter === 'virtual') return slot.localSource === 'simulator';
    return true;
  });

  return (
    <section className={`flex flex-col justify-start w-full gap-2.5 ${isPopout ? 'p-2' : ''}`}>
      {/* Header bar with Filter Tabs & Window Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <LayoutGrid className="w-4 h-4 text-white" />
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-white">
              Camera Sources ({onlineCount} Ready)
            </span>
            {isPopout && (
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30">
                POPOUT MONITOR
              </span>
            )}
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1 bg-[#161922] p-0.5 rounded-lg border border-[#262b3a] text-xs font-mono">
            <button
              onClick={() => setActiveFilter('all')}
              className={`px-2.5 py-0.5 rounded transition-all ${
                activeFilter === 'all'
                  ? 'bg-[#262b3a] text-white font-bold shadow-sm'
                  : 'text-[#8a90a2] hover:text-white'
              }`}
            >
              All ({slots.length})
            </button>
            <button
              onClick={() => setActiveFilter('online')}
              className={`px-2.5 py-0.5 rounded transition-all ${
                activeFilter === 'online'
                  ? 'bg-emerald-950/70 text-emerald-400 font-bold border border-emerald-800/40'
                  : 'text-[#8a90a2] hover:text-white'
              }`}
            >
              Online ({onlineCount})
            </button>
            <button
              onClick={() => setActiveFilter('virtual')}
              className={`px-2.5 py-0.5 rounded transition-all ${
                activeFilter === 'virtual'
                  ? 'bg-amber-950/70 text-amber-400 font-bold border border-amber-800/40'
                  : 'text-[#8a90a2] hover:text-white'
              }`}
            >
              Simulated ({virtualCount})
            </button>
          </div>
        </div>

        {/* Action Controls: New Window, New Tab, Connect Phone, Fullscreen */}
        <div className="flex items-center gap-2">
          {/* Popout / Re-dock Controls */}
          {isPopout ? (
            <>
              <button
                onClick={toggleFullscreen}
                title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen (F)'}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161922] hover:bg-[#262b3a] text-[#8a90a2] hover:text-white border border-[#262b3a] text-xs font-mono transition-all"
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5 text-amber-400" /> : <Maximize2 className="w-3.5 h-3.5 text-white" />}
                <span className="hidden sm:inline">{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
              </button>

              {onRedock && (
                <button
                  onClick={onRedock}
                  title="Re-dock multiview into main studio window"
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border border-blue-500/40 text-xs font-mono transition-all font-semibold"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                  <span>Re-dock Here</span>
                </button>
              )}
            </>
          ) : (
            <>
              {/* Pop out as New Window */}
              {onPopoutWindow && (
                <button
                  onClick={onPopoutWindow}
                  title="Pop out Multiview as a separate floating window (ideal for 2nd monitor / dual-screen)"
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161922] hover:bg-[#262b3a] text-[#8a90a2] hover:text-white border border-[#262b3a] hover:border-blue-500/50 text-xs font-mono transition-all"
                >
                  <AppWindow className="w-3.5 h-3.5 text-blue-400" />
                  <span className="hidden sm:inline">New Window</span>
                </button>
              )}

              {/* Open in New Tab */}
              {newTabHref && (
                <a
                  href={newTabHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open dedicated Multiview Wall in a new browser tab"
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161922] hover:bg-[#262b3a] text-[#8a90a2] hover:text-white border border-[#262b3a] hover:border-indigo-500/50 text-xs font-mono transition-all"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-indigo-400" />
                  <span className="hidden sm:inline">New Tab</span>
                </a>
              )}
            </>
          )}

          {/* Quick Add Phone Button */}
          {onOpenMobileModal && (
            <button
              onClick={onOpenMobileModal}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-mono transition-all font-semibold"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>+ Connect New Phone</span>
            </button>
          )}
        </div>
      </div>

      {/* 4x2 Matrix Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
        {filteredSlots.map(slot => (
          <CameraSlotCard
            key={slot.slot}
            slot={slot}
            onTakeLive={() => onTakeLive(slot.id)}
            onTakePreview={() => onTakePreview?.(slot.id)}
            onRename={newName => slot.id && onRename(slot.id, newName)}
            onKick={() => slot.id && onKick(slot.id)}
            onAddVirtual={() => onAddVirtual(slot.slot)}
            onRemoveVirtual={() => onRemoveVirtual(slot.slot)}
            onAddWebcam={onAddWebcam && (device => onAddWebcam(slot.slot, device))}
            onAddScreen={onAddScreen && (() => onAddScreen(slot.slot))}
            usedWebcamIds={usedWebcamIds}
            onOpenQrModal={onOpenMobileModal}
          />
        ))}
      </div>
    </section>
  );
}