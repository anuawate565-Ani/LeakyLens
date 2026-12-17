'use client';

import React from 'react';
import type { LocalizationResult, Network } from '@/lib/hydraulics/types';

interface LeakLocalizerPanelProps {
  network: Network;
  observed: Record<string, number> | null;
  localization: LocalizationResult | null;
  isLocalizing: boolean;
  method: 'hybrid' | 'physics';
  surrogateMetrics: { top1: number; top3: number } | null;
  onChangeMethod: (method: 'hybrid' | 'physics') => void;
  onReadLoggers: () => void;
  onLocateLeak: () => void;
  onSelectCandidate: (nodeId: string) => void;
}

export function LeakLocalizerPanel({
  network,
  observed,
  localization,
  isLocalizing,
  method,
  surrogateMetrics,
  onChangeMethod,
  onReadLoggers,
  onLocateLeak,
  onSelectCandidate,
}: LeakLocalizerPanelProps) {
  const topCandidate = localization?.candidates[0];

  return (
    <section
      aria-label="Inverse leak localizer"
      className="flex flex-col gap-2.5 rounded-md border border-[#1E2A36] bg-[#111820] p-3.5"
    >
      <div className="flex items-center justify-between border-b border-[#1E2A36] pb-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-[#E6EDF3]">Leak Localizer</h2>
          <span
            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider ${
              method === 'hybrid'
                ? 'border-[#3DD6F5]/50 bg-[#3DD6F5]/10 text-[#3DD6F5]'
                : 'border-[#7D8B99]/50 bg-[#0A0E13] text-[#7D8B99]'
            }`}
          >
            {method === 'hybrid' ? 'HYBRID' : 'PHYSICS'}
          </span>
        </div>
        <span className="font-mono text-[10px] tracking-wider text-[#7D8B99]">
          6 LOGGERS · σ = 0.1 m
        </span>
      </div>

      {/* Mode toggle */}
      <div
        role="group"
        aria-label="Localization method"
        className="grid grid-cols-2 gap-1 rounded border border-[#1E2A36] bg-[#0A0E13] p-1"
      >
        <button
          type="button"
          onClick={() => onChangeMethod('hybrid')}
          aria-pressed={method === 'hybrid'}
          className={`rounded px-2 py-1 text-[11px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3DD6F5] ${
            method === 'hybrid'
              ? 'bg-[#3DD6F5]/15 text-[#3DD6F5]'
              : 'text-[#7D8B99] hover:text-[#E6EDF3]'
          }`}
        >
          Hybrid (PyTorch + Physics)
        </button>
        <button
          type="button"
          onClick={() => onChangeMethod('physics')}
          aria-pressed={method === 'physics'}
          className={`rounded px-2 py-1 text-[11px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3DD6F5] ${
            method === 'physics'
              ? 'bg-[#1E2A36] text-[#E6EDF3]'
              : 'text-[#7D8B99] hover:text-[#E6EDF3]'
          }`}
        >
          Physics-Only
        </button>
      </div>

      {/* Primary CTA + Secondary action */}
      <div className="flex flex-col gap-1.5">
        <button
          type="button"
          onClick={onLocateLeak}
          disabled={isLocalizing}
          className="w-full rounded border border-[#3DD6F5] bg-[#3DD6F5]/20 px-3 py-2 text-xs font-semibold tracking-wide text-[#3DD6F5] transition-colors hover:bg-[#3DD6F5]/30 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3DD6F5]"
        >
          {isLocalizing ? 'Locating…' : 'Locate Leak'}
        </button>
        <button
          type="button"
          onClick={onReadLoggers}
          className="w-full rounded border border-[#1E2A36] bg-[#0A0E13] px-3 py-1 text-[11px] font-medium text-[#7D8B99] transition-colors hover:border-[#3DD6F5]/60 hover:text-[#E6EDF3] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3DD6F5]"
        >
          Read virtual loggers
        </button>
      </div>

      {/* Hero confidence readout + ranked candidate bars */}
      {localization && topCandidate && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between rounded border border-[#3DD6F5]/40 bg-[#0A0E13] px-3 py-2">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#7D8B99]">
                Top Candidate ·{' '}
                <span className="font-mono text-[#E6EDF3]">
                  {topCandidate.nodeId}
                </span>
              </div>
              <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#7D8B99]">
                Est. {topCandidate.rateM3h.toFixed(2)} m³/h ·{' '}
                <span className="text-[#3DD6F5]">
                  {localization.elapsedMs.toFixed(1)} ms ({localization.method})
                </span>
              </div>
            </div>
            <div className="font-mono text-2xl font-bold tabular-nums text-[#3DD6F5]">
              {Math.round(topCandidate.probability * 100)}%
            </div>
          </div>

          <div className="space-y-1">
            {localization.candidates.map((cand, idx) => {
              const pct = cand.probability * 100;
              return (
                <button
                  key={cand.nodeId}
                  type="button"
                  onClick={() => onSelectCandidate(cand.nodeId)}
                  className="block w-full rounded border border-[#1E2A36] bg-[#0A0E13] px-2.5 py-1.5 text-left transition-colors hover:border-[#3DD6F5]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3DD6F5]"
                >
                  <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                    <span className="font-semibold text-[#E6EDF3]">
                      #{idx + 1} {cand.nodeId}
                    </span>
                    <span className="text-[#7D8B99]">
                      {cand.rateM3h.toFixed(2)} m³/h ·{' '}
                      <span className="text-[#3DD6F5]">{pct.toFixed(1)}%</span>
                    </span>
                  </div>
                  <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#1E2A36]">
                    <div
                      className={`h-full rounded-full ${
                        idx === 0 ? 'bg-[#3DD6F5]' : 'bg-[#7D8B99]'
                      }`}
                      style={{ width: `${Math.max(2, pct)}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {observed && (
        <div className="rounded border border-[#1E2A36] bg-[#0A0E13] p-2">
          <div className="mb-1 text-[10px] uppercase tracking-wider text-[#7D8B99]">
            Virtual Logger Readings
          </div>
          <div className="grid grid-cols-3 gap-1 font-mono text-[10px] tabular-nums">
            {network.sensors.map((sensorId) => (
              <div
                key={sensorId}
                className="flex items-center justify-between rounded bg-[#111820] px-1.5 py-0.5"
              >
                <span className="text-[#7D8B99]">{sensorId}</span>
                <span className="text-[#E6EDF3]">
                  {(observed[sensorId] ?? 0).toFixed(2)}m
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {surrogateMetrics && (
        <div className="flex items-center justify-between border-t border-[#1E2A36]/70 pt-1.5 font-mono text-[10px] tabular-nums text-[#7D8B99]">
          <span>Surrogate held-out accuracy</span>
          <span className="text-[#E6EDF3]">
            Top-1 {(surrogateMetrics.top1 * 100).toFixed(1)}% · Top-3{' '}
            {(surrogateMetrics.top3 * 100).toFixed(1)}%
          </span>
        </div>
      )}
    </section>
  );
}
