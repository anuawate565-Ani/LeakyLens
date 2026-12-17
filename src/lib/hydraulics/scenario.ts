import { resistance } from './conductance';
import { LEAK_REF_PRESSURE } from './constants';
import type { Network, NodeType, ScenarioState } from './types';

export interface EffectiveNode {
  id: string;
  type: NodeType;
  elevation: number;
  demand: number;       // m^3/s
  fixedHead?: number;   // m, reservoirs only
  leakCoeff: number;    // m^3/s per sqrt(m)
}

export interface EffectivePipe {
  id: string;
  from: string;
  to: string;
  length: number;
  diameter: number;
  roughness: number;
  open: boolean;
  resistance: number;
  area: number;
}

export interface EffectiveNetwork {
  id: string;
  name: string;
  minPressure: number;
  nodes: EffectiveNode[];
  nodeMap: Map<string, EffectiveNode>;
  pipes: EffectivePipe[];
}

const SQRT_REF_PRESSURE = Math.sqrt(LEAK_REF_PRESSURE);

/**
 * Resolves open status, effective C, reservoir heads, demands, and leak coefficients.
 */
export function applyScenario(
  network: Network,
  state: ScenarioState
): EffectiveNetwork {
  const nodes: EffectiveNode[] = [];
  const nodeMap = new Map<string, EffectiveNode>();

  for (const node of network.nodes) {
    const isReservoir = node.type === 'reservoir';
    const leakRateM3h = isReservoir ? 0 : (state.leaks[node.id] ?? 0);
    const effNode: EffectiveNode = {
      id: node.id,
      type: node.type,
      elevation: node.elevation,
      demand: isReservoir ? 0 : node.baseDemand * state.demandMultiplier,
      fixedHead: isReservoir ? (node.baseHead ?? 0) + state.pumpBoost : undefined,
      leakCoeff: isReservoir ? 0 : (leakRateM3h / 3600) / SQRT_REF_PRESSURE,
    };
    nodes.push(effNode);
    nodeMap.set(effNode.id, effNode);
  }

  const pipes: EffectivePipe[] = network.pipes.map((pipe) => {
    const cEff = pipe.roughness * state.cScale;
    const open = state.valveOverrides[pipe.id] ?? pipe.open;
    const r = resistance(pipe.length, pipe.diameter, cEff);
    const radius = pipe.diameter / 2;
    return {
      id: pipe.id,
      from: pipe.from,
      to: pipe.to,
      length: pipe.length,
      diameter: pipe.diameter,
      roughness: cEff,
      open,
      resistance: r,
      area: Math.PI * radius * radius,
    };
  });

  return {
    id: network.id,
    name: network.name,
    minPressure: network.minPressure,
    nodes,
    nodeMap,
    pipes,
  };
}
