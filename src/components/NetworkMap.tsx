'use client';

import React from 'react';
import type {
  LocalizationResult,
  Network,
  ScenarioState,
  SolveResult,
} from '@/lib/hydraulics/types';
import { PressureLegend, pressureColor } from './PressureLegend';

interface NetworkMapProps {
  network: Network;
  state: ScenarioState;
  solveResult: SolveResult;
  selectedNodeId: string | null;
  localization: LocalizationResult | null;
  isLocalizing: boolean;
  briefLoading?: boolean;
  onSelectNode: (nodeId: string) => void;
  onTogglePipe: (pipeId: string) => void;
  onGenerateBriefing?: () => void;
  onDismissLocalization?: () => void;
}

export function NetworkMap({
  network,
  state,
  solveResult,
  selectedNodeId,
  localization,
  isLocalizing,
  briefLoading = false,
  onSelectNode,
  onTogglePipe,
  onGenerateBriefing,
  onDismissLocalization,
}: NetworkMapProps) {
  const nodeMap = new Map(network.nodes.map((n) => [n.id, n]));
  const sensorSet = new Set(network.sensors);
  const topCandidate = localization?.candidates[0] ?? null;
  const topLocalizedId = topCandidate?.nodeId ?? null;
  const hasActiveLocalization = topCandidate !== null;
  const candidateSet = new Set(
    localization?.candidates.map((c) => c.nodeId) ?? []
  );

  return (
    <div className="relative overflow-hidden rounded-md border border-[#1E2A36] bg-[#0A0E13]">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E2A36] bg-[#111820] px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-[#E6EDF3]">{network.name}</span>
          <span className="text-[#7D8B99]">·</span>
          <span className="text-[#7D8B99]">{network.description}</span>
        </div>
        <span className="shrink-0 font-mono text-[11px] text-[#7D8B99]">
          Click pipe to toggle valve · Click node to inspect
        </span>
      </div>

      {/* Incident Banner when localization result exists */}
      {topCandidate && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-[#3DD6F5]/40 bg-[#3DD6F5]/10 px-4 py-1.5 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-[#E6EDF3]">
            <span className="inline-block h-2 w-2 rounded-full bg-[#3DD6F5]" />
            <span className="font-semibold text-[#3DD6F5]">
              LEAK CANDIDATE · {topCandidate.nodeId} ·{' '}
              {Math.round(topCandidate.probability * 100)}% CONFIDENCE ·{' '}
              {topCandidate.rateM3h.toFixed(2)} m³/h
            </span>
          </div>
          <div className="flex items-center gap-2">
            {onGenerateBriefing && (
              <button
                type="button"
                onClick={onGenerateBriefing}
                disabled={briefLoading}
                className="rounded border border-[#3DD6F5] bg-[#0A0E13]/80 px-2.5 py-0.5 text-[11px] font-semibold text-[#3DD6F5] transition-colors hover:bg-[#3DD6F5]/20 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3DD6F5]"
              >
                {briefLoading ? 'Generating…' : 'Generate Briefing'}
              </button>
            )}
            {onDismissLocalization && (
              <button
                type="button"
                onClick={onDismissLocalization}
                aria-label="Dismiss leak localization highlight"
                title="Dismiss"
                className="rounded border border-[#1E2A36] bg-[#0A0E13]/80 px-2 py-0.5 font-mono text-xs text-[#7D8B99] transition-colors hover:border-[#3DD6F5]/50 hover:text-[#E6EDF3] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3DD6F5]"
              >
                ×
              </button>
            )}
          </div>
        </div>
      )}

      <div className="relative">
        <svg
          viewBox="0 0 1000 700"
          className="block h-auto w-full select-none"
          role="img"
          aria-label={`${network.name} synthetic water distribution network`}
        >
          <defs>
            <pattern
              id="grid-pattern"
              width="50"
              height="50"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 50 0 L 0 0 0 50"
                fill="none"
                stroke="#1E2A36"
                strokeOpacity="0.35"
                strokeWidth="1"
              />
            </pattern>
          </defs>

          <rect width="1000" height="700" fill="url(#grid-pattern)" />

          {/* Pipes layer */}
          <g>
            {network.pipes.map((pipe) => {
              const fromNode = nodeMap.get(pipe.from);
              const toNode = nodeMap.get(pipe.to);
              if (!fromNode || !toNode) return null;

              const pipeRes = solveResult.pipes[pipe.id];
              const fromRes = solveResult.nodes[pipe.from];
              const toRes = solveResult.nodes[pipe.to];
              const isOpen = state.valveOverrides[pipe.id] ?? pipe.open;
              const flow = pipeRes?.flow ?? 0;
              const absFlow = Math.abs(flow);

              const isDead =
                !isOpen || fromRes?.isolated || toRes?.isolated;

              const meanPressure =
                fromRes && toRes
                  ? (fromRes.pressure + toRes.pressure) / 2
                  : network.minPressure;

              const strokeColor = isDead
                ? '#4B5563'
                : pressureColor(meanPressure, network.minPressure);

              const midX = (fromNode.x + toNode.x) / 2;
              const midY = (fromNode.y + toNode.y) / 2;

              // Offset P29 label so it never overlaps P16
              const labelX = pipe.id === 'P29' ? midX + 20 : midX;
              const labelY = pipe.id === 'P29' ? midY + 14 : midY - 8;

              const durationSec = Math.max(
                0.4,
                Math.min(3.5, 0.015 / Math.max(absFlow, 1e-4))
              );
              const animName = flow >= 0 ? 'flow-forward' : 'flow-reverse';

              return (
                <g
                  key={pipe.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Pipe ${pipe.id} from ${pipe.from} to ${pipe.to}, ${
                    isOpen ? 'open' : 'closed'
                  }, flow ${(absFlow * 1000).toFixed(2)} litres per second. Press Enter to toggle valve.`}
                  onClick={() => onTogglePipe(pipe.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onTogglePipe(pipe.id);
                    }
                  }}
                  className="cursor-pointer focus:outline-none"
                >
                  <title>
                    {`${pipe.id} (${pipe.from}→${pipe.to}) | ${
                      isOpen ? 'OPEN' : 'CLOSED'
                    } | Flow: ${(flow * 1000).toFixed(2)} L/s | v: ${(
                      pipeRes?.velocity ?? 0
                    ).toFixed(2)} m/s | dH: ${(pipeRes?.headloss ?? 0).toFixed(
                      2
                    )} m`}
                  </title>

                  <line
                    x1={fromNode.x}
                    y1={fromNode.y}
                    x2={toNode.x}
                    y2={toNode.y}
                    stroke="transparent"
                    strokeWidth={18}
                  />

                  <line
                    x1={fromNode.x}
                    y1={fromNode.y}
                    x2={toNode.x}
                    y2={toNode.y}
                    stroke={strokeColor}
                    strokeWidth={isOpen ? Math.max(3, pipe.diameter * 28) : 2.5}
                    strokeDasharray={isOpen ? undefined : '6 6'}
                    strokeLinecap="round"
                    strokeOpacity={isDead ? 0.65 : 0.9}
                  />

                  {!isDead && absFlow > 1e-6 && (
                    <line
                      x1={fromNode.x}
                      y1={fromNode.y}
                      x2={toNode.x}
                      y2={toNode.y}
                      stroke="#3DD6F5"
                      strokeWidth={2}
                      strokeDasharray="4 20"
                      strokeOpacity={0.85}
                      className="animate-flow pointer-events-none"
                      style={{
                        animationName: animName,
                        animationDuration: `${durationSec.toFixed(2)}s`,
                        animationTimingFunction: 'linear',
                        animationIterationCount: 'infinite',
                      }}
                    />
                  )}

                  {!isOpen && (
                    <g transform={`translate(${midX}, ${midY})`}>
                      <rect
                        x={-6}
                        y={-6}
                        width={12}
                        height={12}
                        rx={2}
                        fill="#0A0E13"
                        stroke="#FF4D5E"
                        strokeWidth={2}
                      />
                    </g>
                  )}

                  <text
                    x={labelX}
                    y={labelY}
                    textAnchor="middle"
                    className="pointer-events-none fill-[#7D8B99] font-mono text-[9px]"
                  >
                    {pipe.id}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Nodes layer */}
          <g>
            {network.nodes.map((node) => {
              const nodeRes = solveResult.nodes[node.id];
              const isReservoir = node.type === 'reservoir';
              const isIsolated = nodeRes?.isolated ?? false;
              const pressure = nodeRes?.pressure ?? 0;
              const isLow =
                !isReservoir && !isIsolated && pressure < network.minPressure;
              const isSensor = sensorSet.has(node.id);
              const isSelected = selectedNodeId === node.id;
              const isTopLocalized = topLocalizedId === node.id;
              const isCandidate = candidateSet.has(node.id);

              const nodeOpacity = !hasActiveLocalization
                ? 1
                : isTopLocalized
                ? 1
                : isCandidate
                ? 0.8
                : 0.45;

              const fillColor = isReservoir
                ? '#3DD6F5'
                : isIsolated
                ? '#0A0E13'
                : pressureColor(pressure, network.minPressure);

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  opacity={nodeOpacity}
                  role="button"
                  tabIndex={0}
                  aria-label={`${isReservoir ? 'Reservoir' : 'Junction'} ${
                    node.id
                  }, ${
                    isIsolated
                      ? 'Supply Cut Off'
                      : `pressure ${pressure.toFixed(1)} metres`
                  }`}
                  onClick={() => onSelectNode(node.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectNode(node.id);
                    }
                  }}
                  className="cursor-pointer focus:outline-none"
                >
                  <title>
                    {isReservoir
                      ? `${node.id} (Reservoir) | Head: ${(
                          nodeRes?.head ?? 0
                        ).toFixed(2)} m`
                      : isIsolated
                      ? `${node.id} | Supply Cut Off`
                      : `${node.id} | Pressure: ${pressure.toFixed(
                          2
                        )} m | Elev: ${node.elevation} m | Demand: ${(
                          (nodeRes?.demand ?? 0) * 1000
                        ).toFixed(2)} L/s`}
                  </title>

                  {isSensor && (
                    <circle
                      r={12}
                      fill="none"
                      stroke="#3DD6F5"
                      strokeWidth={1.5}
                      className="animate-sensor-pulse pointer-events-none"
                      style={{
                        animationDuration: isLocalizing ? '0.6s' : '2.8s',
                      }}
                    />
                  )}

                  {/* Concentric target crosshair / radar lock ring for #1 localized candidate */}
                  {isTopLocalized && (
                    <g className="pointer-events-none">
                      <circle
                        r={23}
                        fill="none"
                        stroke="#FFB020"
                        strokeWidth={1.5}
                        strokeDasharray="4 3"
                      />
                      <circle
                        r={15}
                        fill="none"
                        stroke="#3DD6F5"
                        strokeWidth={1.5}
                      />
                      <line x1={0} y1={-27} x2={0} y2={-17} stroke="#3DD6F5" strokeWidth={1.5} />
                      <line x1={0} y1={17} x2={0} y2={27} stroke="#3DD6F5" strokeWidth={1.5} />
                      <line x1={-27} y1={0} x2={-17} y2={0} stroke="#3DD6F5" strokeWidth={1.5} />
                      <line x1={17} y1={0} x2={27} y2={0} stroke="#3DD6F5" strokeWidth={1.5} />
                    </g>
                  )}

                  {isSelected && (
                    <circle
                      r={14}
                      fill="none"
                      stroke="#3DD6F5"
                      strokeWidth={2}
                      className="pointer-events-none"
                    />
                  )}

                  {isReservoir ? (
                    <rect
                      x={-11}
                      y={-11}
                      width={22}
                      height={22}
                      rx={3}
                      fill={fillColor}
                      stroke="#0A0E13"
                      strokeWidth={2}
                    />
                  ) : (
                    <circle
                      r={9}
                      fill={fillColor}
                      stroke={isIsolated ? '#7D8B99' : '#0A0E13'}
                      strokeWidth={2}
                    />
                  )}

                  {isLow && (
                    <text
                      y={3.5}
                      textAnchor="middle"
                      className="pointer-events-none fill-[#0A0E13] font-mono text-[11px] font-extrabold"
                    >
                      !
                    </text>
                  )}

                  <text
                    y={-15}
                    textAnchor="middle"
                    className="pointer-events-none fill-[#E6EDF3] font-mono text-[11px] font-semibold"
                  >
                    {node.id}
                  </text>
                  <text
                    y={23}
                    textAnchor="middle"
                    className={`pointer-events-none font-mono text-[10px] tabular-nums ${
                      isIsolated
                        ? 'fill-[#7D8B99]'
                        : isLow
                        ? 'fill-[#FF4D5E]'
                        : 'fill-[#7D8B99]'
                    }`}
                  >
                    {isReservoir
                      ? `H ${(nodeRes?.head ?? 0).toFixed(0)}m`
                      : isIsolated
                      ? 'CUT OFF'
                      : `${pressure.toFixed(1)}m`}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        <div className="pointer-events-none absolute bottom-3 left-3">
          <PressureLegend minPressure={network.minPressure} />
        </div>
      </div>
    </div>
  );
}
