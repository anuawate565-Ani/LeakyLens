'use client';

import React, { useState } from 'react';
import type { Network, ScenarioState, SolveResult } from '@/lib/hydraulics/types';

interface ControlPanelProps {
  network: Network;
  state: ScenarioState;
  solveResult: SolveResult;
  selectedNodeId: string | null;
  mode?: 'controls' | 'valves' | 'all';
  onChangeState: (updater: (prev: ScenarioState) => ScenarioState) => void;
  onTogglePipe: (pipeId: string) => void;
  onResetPreset: () => void;
}

export function ControlPanel({
  network,
  state,
  solveResult,
  selectedNodeId,
  mode = 'all',
  onChangeState,
  onTogglePipe,
  onResetPreset,
}: ControlPanelProps) {
  const [valvesExpanded, setValvesExpanded] = useState(false);

  const selectedNode = selectedNodeId
    ? network.nodes.find((n) => n.id === selectedNodeId) ?? null
    : null;
  const selectedResult = selectedNodeId
    ? solveResult.nodes[selectedNodeId]
    : undefined;

  const sortedPipes = [...network.pipes].sort((a, b) => {
    const aOpen = state.valveOverrides[a.id] ?? a.open;
    const bOpen = state.valveOverrides[b.id] ?? b.open;
    if (aOpen !== bOpen) return aOpen ? 1 : -1;
    return a.id.localeCompare(b.id, undefined, { numeric: true });
  });

  const closedCount = network.pipes.filter(
    (p) => !(state.valveOverrides[p.id] ?? p.open)
  ).length;

  const showControls = mode === 'controls' || mode === 'all';
  const showValves = mode === 'valves' || mode === 'all';

  if (mode === 'valves') {
    return (
      <section
        aria-label="Pipe valves"
        className="rounded-md border border-[#1E2A36] bg-[#111820]"
      >
        <button
          type="button"
          onClick={() => setValvesExpanded((prev) => !prev)}
          aria-expanded={valvesExpanded}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3DD6F5]"
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-[#E6EDF3]">
              Pipe Valves
            </span>
            <span className="font-mono text-[10px] tabular-nums text-[#7D8B99]">
              {network.pipes.length} pipes
            </span>
            {closedCount > 0 && (
              <span className="rounded border border-[#FF4D5E]/40 bg-[#FF4D5E]/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[#FF4D5E]">
                {closedCount} closed
              </span>
            )}
          </div>
          <span className="font-mono text-[11px] text-[#7D8B99]">
            {valvesExpanded ? 'Hide ▲' : 'Show ▼'}
          </span>
        </button>

        {valvesExpanded && (
          <div className="border-t border-[#1E2A36] p-3">
            <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
              {sortedPipes.map((pipe) => {
                const isOpen = state.valveOverrides[pipe.id] ?? pipe.open;
                const flowLs = (solveResult.pipes[pipe.id]?.flow ?? 0) * 1000;
                return (
                  <div
                    key={pipe.id}
                    className="flex items-center justify-between rounded border border-[#1E2A36] bg-[#0A0E13] px-2.5 py-1 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-medium text-[#E6EDF3]">
                        {pipe.id}
                      </span>
                      <span className="font-mono text-[10px] text-[#7D8B99]">
                        {pipe.from}→{pipe.to}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] tabular-nums text-[#7D8B99]">
                        {isOpen ? `${Math.abs(flowLs).toFixed(1)} L/s` : '0.0 L/s'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onTogglePipe(pipe.id)}
                        aria-pressed={!isOpen}
                        className={`w-14 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3DD6F5] ${
                          isOpen
                            ? 'bg-[#2EE59D]/15 text-[#2EE59D]'
                            : 'bg-[#FF4D5E]/15 text-[#FF4D5E]'
                        }`}
                      >
                        {isOpen ? 'OPEN' : 'CLOSED'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      aria-label="Network controls"
      className="flex flex-col gap-3 rounded-md border border-[#1E2A36] bg-[#111820] p-3.5"
    >
      {showControls && (
        <>
          <div className="flex items-center justify-between border-b border-[#1E2A36] pb-2">
            <h2 className="text-sm font-semibold text-[#E6EDF3]">
              System Controls
            </h2>
            <button
              type="button"
              onClick={onResetPreset}
              className="rounded border border-[#1E2A36] bg-[#0A0E13] px-2 py-0.5 text-[11px] font-medium text-[#7D8B99] transition-colors hover:border-[#3DD6F5]/50 hover:text-[#E6EDF3] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3DD6F5]"
            >
              Reset preset
            </button>
          </div>

          {/* Global sliders (compact) */}
          <div className="flex flex-col gap-2">
            <div>
              <div className="mb-0.5 flex justify-between text-[11px]">
                <label htmlFor="demand-slider" className="text-[#7D8B99]">
                  Demand Multiplier
                </label>
                <span className="font-mono tabular-nums text-[#E6EDF3]">
                  {state.demandMultiplier.toFixed(2)}×
                </span>
              </div>
              <input
                id="demand-slider"
                type="range"
                min={0.5}
                max={2.0}
                step={0.05}
                value={state.demandMultiplier}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  onChangeState((prev) => ({ ...prev, demandMultiplier: val }));
                }}
                className="h-1.5 w-full cursor-pointer accent-[#3DD6F5]"
              />
            </div>

            <div>
              <div className="mb-0.5 flex justify-between text-[11px]">
                <label htmlFor="cscale-slider" className="text-[#7D8B99]">
                  Pipe Roughness (C-Scale)
                </label>
                <span className="font-mono tabular-nums text-[#E6EDF3]">
                  {state.cScale.toFixed(2)}×
                </span>
              </div>
              <input
                id="cscale-slider"
                type="range"
                min={0.5}
                max={1.0}
                step={0.02}
                value={state.cScale}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  onChangeState((prev) => ({ ...prev, cScale: val }));
                }}
                className="h-1.5 w-full cursor-pointer accent-[#3DD6F5]"
              />
            </div>

            <div>
              <div className="mb-0.5 flex justify-between text-[11px]">
                <label htmlFor="pump-slider" className="text-[#7D8B99]">
                  Reservoir Pump Boost
                </label>
                <span className="font-mono tabular-nums text-[#E6EDF3]">
                  +{state.pumpBoost.toFixed(1)} m
                </span>
              </div>
              <input
                id="pump-slider"
                type="range"
                min={0}
                max={20}
                step={0.5}
                value={state.pumpBoost}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  onChangeState((prev) => ({ ...prev, pumpBoost: val }));
                }}
                className="h-1.5 w-full cursor-pointer accent-[#3DD6F5]"
              />
            </div>
          </div>

          {/* Compact Selected Node Inspector */}
          {selectedNode && selectedResult ? (
            <div className="rounded border border-[#1E2A36] bg-[#0A0E13] px-3 py-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-[#E6EDF3]">
                  Inspector ·{' '}
                  <span className="font-mono text-[#3DD6F5]">
                    {selectedNode.id}
                  </span>
                </span>
                <span className="font-mono text-[10px] uppercase text-[#7D8B99]">
                  {selectedNode.type}
                </span>
              </div>

              <div className="mt-1.5 grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
                <div>
                  <div className="text-[9px] uppercase text-[#7D8B99]">
                    Pressure
                  </div>
                  <div className="text-[#E6EDF3]">
                    {selectedResult.isolated
                      ? 'CUT OFF'
                      : `${selectedResult.pressure.toFixed(2)} m`}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] uppercase text-[#7D8B99]">
                    Elev
                  </div>
                  <div className="text-[#E6EDF3]">
                    {selectedNode.elevation.toFixed(1)} m
                  </div>
                </div>
                <div>
                  <div className="text-[9px] uppercase text-[#7D8B99]">
                    Demand
                  </div>
                  <div className="text-[#E6EDF3]">
                    {(selectedResult.demand * 1000).toFixed(2)} L/s
                  </div>
                </div>
              </div>

              {selectedNode.type === 'junction' && (
                <div className="mt-2 border-t border-[#1E2A36] pt-1.5">
                  <div className="mb-0.5 flex justify-between text-[11px]">
                    <label htmlFor="leak-slider" className="text-[#7D8B99]">
                      Injected Leak (@ 10 m)
                    </label>
                    <span className="font-mono tabular-nums text-[#E6EDF3]">
                      {(state.leaks[selectedNode.id] ?? 0).toFixed(1)} m³/h
                    </span>
                  </div>
                  <input
                    id="leak-slider"
                    type="range"
                    min={0}
                    max={10}
                    step={0.1}
                    value={state.leaks[selectedNode.id] ?? 0}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      onChangeState((prev) => {
                        const nextLeaks = { ...prev.leaks };
                        if (val <= 0) {
                          delete nextLeaks[selectedNode.id];
                        } else {
                          nextLeaks[selectedNode.id] = val;
                        }
                        return { ...prev, leaks: nextLeaks };
                      });
                    }}
                    className="h-1.5 w-full cursor-pointer accent-[#FFB020]"
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="rounded border border-[#1E2A36]/70 bg-[#0A0E13]/60 px-2.5 py-1.5 text-[11px] text-[#7D8B99]">
              Click any node on the map to inspect telemetry or inject a leak.
            </div>
          )}
        </>
      )}

      {showValves && mode === 'all' && (
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-medium text-[#E6EDF3]">Pipe Valves</span>
            <span className="text-[11px] text-[#7D8B99]">
              Click pipe or toggle
            </span>
          </div>
          <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
            {sortedPipes.map((pipe) => {
              const isOpen = state.valveOverrides[pipe.id] ?? pipe.open;
              const flowLs = (solveResult.pipes[pipe.id]?.flow ?? 0) * 1000;
              return (
                <div
                  key={pipe.id}
                  className="flex items-center justify-between rounded border border-[#1E2A36] bg-[#0A0E13] px-2.5 py-1 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-medium text-[#E6EDF3]">
                      {pipe.id}
                    </span>
                    <span className="font-mono text-[10px] text-[#7D8B99]">
                      {pipe.from}→{pipe.to}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] tabular-nums text-[#7D8B99]">
                      {isOpen ? `${Math.abs(flowLs).toFixed(1)} L/s` : '0.0 L/s'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onTogglePipe(pipe.id)}
                      aria-pressed={!isOpen}
                      className={`w-14 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3DD6F5] ${
                        isOpen
                          ? 'bg-[#2EE59D]/15 text-[#2EE59D]'
                          : 'bg-[#FF4D5E]/15 text-[#FF4D5E]'
                      }`}
                    >
                      {isOpen ? 'OPEN' : 'CLOSED'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
