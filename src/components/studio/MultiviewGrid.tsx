'use client';

import React from 'react';
import { CameraSlotData } from '@/types/cam-studio';
import { CameraSlotCard } from './CameraSlotCard';

interface MultiviewGridProps {
  slots: CameraSlotData[];
  onTakeLive: (cameraId: string | null) => void;
  onRename: (cameraId: string, newName: string) => void;
  onKick: (cameraId: string) => void;
  onAddVirtual: (slot: number) => void;
  onRemoveVirtual: (slot: number) => void;
}

export function MultiviewGrid({
  slots,
  onTakeLive,
  onRename,
  onKick,
  onAddVirtual,
  onRemoveVirtual,
}: MultiviewGridProps) {
  return (
    <div className="flex-1 flex flex-col justify-start">
      <div className="flex items-center justify-between px-1 mb-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-zinc-300">
            Multiview Switcher Grid
          </span>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-zinc-800 text-zinc-400">
            8 Slots (CAM 1 - CAM 8)
          </span>
        </div>
        <div className="text-[11px] text-zinc-500">
          Click any camera slot or button to cut to LIVE Program
        </div>
      </div>

      {/* 4 columns on large screens, 2 on medium, 1 on small */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        {slots.map(slot => (
          <CameraSlotCard
            key={slot.slot}
            slot={slot}
            onTakeLive={() => onTakeLive(slot.id)}
            onRename={newName => slot.id && onRename(slot.id, newName)}
            onKick={() => slot.id && onKick(slot.id)}
            onAddVirtual={() => onAddVirtual(slot.slot)}
            onRemoveVirtual={() => onRemoveVirtual(slot.slot)}
          />
        ))}
      </div>
    </div>
  );
}
