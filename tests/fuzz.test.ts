import { describe, expect, it } from 'vitest';
import { solveNetwork } from '@/lib/hydraulics/solver';
import { massBalance } from '@/lib/hydraulics/verify';
import type { ScenarioState } from '@/lib/hydraulics/types';
import { NETWORKS } from '@/lib/data/presets';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Solver fuzz suite (1000 seeded scenarios)', () => {
  it('converges with zero throws, zero NaNs, and mass balance < 1e-9 across 1000 scenarios', () => {
    const rng = mulberry32(20261217);
    const networkList = Object.values(NETWORKS);

    for (let trial = 0; trial < 1000; trial++) {
      const net = networkList[trial % networkList.length];
      const junctions = net.nodes.filter((n) => n.type === 'junction');

      const valveOverrides: Record<string, boolean> = {};
      for (const pipe of net.pipes) {
        const r = rng();
        if (r < 0.15) {
          valveOverrides[pipe.id] = false;
        } else if (r > 0.92) {
          valveOverrides[pipe.id] = true;
        }
      }

      const leaks: Record<string, number> = {};
      const leakCount = Math.floor(rng() * 4);
      for (let k = 0; k < leakCount; k++) {
        const j = junctions[Math.floor(rng() * junctions.length)];
        leaks[j.id] = rng() * 10;
      }

      const state: ScenarioState = {
        demandMultiplier: 0.5 + rng() * 1.5,
        cScale: 0.5 + rng() * 0.5,
        pumpBoost: rng() * 20,
        valveOverrides,
        leaks,
      };

      const res = solveNetwork(net, state);
      expect(res.converged, `Trial ${trial} (${net.id}) failed to converge`).toBe(true);
      expect(massBalance(res)).toBeLessThan(1e-9);
      expect(Number.isFinite(res.maxResidual)).toBe(true);
      expect(Number.isFinite(res.totalDemandServed)).toBe(true);
      expect(Number.isFinite(res.totalLeak)).toBe(true);
      expect(Number.isFinite(res.reservoirOutflow)).toBe(true);

      for (const node of Object.values(res.nodes)) {
        expect(Number.isFinite(node.head)).toBe(true);
        expect(Number.isFinite(node.pressure)).toBe(true);
        expect(Number.isFinite(node.demand)).toBe(true);
        expect(Number.isFinite(node.leakFlow)).toBe(true);
      }

      for (const pipe of Object.values(res.pipes)) {
        expect(Number.isFinite(pipe.flow)).toBe(true);
        expect(Number.isFinite(pipe.velocity)).toBe(true);
        expect(Number.isFinite(pipe.headloss)).toBe(true);
      }
    }
  });
});
