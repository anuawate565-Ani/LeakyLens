import fs from 'fs';
import { solveNetwork } from '../src/lib/hydraulics/solver';
import type { Network, ScenarioState } from '../src/lib/hydraulics/types';

function main() {
  const raw = fs.readFileSync(0, 'utf-8');
  const parsed = JSON.parse(raw) as
    | Network
    | { network: Network; state?: ScenarioState };

  const network: Network =
    'network' in parsed ? parsed.network : parsed;
  const state: ScenarioState =
    'network' in parsed && parsed.state
      ? parsed.state
      : {
          demandMultiplier: 1.0,
          cScale: 1.0,
          pumpBoost: 0,
          valveOverrides: {},
          leaks: {},
        };

  const result = solveNetwork(network, state);
  const heads: Record<string, number> = {};
  for (const node of network.nodes) {
    if (node.type === 'junction') {
      heads[node.id] = result.nodes[node.id].head;
    }
  }

  process.stdout.write(
    JSON.stringify({
      converged: result.converged,
      iterations: result.iterations,
      maxResidual: result.maxResidual,
      massBalanceError: result.massBalanceError,
      heads,
    })
  );
}

main();
