'use client';

import React from 'react';
import type { SolveResult } from '@/lib/hydraulics/types';

interface MetricsStripProps {
  solveResult: SolveResult;
}

export function MetricsStrip({ solveResult }: MetricsStripProps) {
  const lowCount = solveResult.lowPressureNodes.length;
  const isoCount = solveResult.isolatedNodes.length;

  return (
    <section
      aria-label="Network telemetry summary"
      className="flex flex-wrap items-center justify-between gap-y-2 rounded-md border border-[#1E2A36] bg-[#111820] px-4 py-2 lg:min-h-[40px] lg:flex-nowrap lg:py-0"
    >
      <div className="flex items-baseline gap-2 pr-4 lg:border-r lg:border-[#1E2A36]">
        <span className="text-[10px] uppercase tracking-wider text-[#7D8B99]">
          Non-Revenue Water
        </span>
        <span className="font-mono text-xs font-semibold tabular-nums text-[#E6EDF3]">
          {solveResult.nonRevenueWaterM3d.toFixed(1)}{' '}
          <span className="font-normal text-[#7D8B99]">m³/day</span>
        </span>
      </div>

      <div className="flex items-baseline gap-2 px-0 pr-4 lg:border-r lg:border-[#1E2A36] lg:px-4">
        <span className="text-[10px] uppercase tracking-wider text-[#7D8B99]">
          Low-Pressure Nodes
        </span>
        <span
          className={`font-mono text-xs font-semibold tabular-nums ${
            lowCount > 0 ? 'text-[#FF4D5E]' : 'text-[#2EE59D]'
          }`}
        >
          {lowCount}
        </span>
      </div>

      <div className="flex items-baseline gap-2 px-0 pr-4 lg:border-r lg:border-[#1E2A36] lg:px-4">
        <span className="text-[10px] uppercase tracking-wider text-[#7D8B99]">
          Isolated Nodes
        </span>
        <span
          className={`font-mono text-xs font-semibold tabular-nums ${
            isoCount > 0 ? 'text-[#FFB020]' : 'text-[#E6EDF3]'
          }`}
        >
          {isoCount}
        </span>
      </div>

      <div className="flex items-baseline gap-2 lg:pl-4">
        <span className="text-[10px] uppercase tracking-wider text-[#7D8B99]">
          Mass-Balance Error
        </span>
        <span className="font-mono text-xs font-semibold tabular-nums text-[#E6EDF3]">
          {solveResult.massBalanceError.toExponential(2)}{' '}
          <span className="font-normal text-[#7D8B99]">m³/s</span>
        </span>
      </div>
    </section>
  );
}
