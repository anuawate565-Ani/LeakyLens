import fs from 'fs';
import path from 'path';
import { NETWORKS } from '../src/lib/data/presets';
import { DEFAULT_SIGMA } from '../src/lib/hydraulics/constants';
import { reachableFromReservoirs } from '../src/lib/hydraulics/graph';
import { gaussian, mulberry32 } from '../src/lib/hydraulics/numeric';
import { solveNetwork } from '../src/lib/hydraulics/solver';
import type { ScenarioState } from '../src/lib/hydraulics/types';

const SCENARIOS_PER_NETWORK = 20000;

interface GeneratedDataset {
  networkId: string;
  sensorIds: string[];
  nodeIds: string[];
  X: number[][];
  y: number[];
}

function main() {
  const outDir = path.resolve(process.cwd(), 'ml', 'data');
  fs.mkdirSync(outDir, { recursive: true });

  const networkIds = Object.keys(NETWORKS);
  for (let netIdx = 0; netIdx < networkIds.length; netIdx++) {
    const netId = networkIds[netIdx];
    const network = NETWORKS[netId];
    const baseState: ScenarioState = {
      demandMultiplier: 1.0,
      cScale: 1.0,
      pumpBoost: 0,
      valveOverrides: {},
      leaks: {},
    };

    const reachable = reachableFromReservoirs(network, baseState);
    const nodeIds = network.nodes
      .filter((n) => n.type === 'junction')
      .map((n) => n.id);
    const nodeIndex = new Map(nodeIds.map((id, idx) => [id, idx]));
    const reachableJunctions = nodeIds.filter((id) => reachable.has(id));

    const baseline = solveNetwork(network, baseState, { ignoreLeaks: true });
    const baselineHeads: Record<string, number> = {};
    for (const [id, nr] of Object.entries(baseline.nodes)) {
      baselineHeads[id] = nr.head;
    }

    const rng = mulberry32(100000 + netIdx * 7919);
    const X: number[][] = new Array(SCENARIOS_PER_NETWORK);
    const y: number[] = new Array(SCENARIOS_PER_NETWORK);

    const start = performance.now();
    for (let i = 0; i < SCENARIOS_PER_NETWORK; i++) {
      const targetId =
        reachableJunctions[Math.floor(rng() * reachableJunctions.length)];
      const leakRateM3h = 0.5 + rng() * 7.5; // [0.5, 8.0] m3/h at 10 m
      const demandMultiplier = 0.8 + rng() * 0.5; // [0.8, 1.3]

      const state: ScenarioState = {
        demandMultiplier,
        cScale: 1.0,
        pumpBoost: 0,
        valveOverrides: {},
        leaks: { [targetId]: leakRateM3h },
      };

      const res = solveNetwork(network, state, { initialHeads: baselineHeads });
      if (!res.converged) {
        throw new Error(`Solver failed to converge on ${netId} trial ${i}`);
      }

      const features = network.sensors.map(
        (sId) => res.nodes[sId].pressure + gaussian(rng, DEFAULT_SIGMA)
      );
      X[i] = features;
      y[i] = nodeIndex.get(targetId)!;
    }

    const elapsedSec = ((performance.now() - start) / 1000).toFixed(2);
    const dataset: GeneratedDataset = {
      networkId: netId,
      sensorIds: network.sensors,
      nodeIds,
      X,
      y,
    };

    const outPath = path.join(outDir, `${netId}.json`);
    fs.writeFileSync(outPath, JSON.stringify(dataset));
    console.log(
      `Generated ${SCENARIOS_PER_NETWORK} scenarios for ${netId} in ${elapsedSec}s -> ${outPath}`
    );
  }
}

main();
