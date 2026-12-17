import { predictSurrogate, SURROGATE_MODELS } from '../surrogate/mlp';
import type { SurrogateModel } from '../surrogate/types';
import { DEFAULT_SIGMA, MAX_LEAK_RATE_M3H } from './constants';
import { reachableFromReservoirs } from './graph';
import { goldenSection } from './numeric';
import { solveNetwork } from './solver';
import type {
  LeakCandidate,
  LocalizationResult,
  Network,
  ScenarioState,
} from './types';

const GOLDEN_ITERS = 30;
const HYBRID_TOP_K = 5;

/**
 * Inverse single-leak localization using warm-started Newton solves
 * and golden-section optimization over q in [0, maxRateM3h] m^3/h.
 * In 'hybrid' mode, uses the PyTorch MLP surrogate to shortlist the top 5
 * candidates before running physics verification.
 */
export function localizeLeak(
  network: Network,
  state: ScenarioState,
  observed: Record<string, number>,
  opts?: {
    sigma?: number;
    maxRateM3h?: number;
    method?: 'physics' | 'hybrid';
    surrogate?: SurrogateModel;
  }
): LocalizationResult {
  const start = performance.now();
  const sigma = opts?.sigma ?? DEFAULT_SIGMA;
  const maxRateM3h = opts?.maxRateM3h ?? MAX_LEAK_RATE_M3H;
  const requestedMethod = opts?.method ?? 'physics';

  const baseState: ScenarioState = {
    demandMultiplier: state.demandMultiplier,
    cScale: state.cScale,
    pumpBoost: state.pumpBoost,
    valveOverrides: state.valveOverrides,
    leaks: {},
  };

  const baseline = solveNetwork(network, baseState, { ignoreLeaks: true });
  const baselineHeads: Record<string, number> = {};
  for (const [id, nodeRes] of Object.entries(baseline.nodes)) {
    baselineHeads[id] = nodeRes.head;
  }

  const reachable = reachableFromReservoirs(network, baseState);
  const sensorIds = network.sensors.filter((id) => observed[id] !== undefined);
  const allReachableJunctions = network.nodes.filter(
    (n) => n.type === 'junction' && reachable.has(n.id)
  );

  let candidateNodes = allReachableJunctions;
  let effectiveMethod: 'physics' | 'hybrid' = 'physics';

  if (requestedMethod === 'hybrid') {
    const surrogate = opts?.surrogate ?? SURROGATE_MODELS[network.id];
    if (surrogate) {
      const pred = predictSurrogate(surrogate, observed);
      const topIds = new Set(
        pred.ranked
          .filter((r) => reachable.has(r.nodeId))
          .slice(0, HYBRID_TOP_K)
          .map((r) => r.nodeId)
      );
      const shortlisted = allReachableJunctions.filter((n) =>
        topIds.has(n.id)
      );
      if (shortlisted.length > 0) {
        candidateNodes = shortlisted;
        effectiveMethod = 'hybrid';
      }
    }
  }

  const rawCandidates: { nodeId: string; rateM3h: number; residual: number }[] =
    [];

  for (const node of candidateNodes) {
    const evalResidual = (qM3h: number): number => {
      const trialState: ScenarioState = {
        ...baseState,
        leaks: qM3h > 0 ? { [node.id]: qM3h } : {},
      };
      const res = solveNetwork(network, trialState, {
        initialHeads: baselineHeads,
      });
      if (!res.converged) {
        return Infinity;
      }

      let sse = 0;
      for (const sId of sensorIds) {
        const pred = res.nodes[sId]?.pressure ?? 0;
        const diff = pred - observed[sId];
        sse += diff * diff;
      }
      return sse;
    };

    const opt = goldenSection(evalResidual, 0, maxRateM3h, GOLDEN_ITERS);
    rawCandidates.push({
      nodeId: node.id,
      rateM3h: opt.x,
      residual: opt.fx,
    });
  }

  // Log-sum-exp likelihood normalization: L_i = exp(-minR_i / (2 * sigma^2))
  const twoSigmaSq = 2 * sigma * sigma;
  const logWeights = rawCandidates.map((c) =>
    Number.isFinite(c.residual) ? -c.residual / twoSigmaSq : -Infinity
  );

  let maxLogW = -Infinity;
  for (const lw of logWeights) {
    if (lw > maxLogW) maxLogW = lw;
  }

  const candidatesWithProb: LeakCandidate[] = [];
  if (!Number.isFinite(maxLogW)) {
    const uniform = rawCandidates.length > 0 ? 1 / rawCandidates.length : 0;
    for (const c of rawCandidates) {
      candidatesWithProb.push({
        nodeId: c.nodeId,
        rateM3h: c.rateM3h,
        residual: c.residual,
        probability: uniform,
      });
    }
  } else {
    let sumExp = 0;
    const exps = logWeights.map((lw) => {
      const e = lw === -Infinity ? 0 : Math.exp(lw - maxLogW);
      sumExp += e;
      return e;
    });
    for (let i = 0; i < rawCandidates.length; i++) {
      const c = rawCandidates[i];
      candidatesWithProb.push({
        nodeId: c.nodeId,
        rateM3h: c.rateM3h,
        residual: c.residual,
        probability: sumExp > 0 ? exps[i] / sumExp : 0,
      });
    }
  }

  candidatesWithProb.sort((a, b) => {
    if (b.probability !== a.probability) return b.probability - a.probability;
    return a.residual - b.residual;
  });

  const elapsedMs = performance.now() - start;

  return {
    candidates: candidatesWithProb.slice(0, 5),
    observed: { ...observed },
    sigma,
    elapsedMs,
    method: effectiveMethod,
  };
}
