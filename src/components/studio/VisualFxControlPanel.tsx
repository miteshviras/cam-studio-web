'use client';

import React from 'react';
import {
  MultiCamLayout,
  PipPosition,
  VideoFxSettings,
  VideoFilterPreset,
  AutoDirectorConfig,
  CameraSlotData,
} from '@/types/cam-studio';
import {
  Layout,
  SplitSquareVertical,
  Layers,
  LayoutGrid,
  Sparkles,
  Sliders,
  Type,
  Eye,
  Bot,
  Zap,
  Activity,
  Check,
  RotateCcw,
} from 'lucide-react';

interface VisualFxControlPanelProps {
  layout: MultiCamLayout;
  onLayoutChange: (layout: MultiCamLayout) => void;
  pipPosition: PipPosition;
  onPipPositionChange: (pos: PipPosition) => void;
  videoFx: VideoFxSettings;
  onVideoFxChange: (fx: VideoFxSettings) => void;
  autoDirector: AutoDirectorConfig;
  onAutoDirectorChange: (cfg: AutoDirectorConfig) => void;
  slots: CameraSlotData[];
  onTakeLive: (cameraId: string | null) => void;
}

const PRESETS: { id: VideoFilterPreset; name: string; color: string }[] = [
  { id: 'none', name: 'Raw / Clean', color: 'bg-zinc-700' },
  { id: 'cinematic', name: 'Cinematic', color: 'bg-amber-600' },
  { id: 'teal-orange', name: 'Teal & Orange', color: 'bg-teal-600' },
  { id: 'noir', name: 'Noir B&W', color: 'bg-zinc-900 border border-zinc-500' },
  { id: 'vivid', name: 'Vivid Studio', color: 'bg-emerald-600' },
  { id: 'warm', name: 'Warm Golden', color: 'bg-orange-500' },
  { id: 'vintage', name: 'Vintage VHS', color: 'bg-yellow-700' },
  { id: 'cyber', name: 'Cyber Neon', color: 'bg-purple-600' },
];

export function VisualFxControlPanel({
  layout,
  onLayoutChange,
  pipPosition,
  onPipPositionChange,
  videoFx,
  onVideoFxChange,
  autoDirector,
  onAutoDirectorChange,
  slots,
  onTakeLive,
}: VisualFxControlPanelProps) {
  const resetFilters = () => {
    onVideoFxChange({
      ...videoFx,
      preset: 'none',
      brightness: 100,
      contrast: 100,
      saturate: 100,
      blur: 0,
    });
  };

  return (
    <div className="flex flex-col gap-4 text-xs font-mono text-[#e2e4ea] bg-[#0f1117] border border-[#262b3a] p-4 rounded-xl shadow-xl">
      {/* 1. Multi-Cam Screen Composition */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-white font-bold uppercase tracking-wider">
            <Layout className="w-3.5 h-3.5 text-blue-400" />
            <span>Screen Composition (Multi-Cam)</span>
          </div>
          <span className="text-[10px] text-[#8a90a2]">Host Multiple Feeds</span>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {/* Solo (1-Up) */}
          <button
            onClick={() => onLayoutChange('SOLO')}
            className={`flex flex-col items-center justify-center p-2 rounded-lg border transition-all ${
              layout === 'SOLO'
                ? 'bg-blue-600/20 border-blue-500 text-white font-bold shadow-[0_0_10px_rgba(59,130,246,0.3)]'
                : 'bg-[#161922] border-[#262b3a] text-[#8a90a2] hover:text-white hover:border-[#3b4358]'
            }`}
          >
            <div className="w-8 h-5 border border-current rounded-sm mb-1 bg-current/10" />
            <span className="text-[10px]">Solo (1-Up)</span>
          </button>

          {/* Picture-in-Picture (PiP) */}
          <button
            onClick={() => onLayoutChange('PIP')}
            className={`flex flex-col items-center justify-center p-2 rounded-lg border transition-all ${
              layout === 'PIP'
                ? 'bg-blue-600/20 border-blue-500 text-white font-bold shadow-[0_0_10px_rgba(59,130,246,0.3)]'
                : 'bg-[#161922] border-[#262b3a] text-[#8a90a2] hover:text-white hover:border-[#3b4358]'
            }`}
          >
            <div className="w-8 h-5 border border-current rounded-sm mb-1 relative bg-current/10">
              <div className="w-2.5 h-1.5 bg-current absolute bottom-0.5 right-0.5 rounded-[1px]" />
            </div>
            <span className="text-[10px]">Picture (PiP)</span>
          </button>

          {/* Split Screen (2-Up) */}
          <button
            onClick={() => onLayoutChange('SPLIT')}
            className={`flex flex-col items-center justify-center p-2 rounded-lg border transition-all ${
              layout === 'SPLIT'
                ? 'bg-blue-600/20 border-blue-500 text-white font-bold shadow-[0_0_10px_rgba(59,130,246,0.3)]'
                : 'bg-[#161922] border-[#262b3a] text-[#8a90a2] hover:text-white hover:border-[#3b4358]'
            }`}
          >
            <div className="w-8 h-5 border border-current rounded-sm mb-1 flex gap-0.5 p-0.5 bg-current/10">
              <div className="w-1/2 h-full bg-current rounded-[1px]" />
              <div className="w-1/2 h-full bg-current/50 rounded-[1px]" />
            </div>
            <span className="text-[10px]">Split (2-Up)</span>
          </button>

          {/* Quad Grid (4-Up) */}
          <button
            onClick={() => onLayoutChange('QUAD')}
            className={`flex flex-col items-center justify-center p-2 rounded-lg border transition-all ${
              layout === 'QUAD'
                ? 'bg-blue-600/20 border-blue-500 text-white font-bold shadow-[0_0_10px_rgba(59,130,246,0.3)]'
                : 'bg-[#161922] border-[#262b3a] text-[#8a90a2] hover:text-white hover:border-[#3b4358]'
            }`}
          >
            <div className="w-8 h-5 border border-current rounded-sm mb-1 grid grid-cols-2 grid-rows-2 gap-0.5 p-0.5 bg-current/10">
              <div className="bg-current rounded-[1px]" />
              <div className="bg-current/60 rounded-[1px]" />
              <div className="bg-current/60 rounded-[1px]" />
              <div className="bg-current/40 rounded-[1px]" />
            </div>
            <span className="text-[10px]">Quad (4-Up)</span>
          </button>
        </div>

        {/* PiP Corner Selector (only visible in PiP mode) */}
        {layout === 'PIP' && (
          <div className="mt-2.5 p-2 rounded-lg bg-[#161922] border border-[#262b3a] flex items-center justify-between">
            <span className="text-[10px] text-[#8a90a2] font-semibold">PiP Corner Overlay:</span>
            <div className="flex items-center gap-1">
              {(['top-left', 'top-right', 'bottom-left', 'bottom-right'] as PipPosition[]).map(pos => (
                <button
                  key={pos}
                  onClick={() => onPipPositionChange(pos)}
                  className={`px-2 py-0.5 rounded text-[9px] uppercase transition-all ${
                    pipPosition === pos
                      ? 'bg-blue-600 text-white font-bold'
                      : 'bg-[#262b3a] text-[#8a90a2] hover:text-white'
                  }`}
                >
                  {pos.replace('-', ' ')}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="h-px bg-[#262b3a]" />

      {/* 2. AI Auto-Director (Auto Switch Based on Good Vision & Motion) */}
      <div className="bg-gradient-to-r from-emerald-950/40 via-[#161922] to-indigo-950/40 p-3 rounded-xl border border-emerald-500/30">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <Bot className="w-3.5 h-3.5" />
            </div>
            <div>
              <span className="font-bold text-white text-xs block">AI Vision Auto-Director</span>
              <span className="text-[10px] text-emerald-400">Auto-cut based on movement & sharp vision</span>
            </div>
          </div>

          {/* Toggle Switch */}
          <button
            onClick={() => onAutoDirectorChange({ ...autoDirector, enabled: !autoDirector.enabled })}
            className={`px-3 py-1 rounded-full font-bold text-[10px] flex items-center gap-1.5 transition-all shadow-sm ${
              autoDirector.enabled
                ? 'bg-emerald-500 text-black shadow-[0_0_12px_rgba(16,185,129,0.5)]'
                : 'bg-[#262b3a] text-[#8a90a2] hover:text-white'
            }`}
          >
            <Zap className={`w-3 h-3 ${autoDirector.enabled ? 'fill-black' : ''}`} />
            <span>{autoDirector.enabled ? 'ACTIVE ON' : 'DISABLED'}</span>
          </button>
        </div>

        {autoDirector.enabled && (
          <div className="mt-3 pt-3 border-t border-[#262b3a] space-y-2.5 animate-in fade-in">
            {/* Sensitivity Slider */}
            <div>
              <div className="flex items-center justify-between text-[10px] mb-1">
                <span className="text-[#8a90a2]">Motion Sensitivity:</span>
                <span className="text-emerald-400 font-bold">{autoDirector.sensitivity}%</span>
              </div>
              <input
                type="range"
                min="10"
                max="90"
                value={autoDirector.sensitivity}
                onChange={e => onAutoDirectorChange({ ...autoDirector, sensitivity: parseInt(e.target.value, 10) })}
                className="w-full accent-emerald-500 h-1 bg-[#262b3a] rounded cursor-pointer"
              />
            </div>

            {/* Minimum Shot Hold Duration */}
            <div>
              <div className="flex items-center justify-between text-[10px] mb-1">
                <span className="text-[#8a90a2]">Minimum Shot Hold:</span>
                <span className="text-white font-bold">{autoDirector.minShotDurationSeconds} seconds</span>
              </div>
              <input
                type="range"
                min="2"
                max="10"
                value={autoDirector.minShotDurationSeconds}
                onChange={e => onAutoDirectorChange({ ...autoDirector, minShotDurationSeconds: parseInt(e.target.value, 10) })}
                className="w-full accent-blue-500 h-1 bg-[#262b3a] rounded cursor-pointer"
              />
              <span className="text-[9px] text-[#8a90a2] block mt-0.5">Prevents rapid back-and-forth camera bouncing</span>
            </div>
          </div>
        )}
      </div>

      <div className="h-px bg-[#262b3a]" />

      {/* 3. Studio Color Grading Presets & Filters */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-white font-bold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Visual Filters & Grading</span>
          </div>
          <button
            onClick={resetFilters}
            className="flex items-center gap-1 text-[10px] text-[#8a90a2] hover:text-white transition-colors"
          >
            <RotateCcw className="w-2.5 h-2.5" />
            <span>Reset</span>
          </button>
        </div>

        {/* Filter Preset Pills */}
        <div className="grid grid-cols-4 gap-1.5 mb-3">
          {PRESETS.map(preset => (
            <button
              key={preset.id}
              onClick={() => onVideoFxChange({ ...videoFx, preset: preset.id })}
              className={`px-2 py-1.5 rounded-lg border text-[10px] flex items-center justify-between transition-all ${
                videoFx.preset === preset.id
                  ? 'bg-amber-500/20 border-amber-500 text-white font-bold shadow-sm'
                  : 'bg-[#161922] border-[#262b3a] text-[#8a90a2] hover:text-white hover:border-[#3b4358]'
              }`}
            >
              <div className="flex items-center gap-1.5 truncate">
                <span className={`w-2 h-2 rounded-full ${preset.color} shrink-0`} />
                <span className="truncate">{preset.name}</span>
              </div>
              {videoFx.preset === preset.id && <Check className="w-2.5 h-2.5 text-amber-400 shrink-0" />}
            </button>
          ))}
        </div>

        {/* Detailed Image Adjustment Sliders */}
        <div className="grid grid-cols-2 gap-3 p-2.5 rounded-xl bg-[#161922] border border-[#262b3a]">
          {/* Brightness */}
          <div>
            <div className="flex items-center justify-between text-[10px] mb-1">
              <span className="text-[#8a90a2]">Brightness</span>
              <span className="text-white font-bold">{videoFx.brightness}%</span>
            </div>
            <input
              type="range"
              min="50"
              max="150"
              value={videoFx.brightness}
              onChange={e => onVideoFxChange({ ...videoFx, brightness: parseInt(e.target.value, 10) })}
              className="w-full accent-amber-500 h-1 bg-[#262b3a] rounded cursor-pointer"
            />
          </div>

          {/* Contrast */}
          <div>
            <div className="flex items-center justify-between text-[10px] mb-1">
              <span className="text-[#8a90a2]">Contrast</span>
              <span className="text-white font-bold">{videoFx.contrast}%</span>
            </div>
            <input
              type="range"
              min="50"
              max="150"
              value={videoFx.contrast}
              onChange={e => onVideoFxChange({ ...videoFx, contrast: parseInt(e.target.value, 10) })}
              className="w-full accent-amber-500 h-1 bg-[#262b3a] rounded cursor-pointer"
            />
          </div>

          {/* Saturation */}
          <div>
            <div className="flex items-center justify-between text-[10px] mb-1">
              <span className="text-[#8a90a2]">Saturation</span>
              <span className="text-white font-bold">{videoFx.saturate}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="200"
              value={videoFx.saturate}
              onChange={e => onVideoFxChange({ ...videoFx, saturate: parseInt(e.target.value, 10) })}
              className="w-full accent-amber-500 h-1 bg-[#262b3a] rounded cursor-pointer"
            />
          </div>

          {/* Soft Glow / Blur */}
          <div>
            <div className="flex items-center justify-between text-[10px] mb-1">
              <span className="text-[#8a90a2]">Soft Glow</span>
              <span className="text-white font-bold">{videoFx.blur}px</span>
            </div>
            <input
              type="range"
              min="0"
              max="6"
              value={videoFx.blur}
              onChange={e => onVideoFxChange({ ...videoFx, blur: parseInt(e.target.value, 10) })}
              className="w-full accent-amber-500 h-1 bg-[#262b3a] rounded cursor-pointer"
            />
          </div>
        </div>
      </div>

      <div className="h-px bg-[#262b3a]" />

      {/* 4. Broadcast Lower-Thirds & Watermark Overlays */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-white font-bold uppercase tracking-wider">
            <Type className="w-3.5 h-3.5 text-purple-400" />
            <span>Studio Overlays & Graphics</span>
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-[10px] cursor-pointer text-[#8a90a2] hover:text-white">
              <input
                type="checkbox"
                checked={videoFx.showWatermark}
                onChange={e => onVideoFxChange({ ...videoFx, showWatermark: e.target.checked })}
                className="accent-red-500 rounded"
              />
              <span>Watermark Bug</span>
            </label>
          </div>
        </div>

        {/* Lower-Third Title Bar Toggle & Input */}
        <div className="p-2.5 rounded-xl bg-[#161922] border border-[#262b3a] space-y-2">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 cursor-pointer font-bold text-white text-xs">
              <input
                type="checkbox"
                checked={videoFx.showLowerThird}
                onChange={e => onVideoFxChange({ ...videoFx, showLowerThird: e.target.checked })}
                className="accent-purple-500 rounded"
              />
              <span>Display Lower-Third Speaker Banner</span>
            </label>
            <span className="text-[9px] text-purple-400 uppercase tracking-widest font-bold">On-Air Graphic</span>
          </div>

          {videoFx.showLowerThird && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 animate-in fade-in">
              <div>
                <span className="text-[10px] text-[#8a90a2] block mb-0.5">Speaker / Host Name:</span>
                <input
                  type="text"
                  value={videoFx.lowerThirdTitle}
                  onChange={e => onVideoFxChange({ ...videoFx, lowerThirdTitle: e.target.value })}
                  placeholder="e.g. Dr. Alex Morgan"
                  className="w-full px-2 py-1 bg-[#0b0d13] border border-[#262b3a] rounded text-white text-xs focus:outline-none focus:border-purple-500"
                />
              </div>
              <div>
                <span className="text-[10px] text-[#8a90a2] block mb-0.5">Title / Topic / Affiliation:</span>
                <input
                  type="text"
                  value={videoFx.lowerThirdSubtitle}
                  onChange={e => onVideoFxChange({ ...videoFx, lowerThirdSubtitle: e.target.value })}
                  placeholder="e.g. Lead Director • CamStudio"
                  className="w-full px-2 py-1 bg-[#0b0d13] border border-[#262b3a] rounded text-white text-xs focus:outline-none focus:border-purple-500"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
