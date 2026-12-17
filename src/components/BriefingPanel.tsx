'use client';

import React, { useMemo } from 'react';
import type { BriefPayload, Network } from '@/lib/hydraulics/types';

export interface BriefResponse {
  source: 'groq' | 'template';
  text: string;
  reason?: string;
}

export interface BriefSnapshotState {
  data: BriefResponse;
  payloadKey: string;
  snapshot: BriefPayload;
}

interface BriefingPanelProps {
  network: Network;
  payloadKey: string;
  briefState: BriefSnapshotState | null;
  loading: boolean;
  error: string | null;
  onGenerate: () => void;
}

interface FieldEntry {
  path: string;
  value: number;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function roundTo(value: number, decimals: number): number {
  const r = Number(value.toFixed(decimals));
  return r === 0 ? 0 : r;
}

function buildFieldEntries(p: BriefPayload): FieldEntry[] {
  const entries: FieldEntry[] = [];
  p.lowPressureNodes.forEach((node, i) => {
    entries.push({
      path: `lowPressureNodes[${i}].pressure`,
      value: node.pressure,
    });
  });
  p.topLeakCandidates.forEach((cand, i) => {
    entries.push({
      path: `topLeakCandidates[${i}].rateM3h`,
      value: cand.rateM3h,
    });
    entries.push({
      path: `topLeakCandidates[${i}].probabilityPct`,
      value: cand.probabilityPct,
    });
  });
  if (p.recommendedPumpBoostM !== null) {
    entries.push({
      path: 'recommendedPumpBoostM',
      value: p.recommendedPumpBoostM,
    });
  }
  entries.push(
    { path: 'minPressure', value: p.minPressure },
    { path: 'pumpBoostM', value: p.pumpBoostM },
    { path: 'demandMultiplier', value: p.demandMultiplier },
    { path: 'nonRevenueWaterM3d', value: p.nonRevenueWaterM3d },
    { path: 'massBalanceErrorM3s', value: p.massBalanceErrorM3s }
  );
  return entries;
}

function findMatchingField(
  token: string,
  entries: FieldEntry[]
): FieldEntry | undefined {
  const dotIdx = token.indexOf('.');
  const decimals = dotIdx === -1 ? 0 : token.length - dotIdx - 1;
  const num = Number(token);
  if (!Number.isFinite(num)) return undefined;

  if (decimals <= 2) {
    const target = roundTo(num, decimals);
    return entries.find((e) => roundTo(e.value, decimals) === target);
  }
  return entries.find((e) => e.value === num);
}

function renderAnnotatedLine(
  line: string,
  payload: BriefPayload,
  entries: FieldEntry[],
  lineKey: number
): React.ReactNode {
  const listMatch = line.match(/^(\s*\d+[.)]\s)(.*)$/);
  const prefix = listMatch ? listMatch[1] : '';
  const body = listMatch ? listMatch[2] : line;

  const escapedName = payload.networkName.trim()
    ? `${escapeRegExp(payload.networkName)}|`
    : '';
  const tokenRegex = new RegExp(
    `(${escapedName}\\b[A-Za-z]+\\d+\\b|-?\\d+(?:\\.\\d+)?)`,
    'gi'
  );

  const nodes: React.ReactNode[] = [];
  if (prefix) {
    nodes.push(<span key="prefix">{prefix}</span>);
  }

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = tokenRegex.exec(body)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(body.slice(lastIndex, match.index));
    }
    const token = match[0];
    const isNumericToken = /^-?\d+(?:\.\d+)?$/.test(token);
    const field = isNumericToken
      ? findMatchingField(token, entries)
      : undefined;

    if (field) {
      nodes.push(
        <span
          key={`tok-${lineKey}-${partIdx++}`}
          className="src cursor-help border-b border-dotted border-[#3DD6F5] font-mono tabular-nums text-[#E6EDF3]"
          title={`${field.path} = ${field.value}`}
        >
          {token}
        </span>
      );
    } else {
      nodes.push(<span key={`txt-${lineKey}-${partIdx++}`}>{token}</span>);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < body.length) {
    nodes.push(body.slice(lastIndex));
  }

  return nodes;
}

export function BriefingPanel({
  network,
  payloadKey,
  briefState,
  loading,
  error,
  onGenerate,
}: BriefingPanelProps) {
  const isStale =
    briefState !== null && briefState.payloadKey !== payloadKey;

  const annotatedEntries = useMemo(
    () => (briefState ? buildFieldEntries(briefState.snapshot) : []),
    [briefState]
  );

  return (
    <section
      aria-label="Operations briefing"
      className="rounded-md border border-[#1E2A36] bg-[#111820] p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2A36] pb-2.5">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-[#E6EDF3]">
            Operations Briefing
          </h2>
          {briefState && (
            <span
              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                briefState.data.source === 'groq'
                  ? 'border-[#2EE59D]/50 bg-[#2EE59D]/10 text-[#2EE59D]'
                  : 'border-[#FFB020]/50 bg-[#FFB020]/10 text-[#FFB020]'
              }`}
            >
              {briefState.data.source === 'groq' ? 'GROQ' : 'TEMPLATE'}
            </span>
          )}
          {isStale && (
            <span className="text-[11px] text-[#7D8B99]">
              State changed · click to refresh
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onGenerate}
          disabled={loading}
          className="rounded border border-[#3DD6F5] bg-[#3DD6F5]/15 px-3 py-1 text-xs font-semibold text-[#3DD6F5] transition-colors hover:bg-[#3DD6F5]/25 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3DD6F5]"
        >
          {loading ? 'Generating…' : 'Generate briefing'}
        </button>
      </div>

      {error && (
        <p className="mt-2.5 text-xs text-[#FF4D5E]" role="alert">
          {error}
        </p>
      )}

      {briefState ? (
        <div className="mt-2.5 space-y-1.5">
          <div className="space-y-1 text-xs leading-relaxed text-[#E6EDF3]">
            {briefState.data.text.split('\n').map((line, idx) => (
              <p key={idx}>
                {renderAnnotatedLine(
                  line,
                  briefState.snapshot,
                  annotatedEntries,
                  idx
                )}
              </p>
            ))}
          </div>
          {briefState.data.reason && (
            <p className="font-mono text-[10px] text-[#7D8B99]">
              Fallback reason: {briefState.data.reason}
            </p>
          )}
        </div>
      ) : (
        <p className="mt-2.5 text-xs leading-relaxed text-[#7D8B99]">
          Click{' '}
          <span className="font-medium text-[#E6EDF3]">Generate briefing</span>{' '}
          to create a grounded operations summary for{' '}
          <span className="font-mono text-[#E6EDF3]">{network.name}</span>.
          Numbers in the briefing link back to exact payload telemetry.
        </p>
      )}
    </section>
  );
}
