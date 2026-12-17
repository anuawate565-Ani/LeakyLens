import type {
  BriefPayload,
  LocalizationResult,
  Network,
  ScenarioState,
  SolveResult,
} from '../hydraulics/types';

/**
 * Builds a compact, deterministic BriefPayload from solver and optional localization outputs.
 */
export function buildPayload(
  network: Network,
  state: ScenarioState,
  solve: SolveResult,
  loc?: LocalizationResult
): BriefPayload {
  const closedValves = network.pipes
    .filter((pipe) => !(state.valveOverrides[pipe.id] ?? pipe.open))
    .map((pipe) => pipe.id);

  const lowPressureNodes = solve.lowPressureNodes
    .map((id) => ({
      id,
      pressure: Number((solve.nodes[id]?.pressure ?? 0).toFixed(2)),
    }))
    .sort((a, b) => a.pressure - b.pressure);

  let maxDeficit = 0;
  for (const id of solve.lowPressureNodes) {
    const p = solve.nodes[id]?.pressure ?? 0;
    const deficit = network.minPressure - p;
    if (deficit > maxDeficit) {
      maxDeficit = deficit;
    }
  }

  const recommendedPumpBoostM =
    lowPressureNodes.length > 0 && state.pumpBoost < 20
      ? Math.min(20, Math.ceil(maxDeficit + 2))
      : null;

  const topLeakCandidates = (loc?.candidates ?? []).slice(0, 5).map((c) => ({
    nodeId: c.nodeId,
    rateM3h: Number(c.rateM3h.toFixed(2)),
    probabilityPct: Math.round(c.probability * 100),
  }));

  return {
    networkName: network.name,
    minPressure: network.minPressure,
    pumpBoostM: Number(state.pumpBoost.toFixed(1)),
    demandMultiplier: Number(state.demandMultiplier.toFixed(2)),
    closedValves,
    lowPressureNodes,
    isolatedNodes: [...solve.isolatedNodes],
    nonRevenueWaterM3d: Number(solve.nonRevenueWaterM3d.toFixed(2)),
    topLeakCandidates,
    solverConverged: solve.converged,
    massBalanceErrorM3s: solve.massBalanceError,
    recommendedPumpBoostM,
  };
}
