import React from 'react';

function lerp(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

function lerpHex(
  c1: [number, number, number],
  c2: [number, number, number],
  t: number
): string {
  const clamped = Math.max(0, Math.min(1, t));
  const r = lerp(c1[0], c2[0], clamped);
  const g = lerp(c1[1], c2[1], clamped);
  const b = lerp(c1[2], c2[2], clamped);
  return `rgb(${r}, ${g}, ${b})`;
}

const RED: [number, number, number] = [255, 77, 94];     // #FF4D5E
const AMBER: [number, number, number] = [255, 176, 32];  // #FFB020
const GREEN: [number, number, number] = [46, 229, 157];  // #2EE59D

/**
 * Linearly interpolates between Red (< minPressure), Amber (minPressure),
 * and Green (>= 1.5 * minPressure).
 */
export function pressureColor(pressure: number, minPressure: number): string {
  const safeMin = Math.max(minPressure, 1);
  const high = 1.5 * safeMin;

  if (pressure <= 0) {
    return 'rgb(255, 77, 94)';
  }
  if (pressure < safeMin) {
    return lerpHex(RED, AMBER, pressure / safeMin);
  }
  if (pressure < high) {
    return lerpHex(AMBER, GREEN, (pressure - safeMin) / (high - safeMin));
  }
  return 'rgb(46, 229, 157)';
}

interface PressureLegendProps {
  minPressure: number;
}

export function PressureLegend({ minPressure }: PressureLegendProps) {
  const highThreshold = (1.5 * minPressure).toFixed(0);

  return (
    <div
      className="pointer-events-auto rounded border border-[#1E2A36]/80 bg-[#0A0E13]/65 px-2.5 py-1.5 text-[11px] text-[#E6EDF3] backdrop-blur-sm"
      aria-label="Pressure and symbol legend"
    >
      <div className="mb-1 flex items-center justify-between gap-3 text-[10px] font-medium text-[#7D8B99]">
        <span>PRESSURE HEAD (m)</span>
        <span className="font-mono tabular-nums text-[#E6EDF3]">
          min {minPressure} m
        </span>
      </div>
      <div
        className="h-1.5 w-44 rounded-sm"
        style={{
          background:
            'linear-gradient(90deg, #FF4D5E 0%, #FFB020 55%, #2EE59D 100%)',
        }}
      />
      <div className="mt-0.5 flex justify-between font-mono text-[9px] tabular-nums text-[#7D8B99]">
        <span>&lt; {minPressure} m</span>
        <span>{minPressure} m</span>
        <span>&ge; {highThreshold} m</span>
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-x-2.5 gap-y-0.5 border-t border-[#1E2A36]/70 pt-1 text-[9px] text-[#7D8B99]">
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 bg-[#3DD6F5]" />
          <span>Reservoir</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-flex h-2.5 w-2.5 items-center justify-center rounded-full border border-[#3DD6F5]/70">
            <span className="h-1 w-1 rounded-full bg-[#3DD6F5]" />
          </span>
          <span>Logger</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-flex h-2.5 w-2.5 items-center justify-center rounded-full bg-[#FF4D5E] text-[7px] font-bold text-[#0A0E13]">
            !
          </span>
          <span>Low Pressure</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full border border-[#7D8B99] bg-[#0A0E13]" />
          <span>Isolated</span>
        </div>
      </div>
    </div>
  );
}
