'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CameraSlotData } from '@/types/cam-studio';
import {
  Radio,
  Pencil,
  Trash2,
  Tv,
  Sparkles,
  Volume2,
  Check,
  X,
} from 'lucide-react';

interface CameraSlotCardProps {
  slot: CameraSlotData;
  onTakeLive: () => void;
  onRename: (newName: string) => void;
  onKick: () => void;
  onAddVirtual: () => void;
  onRemoveVirtual: () => void;
}

export function CameraSlotCard({
  slot,
  onTakeLive,
  onRename,
  onKick,
  onAddVirtual,
  onRemoveVirtual,
}: CameraSlotCardProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isEditingName, setIsEditingName] = useState(false);
  const [editNameValue, setEditNameValue] = useState(slot.name);

  useEffect(() => {
    setEditNameValue(slot.name);
  }, [slot.name]);

  useEffect(() => {
    if (videoRef.current && slot.stream) {
      videoRef.current.srcObject = slot.stream;
      videoRef.current.play().catch(() => {});
    } else if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, [slot.stream]);

  const handleSaveRename = () => {
    if (editNameValue.trim()) {
      onRename(editNameValue.trim());
    }
    setIsEditingName(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSaveRename();
    if (e.key === 'Escape') {
      setEditNameValue(slot.name);
      setIsEditingName(false);
    }
  };

  // Connected state: Live vs Standby vs Empty
  const isConnected = slot.isConnected && !!slot.stream;
  const isLive = slot.isLive;

  return (
    <div
      onClick={isConnected && !isLive ? onTakeLive : undefined}
      className={`relative group flex flex-col justify-between aspect-video rounded-xl overflow-hidden bg-zinc-950 transition-all duration-200 select-none ${
        isLive
          ? 'border-[3px] border-red-500 shadow-lg shadow-red-600/25 ring-2 ring-red-500/20'
          : isConnected
          ? 'border-2 border-emerald-500/80 hover:border-emerald-400 hover:shadow-md hover:shadow-emerald-500/20 cursor-pointer'
          : 'border border-dashed border-zinc-800 hover:border-zinc-700 bg-zinc-900/40'
      }`}
    >
      {/* Video Feed or Empty Placeholder */}
      {isConnected ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 w-full h-full object-cover bg-black"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-3 text-center">
          <div className="w-10 h-10 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-600 mb-2">
            <Tv className="w-5 h-5" />
          </div>
          <span className="text-xs font-semibold text-zinc-400">
            SLOT {slot.slot} EMPTY
          </span>
          <span className="text-[10px] text-zinc-500 mt-0.5 max-w-[140px] leading-tight">
            Waiting for camera phone or simulated feed
          </span>
          <button
            onClick={e => {
              e.stopPropagation();
              onAddVirtual();
            }}
            className="mt-2.5 text-[11px] font-medium px-2.5 py-1 rounded-md bg-zinc-850 hover:bg-zinc-800 text-indigo-400 border border-zinc-700/80 hover:border-indigo-500/50 flex items-center gap-1 transition-all"
          >
            <Sparkles className="w-3 h-3 text-indigo-400" />
            Simulate Feed
          </button>
        </div>
      )}

      {/* Top Header Bar */}
      <div className="relative z-10 p-2 bg-gradient-to-b from-black/85 via-black/40 to-transparent flex items-center justify-between gap-1 text-white pointer-events-auto">
        {/* Slot Badge & Name */}
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`px-1.5 py-0.5 rounded text-[11px] font-bold font-mono tracking-wider ${
              isLive
                ? 'bg-red-600 text-white'
                : isConnected
                ? 'bg-emerald-600 text-white'
                : 'bg-zinc-800 text-zinc-400'
            }`}
          >
            CAM {slot.slot}
          </span>

          {isEditingName ? (
            <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
              <input
                type="text"
                value={editNameValue}
                onChange={e => setEditNameValue(e.target.value)}
                onKeyDown={handleKeyDown}
                autoFocus
                className="w-24 px-1.5 py-0.5 text-xs bg-zinc-900 border border-zinc-600 rounded text-white focus:outline-none focus:border-red-500"
              />
              <button
                onClick={handleSaveRename}
                className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-emerald-400"
              >
                <Check className="w-3 h-3" />
              </button>
              <button
                onClick={() => setIsEditingName(false)}
                className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-400"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1 truncate">
              <span className="text-xs font-semibold text-zinc-200 truncate drop-shadow">
                {slot.name}
              </span>
              {isConnected && (
                <button
                  onClick={e => {
                    e.stopPropagation();
                    setIsEditingName(true);
                  }}
                  title="Rename camera"
                  className="opacity-0 group-hover:opacity-100 p-1 hover:text-zinc-100 text-zinc-400 transition-opacity"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Tally Badge & Actions */}
        <div className="flex items-center gap-1">
          {isConnected && (
            <span
              className={`text-[10px] font-bold tracking-wider px-1.5 py-0.5 rounded ${
                isLive
                  ? 'bg-red-600 text-white shadow-sm shadow-red-500/50 animate-pulse'
                  : 'bg-emerald-950/90 text-emerald-400 border border-emerald-500/40'
              }`}
            >
              {isLive ? 'LIVE' : 'STANDBY'}
            </span>
          )}

          {/* Remove / Kick button */}
          {isConnected && (
            <button
              onClick={e => {
                e.stopPropagation();
                if (slot.isVirtual) {
                  onRemoveVirtual();
                } else {
                  onKick();
                }
              }}
              title={slot.isVirtual ? 'Remove virtual camera' : 'Disconnect camera unit'}
              className="opacity-0 group-hover:opacity-100 p-1 hover:bg-zinc-800/80 rounded text-zinc-400 hover:text-red-400 transition-all"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Bottom Footer: Audio Meter & Action Buttons */}
      <div className="relative z-10 p-2 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex items-center justify-between gap-2 pointer-events-auto">
        {isConnected ? (
          <>
            {/* Audio Meter Bar */}
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <Volume2
                className={`w-3.5 h-3.5 ${
                  isLive ? 'text-red-400' : 'text-zinc-500'
                }`}
              />
              <div className="h-1.5 flex-1 bg-zinc-800 rounded-full overflow-hidden flex">
                <div
                  className={`h-full transition-all duration-75 ${
                    (slot.audioLevel || 0) > 80
                      ? 'bg-red-500'
                      : (slot.audioLevel || 0) > 50
                      ? 'bg-amber-400'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${slot.audioLevel || 0}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-zinc-400">
                {slot.profile === 'PROGRAM' ? 'HD' : 'SD'}
              </span>
            </div>

            {/* CUT / TAKE LIVE Button */}
            <button
              onClick={e => {
                e.stopPropagation();
                onTakeLive();
              }}
              className={`text-[11px] font-bold px-2.5 py-1 rounded transition-all shadow-sm ${
                isLive
                  ? 'bg-red-700 text-white hover:bg-red-800'
                  : 'bg-zinc-800 hover:bg-red-600 text-zinc-200 hover:text-white border border-zinc-700 hover:border-red-500'
              }`}
            >
              {isLive ? 'LIVE' : 'TAKE LIVE'}
            </button>
          </>
        ) : (
          <div className="w-full text-center">
            <span className="text-[10px] font-mono text-zinc-500">
              SLOT READY
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
