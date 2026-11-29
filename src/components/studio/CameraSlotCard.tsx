'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CameraSlotData } from '@/types/cam-studio';
import { listWebcams, webcamErrorMessage, WebcamDevice } from '@/lib/webcam';
import { screenShareErrorMessage } from '@/lib/screenshare';
import {
  Webcam,
  MonitorUp,
  Pencil,
  Trash2,
  Volume2,
  Check,
  X,
  VideoOff,
  QrCode,
  Activity,
  Tv2,
} from 'lucide-react';

interface CameraSlotCardProps {
  slot: CameraSlotData;
  onTakeLive: () => void;
  onTakePreview?: () => void;
  onRename: (newName: string) => void;
  onKick: () => void;
  onAddVirtual: () => void;
  onRemoveVirtual: () => void;
  onOpenQrModal?: () => void;
  onAddWebcam?: (device: WebcamDevice) => Promise<void>;
  onAddScreen?: () => Promise<void>;
  usedWebcamIds?: string[]; // webcams already feeding another slot
}

type WebcamPickerState = { devices: WebcamDevice[] | null; error?: string; opening?: string };

export function CameraSlotCard({
  slot,
  onTakeLive,
  onTakePreview,
  onRename,
  onKick,
  onAddVirtual,
  onRemoveVirtual,
  onOpenQrModal,
  onAddWebcam,
  onAddScreen,
  usedWebcamIds = [],
}: CameraSlotCardProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isEditingName, setIsEditingName] = useState(false);
  const [editNameValue, setEditNameValue] = useState(slot.name);
  const [isVideoActive, setIsVideoActive] = useState(false);
  const [webcamPicker, setWebcamPicker] = useState<WebcamPickerState | null>(null);
  const [screenError, setScreenError] = useState<string | null>(null);

  const pickScreen = async () => {
    if (!onAddScreen) return;
    setScreenError(null);
    try {
      await onAddScreen();
    } catch (err) {
      // Ignore silent picker cancellation on secure contexts; surface actionable errors (e.g. insecure HTTP or blocked).
      const isCancel = err instanceof DOMException && err.name === 'NotAllowedError';
      if (!isCancel || !window.isSecureContext) {
        setScreenError(screenShareErrorMessage(err));
      }
    }
  };

  const openWebcamPicker = async () => {
    setWebcamPicker({ devices: null });
    try {
      setWebcamPicker({ devices: await listWebcams() });
    } catch (err) {
      setWebcamPicker({ devices: [], error: webcamErrorMessage(err) });
    }
  };

  const pickWebcam = async (device: WebcamDevice) => {
    if (!onAddWebcam) return;
    setWebcamPicker(p => ({ devices: p?.devices ?? [], opening: device.deviceId }));
    try {
      await onAddWebcam(device);
      setWebcamPicker(null);
    } catch (err) {
      setWebcamPicker(p => ({ devices: p?.devices ?? [], error: webcamErrorMessage(err) }));
    }
  };

  useEffect(() => {
    setEditNameValue(slot.name);
  }, [slot.name]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (slot.stream) {
      if (video.srcObject !== slot.stream) {
        video.srcObject = slot.stream;
      }
      video.muted = true;
      video.playsInline = true;

      const checkActive = () => {
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          setIsVideoActive(true);
        }
      };

      const onLoaded = () => {
        video.play().catch(e => console.warn('Preview video play caught:', e));
        checkActive();
      };

      const onPlaying = () => {
        checkActive();
      };

      video.addEventListener('loadedmetadata', onLoaded);
      video.addEventListener('loadeddata', onPlaying);
      video.addEventListener('canplay', onPlaying);
      video.addEventListener('playing', onPlaying);
      video.addEventListener('timeupdate', checkActive);
      video.addEventListener('resize', checkActive);

      video.play().catch(() => {});
      checkActive();

      return () => {
        video.removeEventListener('loadedmetadata', onLoaded);
        video.removeEventListener('loadeddata', onPlaying);
        video.removeEventListener('canplay', onPlaying);
        video.removeEventListener('playing', onPlaying);
        video.removeEventListener('timeupdate', checkActive);
        video.removeEventListener('resize', checkActive);
      };
    } else {
      setIsVideoActive(false);
      video.srcObject = null;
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

  const isConnected = slot.isConnected;
  const hasStream = !!slot.stream;
  const isLive = slot.isLive;
  const isPreview = slot.isPreview;
  const isVirtual = slot.isVirtual;
  const isScreenShare = slot.localSource === 'screen' || slot.sourceType === 'screen';
  const audioLevel = slot.audioLevel || 0;

  return (
    <div
      onClick={isConnected && !isLive ? (onTakePreview || onTakeLive) : undefined}
      className={`relative group flex flex-col justify-between aspect-video rounded-xl overflow-hidden bg-[#0f1117] transition-all duration-200 select-none shadow-md ${
        isLive
          ? 'ring-2 ring-red-500 shadow-[0_0_16px_rgba(239,68,68,0.3)] ring-offset-1 ring-offset-[#0b0d13]'
          : isPreview
          ? 'ring-2 ring-emerald-500 shadow-[0_0_16px_rgba(16,185,129,0.3)] ring-offset-1 ring-offset-[#0b0d13]'
          : isConnected
          ? 'border border-[#262b3a] hover:border-amber-400/50 hover:shadow-lg cursor-pointer'
          : 'border border-dashed border-[#262b3a] bg-[#13161f]/70'
      }`}
    >
      {/* Video Feed, Connecting Spinner, or Empty Placeholder */}
      {hasStream && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full ${
            isScreenShare ? 'object-contain' : 'object-cover'
          } bg-black transition-opacity duration-300 ${
            isVideoActive ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {isConnected && (!hasStream || !isVideoActive) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-3 text-center bg-[#13161f]/95 z-0">
          <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mb-2" />
          <span className="text-xs font-mono font-semibold text-emerald-400">
            CONNECTING FEED...
          </span>
          <span className="text-[10px] text-[#8a90a2] mt-1 max-w-[150px] truncate font-mono">
            {slot.name}
          </span>
        </div>
      )}

      {!isConnected && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-2.5 text-center">
          <div className="hidden xl:flex w-8 h-8 rounded-full bg-[#1d212d] border border-[#262b3a] items-center justify-center text-[#8a90a2] mb-1.5">
            <VideoOff className="w-4 h-4" />
          </div>
          <span className="text-xs font-mono font-bold text-white uppercase">
            CAM {slot.slot} : OFFLINE
          </span>
          <span className="hidden xl:inline text-[10px] font-mono text-[#8a90a2] mt-0.5 leading-tight">
            Waiting for camera signal
          </span>
          <div className="flex flex-wrap items-center justify-center gap-1.5 mt-1.5 xl:mt-2">
            <button
              onClick={e => {
                e.stopPropagation();
                onAddVirtual();
              }}
              className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#1d212d] hover:bg-[#262b3a] text-amber-400 border border-amber-500/30 flex items-center gap-1 transition-all"
            >
              <Tv2 className="w-2.5 h-2.5 text-amber-400" />
              Simulate
            </button>
            {onAddWebcam && (
              <button
                onClick={e => {
                  e.stopPropagation();
                  openWebcamPicker();
                }}
                className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#1d212d] hover:bg-[#262b3a] text-sky-400 border border-sky-500/30 flex items-center gap-1 transition-all"
              >
                <Webcam className="w-2.5 h-2.5" />
                Webcam
              </button>
            )}
            {onAddScreen && (
              <button
                onClick={e => {
                  e.stopPropagation();
                  void pickScreen();
                }}
                title="Share a screen, application window, or browser tab to this slot"
                className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#1d212d] hover:bg-[#262b3a] text-violet-300 border border-violet-500/35 flex items-center gap-1 transition-all"
              >
                <MonitorUp className="w-2.5 h-2.5" />
                Screen
              </button>
            )}
            {onOpenQrModal && (
              <button
                onClick={e => {
                  e.stopPropagation();
                  onOpenQrModal();
                }}
                className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#1d212d] hover:bg-[#262b3a] text-emerald-400 border border-emerald-500/30 flex items-center gap-1 transition-all"
              >
                <QrCode className="w-2.5 h-2.5" />
                QR
              </button>
            )}
          </div>
          {screenError && (
            <div
              onClick={e => e.stopPropagation()}
              className="mt-1.5 flex items-center gap-1 text-[9px] leading-tight text-red-300 bg-red-950/70 border border-red-800/60 rounded px-1.5 py-0.5 max-w-full"
            >
              <span className="truncate">{screenError}</span>
              <button
                onClick={() => setScreenError(null)}
                aria-label="Dismiss screen share error"
                className="shrink-0 text-red-200 hover:text-white"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Webcam picker: choose which local webcam feeds this slot */}
      {!isConnected && webcamPicker && (
        <div
          onClick={e => e.stopPropagation()}
          className="absolute inset-0 z-20 bg-[#0f1117]/95 p-2 flex flex-col gap-1.5 overflow-y-auto"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono font-bold text-white uppercase tracking-wider">
              Webcam → CAM {slot.slot}
            </span>
            <button
              onClick={() => setWebcamPicker(null)}
              aria-label="Close webcam list"
              className="p-0.5 rounded text-[#8a90a2] hover:text-white hover:bg-[#262b3a]"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
          {webcamPicker.error && (
            <p className="text-[10px] leading-snug text-red-300 bg-red-950/60 border border-red-800/60 rounded px-1.5 py-1">
              {webcamPicker.error}
            </p>
          )}
          {webcamPicker.devices === null ? (
            <p className="text-[10px] font-mono text-[#8a90a2]">Looking for webcams…</p>
          ) : webcamPicker.devices.length === 0 && !webcamPicker.error ? (
            <p className="text-[10px] font-mono text-[#8a90a2]">No webcams found. Plug one in, then reopen this list.</p>
          ) : (
            webcamPicker.devices.map((device, i) => {
              const inUse = usedWebcamIds.includes(device.deviceId);
              const opening = webcamPicker.opening === device.deviceId;
              return (
                <button
                  key={device.deviceId || i}
                  disabled={inUse || !!webcamPicker.opening}
                  onClick={() => pickWebcam(device)}
                  className="text-left text-[11px] px-2 py-1 rounded bg-[#1d212d] border border-[#262b3a] text-[#e2e4ea] hover:border-sky-500/50 hover:bg-[#262b3a] disabled:opacity-50 disabled:hover:border-[#262b3a] flex items-center gap-1.5 transition-all"
                >
                  <Webcam className="w-3 h-3 flex-none text-sky-400" />
                  <span className="truncate min-w-0">{device.label || `Camera ${i + 1}`}</span>
                  <span className="ml-auto flex-none text-[9px] font-mono text-[#8a90a2]">
                    {opening ? 'OPENING…' : inUse ? 'IN USE' : ''}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}

      {/* Top Header Bar */}
      <div className="relative z-10 p-2 bg-gradient-to-b from-black/85 via-black/40 to-transparent flex items-center justify-between gap-1 text-white pointer-events-auto">
        {/* Slot Badge & Name */}
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono tracking-wider ${
              isLive
                ? 'bg-red-600 text-white shadow-sm'
                : isPreview
                ? 'bg-emerald-500 text-black font-extrabold'
                : isConnected
                ? 'bg-[#1d212d] text-white'
                : 'bg-[#161922] text-[#8a90a2]'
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
                className="w-24 px-1.5 py-0.5 text-xs bg-[#161922] border border-[#262b3a] rounded text-white focus:outline-none focus:border-red-500"
              />
              <button
                onClick={handleSaveRename}
                className="p-1 rounded bg-[#262b3a] hover:bg-emerald-600 text-emerald-400 hover:text-white"
              >
                <Check className="w-3 h-3" />
              </button>
              <button
                onClick={() => setIsEditingName(false)}
                className="p-1 rounded bg-[#262b3a] hover:bg-zinc-700 text-[#8a90a2]"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1 truncate">
              <span className="text-xs font-mono font-semibold text-white truncate drop-shadow">
                {slot.name}
              </span>
              {isConnected && (
                <button
                  onClick={e => {
                    e.stopPropagation();
                    setIsEditingName(true);
                  }}
                  title="Rename camera"
                  className="opacity-0 group-hover:opacity-100 p-0.5 hover:text-white text-[#8a90a2] transition-opacity"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Tally Badge, Vision Score & Actions */}
        <div className="flex items-center gap-1">
          {isConnected && slot.visionScore && (
            <div
              title={`AI Vision: ${slot.visionScore.combinedScore}% (Motion: ${slot.visionScore.motionScore}%, Clarity: ${slot.visionScore.clarityScore}%)`}
              className={`hidden sm:flex items-center gap-1 px-1.5 py-0.5 rounded text-[8px] font-mono font-bold tracking-tight ${
                slot.visionScore.combinedScore > 60
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  : slot.visionScore.combinedScore > 30
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-[#161922] text-[#8a90a2] border border-[#262b3a]'
              }`}
            >
              <Activity className="w-2.5 h-2.5" />
              <span>{slot.visionScore.combinedScore}%</span>
              {slot.visionScore.motionScore > 25 && (
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping" title="Active Motion" />
              )}
            </div>
          )}

          {isConnected && (
            <span
              className={`text-[9px] font-mono font-bold tracking-wider px-1.5 py-0.5 rounded ${
                isLive
                  ? 'bg-red-600 text-white shadow-sm shadow-red-500/50 animate-pulse'
                  : isPreview
                  ? 'bg-emerald-500 text-black font-extrabold'
                  : isScreenShare
                  ? 'bg-violet-500/20 text-violet-300 border border-violet-500/40'
                  : slot.localSource === 'webcam'
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  : isVirtual
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-[#161922] text-emerald-400 border border-emerald-500/30'
              }`}
            >
              {isLive
                ? '● LIVE'
                : isPreview
                ? 'PVW READY'
                : isScreenShare
                ? 'SCREEN'
                : slot.localSource === 'webcam'
                ? 'WEBCAM'
                : isVirtual
                ? 'SIMULATOR'
                : 'STANDBY'}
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
              title={
                slot.localSource === 'screen'
                  ? 'Stop screen share'
                  : slot.localSource === 'webcam'
                  ? 'Remove webcam'
                  : slot.isVirtual
                  ? 'Remove virtual camera'
                  : 'Disconnect camera unit'
              }
              className="opacity-0 group-hover:opacity-100 p-1 hover:bg-red-600/30 rounded text-[#8a90a2] hover:text-red-400 transition-all"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Bottom Footer: Audio Meter & Action Buttons */}
      <div className="relative z-10 p-2 bg-gradient-to-t from-black/90 via-black/50 to-transparent flex items-center justify-between gap-2 pointer-events-auto">
        {isConnected ? (
          <>
            {/* Audio Meter Bar */}
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <Volume2
                className={`w-3.5 h-3.5 ${
                  isLive ? 'text-red-400' : 'text-[#8a90a2]'
                }`}
              />
              <div className="h-1.5 flex-1 bg-[#262b3a] rounded-sm overflow-hidden flex">
                <div
                  className={`h-full transition-all duration-75 ${
                    audioLevel > 80
                      ? 'bg-red-500'
                      : audioLevel > 50
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                  }`}
                  style={{ width: `${audioLevel}%` }}
                />
              </div>
              <span className="text-[9px] font-mono text-[#8a90a2]">
                {slot.fps || 30}FPS
              </span>
            </div>

            {/* Quick Actions: Preview / Take Live */}
            <div className="flex items-center gap-1">
              {!isLive && onTakePreview && (
                <button
                  onClick={e => {
                    e.stopPropagation();
                    onTakePreview();
                  }}
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded transition-all ${
                    isPreview
                      ? 'bg-emerald-500 text-black shadow-sm'
                      : 'bg-[#1d212d] hover:bg-emerald-500/20 text-[#8a90a2] hover:text-emerald-400 border border-[#262b3a]'
                  }`}
                >
                  {isPreview ? 'ARMED' : 'PVW'}
                </button>
              )}

              <button
                onClick={e => {
                  e.stopPropagation();
                  onTakeLive();
                }}
                className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded transition-all shadow-sm ${
                  isLive
                    ? 'bg-red-600 text-white'
                    : 'bg-[#1d212d] hover:bg-red-600 text-[#e2e4ea] hover:text-white border border-[#262b3a] hover:border-red-500'
                }`}
              >
                {isLive ? 'LIVE' : 'TAKE LIVE'}
              </button>
            </div>
          </>
        ) : (
          <div className="hidden xl:block w-full text-center">
            <span className="text-[10px] font-mono text-[#8a90a2]">
              SLOT {slot.slot} READY
            </span>
          </div>
        )}
      </div>
    </div>
  );
}