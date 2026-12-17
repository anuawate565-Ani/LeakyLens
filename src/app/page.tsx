'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  BriefingPanel,
  type BriefResponse,
  type BriefSnapshotState,
} from '@/components/BriefingPanel';
import { ControlPanel } from '@/components/ControlPanel';
import { LeakLocalizerPanel } from '@/components/LeakLocalizerPanel';
import { MetricsStrip } from '@/components/MetricsStrip';
import { NetworkMap } from '@/components/NetworkMap';
import { PresetBar } from '@/components/PresetBar';
import { buildPayload } from '@/lib/brief/payload';
import { NETWORKS, PRESETS, type Preset } from '@/lib/data/presets';
import { DEFAULT_SIGMA } from '@/lib/hydraulics/constants';
import { localizeLeak } from '@/lib/hydraulics/leak';
import { gaussian, mulberry32 } from '@/lib/hydraulics/numeric';
import { solveNetwork } from '@/lib/hydraulics/solver';
import type { LocalizationResult, ScenarioState } from '@/lib/hydraulics/types';
import { SURROGATE_MODELS } from '@/lib/surrogate/mlp';

function cloneState(state: ScenarioState): ScenarioState {
  return {
    demandMultiplier: state.demandMultiplier,
    cScale: state.cScale,
    pumpBoost: state.pumpBoost,
    valveOverrides: { ...state.valveOverrides },
    leaks: { ...state.leaks },
  };
}

export default function HomePage() {
  const [activePresetId, setActivePresetId] = useState<string>(PRESETS[0].id);
  const [state, setState] = useState<ScenarioState>(() =>
    cloneState(PRESETS[0].state)
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [observed, setObserved] = useState<Record<string, number> | null>(null);
  const [localization, setLocalization] = useState<LocalizationResult | null>(
    null
  );
  const [isLocalizing, setIsLocalizing] = useState<boolean>(false);
  const [localizerMethod, setLocalizerMethod] = useState<'hybrid' | 'physics'>(
    'hybrid'
  );
  const [briefState, setBriefState] = useState<BriefSnapshotState | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);
  const loggerCounterRef = useRef(1);

  const activePreset =
    PRESETS.find((p) => p.id === activePresetId) ?? PRESETS[0];
  const network = NETWORKS[activePreset.networkId];

  const solveResult = useMemo(
    () => solveNetwork(network, state),
    [network, state]
  );

  const briefPayload = useMemo(
    () =>
      buildPayload(network, state, solveResult, localization ?? undefined),
    [network, state, solveResult, localization]
  );
  const briefPayloadKey = useMemo(
    () => JSON.stringify(briefPayload),
    [briefPayload]
  );

  const handleSelectPreset = (preset: Preset) => {
    setActivePresetId(preset.id);
    setState(cloneState(preset.state));
    setSelectedNodeId(null);
    setObserved(null);
    setLocalization(null);
    setBriefError(null);
  };

  const handleResetPreset = () => {
    setState(cloneState(activePreset.state));
    setObserved(null);
    setLocalization(null);
    setBriefError(null);
  };

  const handleTogglePipe = (pipeId: string) => {
    const pipe = network.pipes.find((p) => p.id === pipeId);
    if (!pipe) return;
    setState((prev) => {
      const currentOpen = prev.valveOverrides[pipeId] ?? pipe.open;
      const nextOpen = !currentOpen;
      const nextOverrides = { ...prev.valveOverrides };
      if (nextOpen === pipe.open) {
        delete nextOverrides[pipeId];
      } else {
        nextOverrides[pipeId] = nextOpen;
      }
      return { ...prev, valveOverrides: nextOverrides };
    });
    setObserved(null);
    setLocalization(null);
  };

  const handleChangeState = (
    updater: (prev: ScenarioState) => ScenarioState
  ) => {
    setState(updater);
    setObserved(null);
    setLocalization(null);
  };

  const sampleLoggers = (): Record<string, number> => {
    const seed = Date.now() ^ (loggerCounterRef.current++ * 2654435761);
    const rng = mulberry32(seed);
    const readings: Record<string, number> = {};
    for (const sensorId of network.sensors) {
      const p = solveResult.nodes[sensorId]?.pressure ?? 0;
      readings[sensorId] = p + gaussian(rng, DEFAULT_SIGMA);
    }
    return readings;
  };

  const handleReadLoggers = () => {
    const readings = sampleLoggers();
    setObserved(readings);
    setLocalization(null);
  };

  const handleLocateLeak = () => {
    const readings = observed ?? sampleLoggers();
    if (!observed) {
      setObserved(readings);
    }
    setIsLocalizing(true);
    setTimeout(() => {
      const result = localizeLeak(network, state, readings, {
        sigma: DEFAULT_SIGMA,
        method: localizerMethod,
      });
      setLocalization(result);
      setIsLocalizing(false);
    }, 30);
  };

  const handleGenerateBrief = async () => {
    setBriefLoading(true);
    setBriefError(null);
    try {
      const res = await fetch('/api/brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(briefPayload),
      });
      if (!res.ok) {
        throw new Error(`Briefing request failed (${res.status})`);
      }
      const data = (await res.json()) as BriefResponse;
      setBriefState({
        data,
        payloadKey: briefPayloadKey,
        snapshot: briefPayload,
      });
    } catch (err) {
      setBriefError(
        err instanceof Error ? err.message : 'Unable to generate briefing'
      );
    } finally {
      setBriefLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-[1440px] flex-col gap-3 px-4 py-3">
      {/* Top bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#1E2A36] bg-[#111820] px-4 py-2.5">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-semibold tracking-tight text-[#E6EDF3]">
            LeakLens
          </h1>
          <span className="rounded border border-[#3DD6F5]/40 bg-[#3DD6F5]/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#3DD6F5]">
            SYNTHETIC NETWORK
          </span>
        </div>
        <PresetBar
          presets={PRESETS}
          activePresetId={activePresetId}
          onSelectPreset={handleSelectPreset}
        />
      </header>

      {/* Main grid: map + briefing on left, System Controls -> Leak Localizer -> Pipe Valves (360px) on right */}
      <main className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-3">
          <NetworkMap
            network={network}
            state={state}
            solveResult={solveResult}
            selectedNodeId={selectedNodeId}
            localization={localization}
            isLocalizing={isLocalizing}
            briefLoading={briefLoading}
            onSelectNode={setSelectedNodeId}
            onTogglePipe={handleTogglePipe}
            onGenerateBriefing={handleGenerateBrief}
            onDismissLocalization={() => setLocalization(null)}
          />
          <BriefingPanel
            network={network}
            payloadKey={briefPayloadKey}
            briefState={briefState}
            loading={briefLoading}
            error={briefError}
            onGenerate={handleGenerateBrief}
          />
        </div>

        <aside className="flex flex-col gap-3">
          <ControlPanel
            network={network}
            state={state}
            solveResult={solveResult}
            selectedNodeId={selectedNodeId}
            mode="controls"
            onChangeState={handleChangeState}
            onTogglePipe={handleTogglePipe}
            onResetPreset={handleResetPreset}
          />
          <LeakLocalizerPanel
            network={network}
            observed={observed}
            localization={localization}
            isLocalizing={isLocalizing}
            method={localizerMethod}
            surrogateMetrics={SURROGATE_MODELS[network.id]?.metrics ?? null}
            onChangeMethod={(nextMethod) => {
              setLocalizerMethod(nextMethod);
              setLocalization(null);
            }}
            onReadLoggers={handleReadLoggers}
            onLocateLeak={handleLocateLeak}
            onSelectCandidate={setSelectedNodeId}
          />
          <ControlPanel
            network={network}
            state={state}
            solveResult={solveResult}
            selectedNodeId={selectedNodeId}
            mode="valves"
            onChangeState={handleChangeState}
            onTogglePipe={handleTogglePipe}
            onResetPreset={handleResetPreset}
          />
        </aside>
      </main>

      {/* Compact single-row telemetry strip */}
      <MetricsStrip solveResult={solveResult} />
    </div>
  );
}
