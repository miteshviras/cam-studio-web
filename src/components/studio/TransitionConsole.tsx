'use client';

import React, { useState } from 'react';
import { CameraSlotData, TransitionType } from '@/types/cam-studio';
import { SlidersHorizontal, AudioLines, ArrowLeftRight, Volume2, VolumeX } from 'lucide-react';

interface TransitionConsoleProps {
  transitionType: TransitionType;
  onTransitionTypeChange: (type: TransitionType) => void;
  tbarPosition: number;
  onTbarChange: (val: number) => void;
  isTransitioning: boolean;
  onCut: () => void;
  onAutoTake: () => void;
  slots: CameraSlotData[];
  previewSlot?: CameraSlotData | null;
  liveSlot?: CameraSlotData | null;
}

export function TransitionConsole({
  transitionType,
  onTransitionTypeChange,
  tbarPosition,
  onTbarChange,
  isTransitioning,
  onCut,
  onAutoTake,
  slots,
  previewSlot,
  liveSlot,
}: TransitionConsoleProps) {
  // Channel mute & solo states for first 4 channels
  const [soloChannel, setSoloChannel] = useState<number | null>(null);
  const [mutedChannels, setMutedChannels] = useState<Record<number, boolean>>({});
  const [channelGains, setChannelGains] = useState<Record<number, number>>({
    1: 0,
    2: -4,
    3: -12,
    4: -20,
  });

  const toggleMute = (channelNum: number) => {
    setMutedChannels(prev => ({
      ...prev,
      [channelNum]: !prev[channelNum],
    }));
  };

  const toggleSolo = (channelNum: number) => {
    setSoloChannel(prev => (prev === channelNum ? null : channelNum));
  };

  // We show up to 4 active channels from the 8 slots
  const firstFourSlots = slots.slice(0, 4);

  return (
    <div className="flex flex-col gap-3 h-full">
      {/* Tactile Transition Control Box */}
      <div className="bg-[#13161f] border border-[#1d212d] p-4 rounded-xl shadow-xl flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-white">
              Transition Control
            </span>
          </div>
          <span className="text-[10px] font-mono bg-[#1d212d] px-2 py-0.5 rounded text-[#8a90a2] border border-[#262b3a]">
            ENGINE: HARDWARE CUT
          </span>
        </div>

        {/* CUT & AUTO Primary Execution Hardware Buttons */}
        <div className="grid grid-cols-2 gap-3">
          {/* CUT Button */}
          <button
            onClick={onCut}
            id="btn-cut-action"
            title="Instant Hard Cut between Preview and Live"
            className="py-4 px-3 bg-[#1d212d] hover:bg-[#262b3a] active:bg-red-600 active:text-white rounded-lg font-mono font-bold text-base tracking-widest text-white uppercase shadow-lg border border-[#262b3a] hover:border-red-500/50 transition-all flex flex-col items-center justify-center gap-1 group active:scale-95"
          >
            <span className="group-hover:text-red-400 transition-colors text-lg font-black">
              CUT
            </span>
            <span className="text-[9px] text-[#8a90a2] font-normal tracking-tight">
              INSTANT DIRECT
            </span>
          </button>

          {/* AUTO TAKE Button */}
          <button
            onClick={onAutoTake}
            disabled={isTransitioning}
            id="btn-auto-action"
            title="Automated Mix / Dissolve Transition"
            className={`py-4 px-3 rounded-lg font-mono font-bold text-base tracking-widest uppercase transition-all flex flex-col items-center justify-center gap-1 border ${
              isTransitioning
                ? 'bg-amber-500 text-black shadow-[0_0_16px_rgba(245,158,11,0.6)] animate-pulse border-white'
                : 'bg-[#451a03] hover:brightness-110 active:scale-95 text-amber-400 border-amber-600/40 shadow-[0_0_12px_rgba(245,158,11,0.25)]'
            }`}
          >
            <span className="text-lg font-black">AUTO</span>
            <span className="text-[9px] font-medium tracking-tight">
              {transitionType} DISSOLVE
            </span>
          </button>
        </div>

        {/* Transition Style Selectors */}
        <div className="grid grid-cols-4 gap-1 bg-[#161922] p-1 rounded-lg border border-[#262b3a]">
          {(['MIX', 'DIP', 'WIPE', 'STINGER'] as TransitionType[]).map(type => (
            <button
              key={type}
              onClick={() => onTransitionTypeChange(type)}
              className={`text-xs font-mono font-semibold py-1 rounded transition-all ${
                transitionType === type
                  ? 'bg-[#262b3a] text-emerald-400 shadow-sm border border-emerald-500/40'
                  : 'text-[#8a90a2] hover:text-white hover:bg-[#1d212d]'
              }`}
            >
              {type}
            </button>
          ))}
        </div>

        {/* T-Bar Virtual Hardware Slider */}
        <div className="flex flex-col gap-2 pt-1">
          <div className="flex justify-between items-center text-xs font-mono">
            <span className="text-[#8a90a2] text-[11px]">
              RATE: <strong className="text-white">15 FRAMES (0.50s)</strong>
            </span>
            <span className="text-amber-400 font-bold font-mono">
              {tbarPosition}%
            </span>
          </div>

          <div className="relative flex items-center">
            <input
              type="range"
              min="0"
              max="100"
              value={tbarPosition}
              onChange={e => onTbarChange(parseInt(e.target.value, 10))}
              className="w-full h-3 bg-[#262b3a] rounded-lg appearance-none cursor-pointer accent-amber-400 transition-all"
            />
          </div>

          <div className="flex justify-between text-[9px] font-mono text-[#8a90a2] uppercase tracking-widest">
            <span className={previewSlot ? 'text-emerald-400 font-bold' : ''}>
              PVW [STBY]
            </span>
            <span>TRANSITIONING</span>
            <span className={liveSlot ? 'text-red-400 font-bold' : ''}>
              PGM [LIVE]
            </span>
          </div>
        </div>
      </div>

      {/* 4-Channel Live Audio DSP Fader Console */}
      <div className="bg-[#13161f] border border-[#1d212d] p-4 rounded-xl shadow-xl flex flex-col flex-1">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-white">
              Audio DSP Strips
            </span>
          </div>
          <span className="text-[10px] font-mono bg-emerald-950/60 text-emerald-400 border border-emerald-800/40 px-2 py-0.5 rounded font-bold">
            48kHz / 24-BIT
          </span>
        </div>

        {/* 4 Channel Fader Strips Grid */}
        <div className="grid grid-cols-4 gap-2 flex-1">
          {firstFourSlots.map(slot => {
            const chNum = slot.slot;
            const isMuted = !!mutedChannels[chNum];
            const isSolo = soloChannel === chNum;
            const gain = channelGains[chNum] ?? 0;
            const level = slot.audioLevel || (slot.isConnected ? 25 : 0);

            return (
              <div
                key={chNum}
                className="bg-[#161922] border border-[#262b3a] p-2 rounded-lg flex flex-col items-center justify-between gap-2 shadow-inner"
              >
                {/* Header */}
                <div className="text-[10px] font-mono font-bold text-white truncate w-full text-center">
                  CH {chNum}
                </div>
                <div className="text-[9px] font-mono text-[#8a90a2] truncate w-full text-center uppercase">
                  {slot.isConnected ? slot.name.replace(/CAM \d+ -? ?/i, '') || `FEED ${chNum}` : 'OFFLINE'}
                </div>

                {/* Dual LED VU Meter */}
                <div className="h-28 w-4 bg-[#262b3a] rounded-sm p-0.5 flex gap-0.5">
                  <div className="w-1.5 h-full flex flex-col-reverse gap-0.5">
                    {[15, 30, 45, 60, 75, 85, 95, 100].map((th, idx) => (
                      <div
                        key={idx}
                        className={`w-full h-2 rounded-[1px] ${
                          !isMuted && level >= th
                            ? th > 85
                              ? 'bg-red-500'
                              : th > 60
                              ? 'bg-amber-400'
                              : 'bg-emerald-400'
                            : 'bg-[#13161f]'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="w-1.5 h-full flex flex-col-reverse gap-0.5">
                    {[15, 30, 45, 60, 75, 85, 95, 100].map((th, idx) => (
                      <div
                        key={idx}
                        className={`w-full h-2 rounded-[1px] ${
                          !isMuted && Math.max(0, level - 3) >= th
                            ? th > 85
                              ? 'bg-red-500'
                              : th > 60
                              ? 'bg-amber-400'
                              : 'bg-emerald-400'
                            : 'bg-[#13161f]'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Gain Display */}
                <div className="text-[9px] font-mono text-[#e2e4ea] font-semibold">
                  {gain >= 0 ? `+${gain}` : gain}dB
                </div>

                {/* Gain Slider */}
                <input
                  type="range"
                  min="-42"
                  max="6"
                  value={gain}
                  onChange={e =>
                    setChannelGains(prev => ({
                      ...prev,
                      [chNum]: parseInt(e.target.value, 10),
                    }))
                  }
                  className="w-full accent-emerald-400 bg-[#262b3a] h-1 rounded cursor-pointer"
                  title={`CH ${chNum} Gain: ${gain}dB`}
                />

                {/* Solo / Mute Hardware Buttons */}
                <div className="flex gap-1 w-full pt-1">
                  <button
                    onClick={() => toggleSolo(chNum)}
                    title={`Solo CH ${chNum}`}
                    className={`flex-1 rounded text-[9px] font-mono font-bold py-1 transition-all ${
                      isSolo
                        ? 'bg-amber-500 text-black font-extrabold shadow-[0_0_8px_rgba(245,158,11,0.5)]'
                        : 'bg-[#1d212d] hover:bg-amber-500/20 text-[#8a90a2] hover:text-amber-400'
                    }`}
                  >
                    S
                  </button>
                  <button
                    onClick={() => toggleMute(chNum)}
                    title={`Mute CH ${chNum}`}
                    className={`flex-1 rounded text-[9px] font-mono font-bold py-1 transition-all ${
                      isMuted
                        ? 'bg-red-600 text-white font-extrabold shadow-[0_0_8px_rgba(239,68,68,0.5)]'
                        : 'bg-[#1d212d] hover:bg-red-600/20 text-[#8a90a2] hover:text-red-400'
                    }`}
                  >
                    M
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}