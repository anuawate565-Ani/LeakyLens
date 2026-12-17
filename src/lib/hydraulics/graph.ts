import type { Network, ScenarioState } from './types';

/**
 * Multi-source BFS starting at all reservoirs, traversing ONLY open pipes.
 */
export function reachableFromReservoirs(
  network: Network,
  state: ScenarioState
): Set<string> {
  const adjacency = new Map<string, string[]>();
  for (const node of network.nodes) {
    adjacency.set(node.id, []);
  }

  for (const pipe of network.pipes) {
    const isOpen = state.valveOverrides[pipe.id] ?? pipe.open;
    if (!isOpen) continue;
    adjacency.get(pipe.from)?.push(pipe.to);
    adjacency.get(pipe.to)?.push(pipe.from);
  }

  const visited = new Set<string>();
  const queue: string[] = [];

  for (const node of network.nodes) {
    if (node.type === 'reservoir') {
      visited.add(node.id);
      queue.push(node.id);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const current = queue[head++];
    const neighbors = adjacency.get(current);
    if (!neighbors) continue;
    for (const next of neighbors) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }

  return visited;
}
