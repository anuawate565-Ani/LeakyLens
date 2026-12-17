export type NodeType = 'junction' | 'reservoir';

export interface NetworkNode {
  id: string;
  type: NodeType;
  x: number;            // SVG coordinate, 0..1000
  y: number;            // SVG coordinate, 0..700
  elevation: number;    // z, metres
  baseDemand: number;   // m³/s, junctions only (0 for reservoirs)
  baseHead?: number;    // metres, reservoirs only (total head)
}

export interface NetworkPipe {
  id: string;
  from: string;         // node id
  to: string;           // node id
  length: number;       // L, metres
  diameter: number;     // D, metres
  roughness: number;    // base Hazen–Williams C
  open: boolean;        // base status
}

export interface Network {
  id: string;
  name: string;
  description: string;
  synthetic: true;      // always true; UI must label the network as synthetic
  nodes: NetworkNode[];
  pipes: NetworkPipe[];
  sensors: string[];    // exactly 6 junction ids with virtual pressure loggers
  minPressure: number;  // metres, default 10
}

export interface ScenarioState {
  demandMultiplier: number;                 // [0.5, 2.0]
  cScale: number;                           // [0.5, 1.0], multiplies base C
  pumpBoost: number;                        // [0, 20] metres added to every reservoir head
  valveOverrides: Record<string, boolean>;  // pipeId -> open; absent = base status
  leaks: Record<string, number>;            // nodeId -> leak rate in m³/h at 10 m pressure, [0, 10]
}

export interface NodeResult {
  id: string;
  head: number;          // metres
  pressure: number;      // metres (head − elevation); 0 when isolated
  isolated: boolean;
  demand: number;        // m³/s requested after multiplier (0 if isolated)
  leakFlow: number;      // m³/s
  warning?: 'Supply Cut Off' | 'Low Pressure';
}

export interface PipeResult {
  id: string;
  flow: number;          // m³/s, signed; positive = from → to
  velocity: number;      // m/s
  headloss: number;      // metres
  open: boolean;
}

export interface SolveResult {
  converged: boolean;
  iterations: number;
  maxResidual: number;        // m³/s, max |F_i| at exit
  massBalanceError: number;   // m³/s
  nodes: Record<string, NodeResult>;
  pipes: Record<string, PipeResult>;
  totalDemandServed: number;  // m³/s
  totalLeak: number;          // m³/s
  reservoirOutflow: number;   // m³/s
  isolatedNodes: string[];
  lowPressureNodes: string[];
  nonRevenueWaterM3d: number; // totalLeak × 86400, m³/day
  warnings: string[];
}

export interface LeakCandidate {
  nodeId: string;
  rateM3h: number;       // best-fit leak rate at 10 m, m³/h
  residual: number;      // sum of squared pressure errors, m²
  probability: number;   // [0,1], sums to 1 across candidates
}

export interface LocalizationResult {
  candidates: LeakCandidate[];           // sorted by probability, descending; top 5
  observed: Record<string, number>;      // sensorId -> pressure (m)
  sigma: number;                         // m, sensor noise assumed
  elapsedMs: number;
  method: 'physics' | 'hybrid';
}

export interface BriefPayload {
  networkName: string;
  minPressure: number;
  pumpBoostM: number;
  demandMultiplier: number;
  closedValves: string[];
  lowPressureNodes: { id: string; pressure: number }[];
  isolatedNodes: string[];
  nonRevenueWaterM3d: number;
  topLeakCandidates: { nodeId: string; rateM3h: number; probabilityPct: number }[];
  solverConverged: boolean;
  massBalanceErrorM3s: number;
  recommendedPumpBoostM: number | null;
}
