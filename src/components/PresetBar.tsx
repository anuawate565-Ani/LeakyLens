'use client';

import React from 'react';
import type { Preset } from '@/lib/data/presets';

interface PresetBarProps {
  presets: Preset[];
  activePresetId: string;
  onSelectPreset: (preset: Preset) => void;
}

export function PresetBar({
  presets,
  activePresetId,
  onSelectPreset,
}: PresetBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Scenario presets">
      {presets.map((preset) => {
        const active = preset.id === activePresetId;
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => onSelectPreset(preset)}
            aria-pressed={active}
            className={`rounded border px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3DD6F5] ${
              active
                ? 'border-[#3DD6F5] bg-[#3DD6F5]/15 text-[#E6EDF3]'
                : 'border-[#1E2A36] bg-[#111820] text-[#7D8B99] hover:border-[#3DD6F5]/50 hover:text-[#E6EDF3]'
            }`}
          >
            {preset.label}
          </button>
        );
      })}
    </div>
  );
}
