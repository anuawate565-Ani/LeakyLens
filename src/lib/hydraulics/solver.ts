import { conductance, pipeFlow } from './conductance';
import {
  ARMIJO_C,
  CONVERGENCE_TOL,
  JACOBIAN_REG,
  LEAK_PRESSURE_FLOOR,
  MAX_ITERATIONS,
  MIN_ALPHA,
  SECONDS_PER_DAY,
} from './constants';
import { reachableFromReservoirs } from './graph';
import { applyScenario, type EffectivePipe } from './scenario';
import type {
  Network,
  NodeResult,
  PipeResult,
  ScenarioState,
  SolveResult,
} from './types';

function solveLinearSystem(A: Float64Array, b: Float64Array, n: number): Float64Array {
  const mat = new Float64Array(A);
  const rhs = new Float64Array(b);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(mat[col * n + col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(mat[row * n + col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = row;
      }
    }

    if (pivotRow !== col) {
      for (let k = col; k < n; k++) {
        const tmp = mat[col * n + k];
        mat[col * n + k] = mat[pivotRow * n + k];
        mat[pivotRow * n + k] = tmp;
      }
      const tmpB = rhs[col];
      rhs[col] = rhs[pivotRow];
      rhs[pivotRow] = tmpB;
    }

    const diag = mat[col * n + col];
    if (Math.abs(diag) < 1e-30) {
      throw new Error(`Singular Jacobian at column ${col}`);
    }

    for (let row = col + 1; row < n; row++) {
      const factor = mat[row * n + col] / diag;
      if (factor === 0) continue;
      for (let k = col + 1; k < n; k++) {
        mat[row * n + k] -= factor * mat[col * n + k];
      }
      rhs[row] -= factor * rhs[col];
    }
  }

  const x = new Float64Array(n);
  for (let row = n - 1; row >= 0; row--) {
    let sum = rhs[row];
    for (let k = row + 1; k < n; k++) {
      sum -= mat[row * n + k] * x[k];
    }
    x[row] = sum / mat[row * n + row];
  }

  return x;
}

function l2Norm(vec: Float64Array): number {
  let sum = 0;
  for (let i = 0; i < vec.length; i++) {
    sum += vec[i] * vec[i];
  }
  return Math.sqrt(sum);
}

function maxAbs(vec: Float64Array): number {
  let m = 0;
  for (let i = 0; i < vec.length; i++) {
    const a = Math.abs(vec[i]);
    if (a > m) m = a;
  }
  return m;
}

/**
 * Newton-Raphson steady-state hydraulic solver using Hazen-Williams headloss
 * and pressure-driven orifice leakage.
 */
export function solveNetwork(
  network: Network,
  state: ScenarioState,
  opts?: { initialHeads?: Record<string, number>; ignoreLeaks?: boolean }
): SolveResult {
  const eff = applyScenario(network, state);
  const reachable = reachableFromReservoirs(network, state);

  let minReservoirHead = Infinity;
  for (const node of eff.nodes) {
    if (node.type === 'reservoir' && node.fixedHead !== undefined) {
      if (node.fixedHead < minReservoirHead) {
        minReservoirHead = node.fixedHead;
      }
    }
  }
  const defaultInitialHead = Number.isFinite(minReservoirHead)
    ? minReservoirHead - 1.0
    : 0;

  const unknownIndex = new Map<string, number>();
  const unknownIds: string[] = [];
  const fixedHeads = new Map<string, number>();

  for (const node of eff.nodes) {
    if (node.type === 'reservoir') {
      fixedHeads.set(node.id, node.fixedHead ?? 0);
    } else if (reachable.has(node.id)) {
      unknownIndex.set(node.id, unknownIds.length);
      unknownIds.push(node.id);
    }
  }

  const m = unknownIds.length;
  const heads = new Float64Array(m);
  const elevations = new Float64Array(m);
  const demands = new Float64Array(m);
  const leakCoeffs = new Float64Array(m);

  for (let i = 0; i < m; i++) {
    const id = unknownIds[i];
    const node = eff.nodeMap.get(id)!;
    const initH = opts?.initialHeads?.[id];
    heads[i] = initH !== undefined && Number.isFinite(initH) ? initH : defaultInitialHead;
    elevations[i] = node.elevation;
    demands[i] = node.demand;
    leakCoeffs[i] = opts?.ignoreLeaks ? 0 : node.leakCoeff;
  }

  interface ActivePipe {
    fromIdx: number;   // >= 0 if unknown, -1 if reservoir
    toIdx: number;     // >= 0 if unknown, -1 if reservoir
    fromFixed: number; // valid if fromIdx === -1
    toFixed: number;   // valid if toIdx === -1
    resistance: number;
  }

  const activePipes: ActivePipe[] = [];
  for (const pipe of eff.pipes) {
    if (!pipe.open) continue;
    if (!reachable.has(pipe.from) || !reachable.has(pipe.to)) continue;
    const fromIdx = unknownIndex.get(pipe.from) ?? -1;
    const toIdx = unknownIndex.get(pipe.to) ?? -1;
    if (fromIdx === -1 && toIdx === -1) continue;
    activePipes.push({
      fromIdx,
      toIdx,
      fromFixed: fromIdx === -1 ? (fixedHeads.get(pipe.from) ?? 0) : 0,
      toFixed: toIdx === -1 ? (fixedHeads.get(pipe.to) ?? 0) : 0,
      resistance: pipe.resistance,
    });
  }

  const evaluateResidual = (hVec: Float64Array, outF: Float64Array): void => {
    for (let i = 0; i < m; i++) {
      const p = hVec[i] - elevations[i];
      const qLeak = p > 0 ? leakCoeffs[i] * Math.sqrt(p) : 0;
      outF[i] = -demands[i] - qLeak;
    }

    for (let p = 0; p < activePipes.length; p++) {
      const ap = activePipes[p];
      const hFrom = ap.fromIdx >= 0 ? hVec[ap.fromIdx] : ap.fromFixed;
      const hTo = ap.toIdx >= 0 ? hVec[ap.toIdx] : ap.toFixed;
      const q = pipeFlow(hFrom - hTo, ap.resistance);
      if (ap.fromIdx >= 0) outF[ap.fromIdx] -= q;
      if (ap.toIdx >= 0) outF[ap.toIdx] += q;
    }
  };

  const F = new Float64Array(m);
  const trialH = new Float64Array(m);
  const trialF = new Float64Array(m);
  const J = new Float64Array(m * m);
  const negF = new Float64Array(m);

  let converged = m === 0;
  let iterations = 0;
  let maxResidual = 0;

  if (m > 0) {
    evaluateResidual(heads, F);
    maxResidual = maxAbs(F);
    if (maxResidual < CONVERGENCE_TOL) {
      converged = true;
    }

    while (!converged && iterations < MAX_ITERATIONS) {
      J.fill(0);

      for (let i = 0; i < m; i++) {
        const p = heads[i] - elevations[i];
        const dqLeak =
          p > 0 && leakCoeffs[i] > 0
            ? 0.5 * leakCoeffs[i] * Math.pow(Math.max(p, LEAK_PRESSURE_FLOOR), -0.5)
            : 0;
        J[i * m + i] = -dqLeak - JACOBIAN_REG;
        negF[i] = -F[i];
      }

      for (let p = 0; p < activePipes.length; p++) {
        const ap = activePipes[p];
        const hFrom = ap.fromIdx >= 0 ? heads[ap.fromIdx] : ap.fromFixed;
        const hTo = ap.toIdx >= 0 ? heads[ap.toIdx] : ap.toFixed;
        const dH = hFrom - hTo;
        // Standard 1e-6 floor for iterations 0..29; tighten floor only if stalled on near-zero dH pipe
        const g =
          iterations < 30
            ? conductance(dH, ap.resistance)
            : (1 / 1.852) *
              Math.pow(ap.resistance, -1 / 1.852) *
              Math.pow(Math.max(Math.abs(dH), 1e-12), 1 / 1.852 - 1);

        if (ap.fromIdx >= 0) {
          J[ap.fromIdx * m + ap.fromIdx] -= g;
          if (ap.toIdx >= 0) {
            J[ap.fromIdx * m + ap.toIdx] += g;
          }
        }
        if (ap.toIdx >= 0) {
          J[ap.toIdx * m + ap.toIdx] -= g;
          if (ap.fromIdx >= 0) {
            J[ap.toIdx * m + ap.fromIdx] += g;
          }
        }
      }

      const delta = solveLinearSystem(J, negF, m);
      const normF = l2Norm(F);

      let alpha = 1.0;
      for (let i = 0; i < m; i++) {
        trialH[i] = heads[i] + alpha * delta[i];
      }
      evaluateResidual(trialH, trialF);
      let normTrial = l2Norm(trialF);

      while (normTrial > (1 - ARMIJO_C * alpha) * normF && alpha > MIN_ALPHA) {
        alpha /= 2;
        for (let i = 0; i < m; i++) {
          trialH[i] = heads[i] + alpha * delta[i];
        }
        evaluateResidual(trialH, trialF);
        normTrial = l2Norm(trialF);
      }

      // Guard against overshoot only near machine-precision floor when dH ~ 0
      if (maxResidual < 1e-9) {
        while (normTrial > normF && alpha > 1e-7) {
          alpha /= 2;
          for (let i = 0; i < m; i++) {
            trialH[i] = heads[i] + alpha * delta[i];
          }
          evaluateResidual(trialH, trialF);
          normTrial = l2Norm(trialF);
        }
      }

      for (let i = 0; i < m; i++) {
        heads[i] = trialH[i];
        F[i] = trialF[i];
      }

      iterations++;
      maxResidual = maxAbs(F);
      if (maxResidual < CONVERGENCE_TOL) {
        converged = true;
      }
    }
  }

  const nodeResults: Record<string, NodeResult> = {};
  const isolatedNodes: string[] = [];
  const lowPressureNodes: string[] = [];
  let totalDemandServed = 0;
  let totalLeak = 0;

  for (const node of eff.nodes) {
    if (node.type === 'reservoir') {
      const h = fixedHeads.get(node.id) ?? 0;
      nodeResults[node.id] = {
        id: node.id,
        head: h,
        pressure: h - node.elevation,
        isolated: false,
        demand: 0,
        leakFlow: 0,
      };
      continue;
    }

    if (!reachable.has(node.id)) {
      isolatedNodes.push(node.id);
      nodeResults[node.id] = {
        id: node.id,
        head: node.elevation,
        pressure: 0,
        isolated: true,
        demand: 0,
        leakFlow: 0,
        warning: 'Supply Cut Off',
      };
      continue;
    }

    const idx = unknownIndex.get(node.id)!;
    const h = heads[idx];
    const pressure = h - node.elevation;
    const leakFlow =
      pressure > 0 ? leakCoeffs[idx] * Math.sqrt(pressure) : 0;
    const isLow = pressure < eff.minPressure;
    if (isLow) {
      lowPressureNodes.push(node.id);
    }

    totalDemandServed += node.demand;
    totalLeak += leakFlow;

    nodeResults[node.id] = {
      id: node.id,
      head: h,
      pressure,
      isolated: false,
      demand: node.demand,
      leakFlow,
      ...(isLow ? { warning: 'Low Pressure' as const } : {}),
    };
  }

  const pipeResults: Record<string, PipeResult> = {};
  let reservoirOutflow = 0;

  const computePipeResult = (pipe: EffectivePipe): PipeResult => {
    if (!pipe.open || !reachable.has(pipe.from) || !reachable.has(pipe.to)) {
      return {
        id: pipe.id,
        flow: 0,
        velocity: 0,
        headloss: 0,
        open: pipe.open,
      };
    }

    const hFrom = nodeResults[pipe.from].head;
    const hTo = nodeResults[pipe.to].head;
    const dH = hFrom - hTo;
    const flow = pipeFlow(dH, pipe.resistance);
    return {
      id: pipe.id,
      flow,
      velocity: Math.abs(flow) / pipe.area,
      headloss: Math.abs(dH),
      open: true,
    };
  };

  for (const pipe of eff.pipes) {
    const res = computePipeResult(pipe);
    pipeResults[pipe.id] = res;

    const fromNode = eff.nodeMap.get(pipe.from);
    const toNode = eff.nodeMap.get(pipe.to);
    if (fromNode?.type === 'reservoir') {
      reservoirOutflow += res.flow;
    }
    if (toNode?.type === 'reservoir') {
      reservoirOutflow -= res.flow;
    }
  }

  const massBalanceError = Math.abs(
    reservoirOutflow - totalDemandServed - totalLeak
  );
  const nonRevenueWaterM3d = totalLeak * SECONDS_PER_DAY;

  const warnings: string[] = [];
  if (!converged) {
    warnings.push(
      `Solver did not converge within ${MAX_ITERATIONS} iterations (maxResidual=${maxResidual.toExponential(2)}).`
    );
  }
  if (isolatedNodes.length > 0) {
    warnings.push(`Supply cut off at ${isolatedNodes.length} node(s): ${isolatedNodes.join(', ')}.`);
  }
  if (lowPressureNodes.length > 0) {
    warnings.push(
      `Low pressure (< ${eff.minPressure} m) at ${lowPressureNodes.length} node(s): ${lowPressureNodes.join(', ')}.`
    );
  }

  return {
    converged,
    iterations,
    maxResidual,
    massBalanceError,
    nodes: nodeResults,
    pipes: pipeResults,
    totalDemandServed,
    totalLeak,
    reservoirOutflow,
    isolatedNodes,
    lowPressureNodes,
    nonRevenueWaterM3d,
    warnings,
  };
}
