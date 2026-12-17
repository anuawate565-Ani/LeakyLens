import { describe, expect, it } from 'vitest';
import { localizeLeak } from '@/lib/hydraulics/leak';
import { gaussian, mulberry32 } from '@/lib/hydraulics/numeric';
import { solveNetwork } from '@/lib/hydraulics/solver';
import type { ScenarioState } from '@/lib/hydraulics/types';
import { getPreset, NETWORKS } from '@/lib/data/presets';

const BASE_STATE: ScenarioState = {
  demandMultiplier: 1.0,
  cScale: 1.0,
  pumpBoost: 0,
  valveOverrides: {},
  leaks: {},
};

describe('Leak localizer', () => {
  it('achieves >= 0.90 Top-3 recovery across 200 seeded trials on ward7', () => {
    const ward7 = NETWORKS.ward7;
    const junctions = ward7.nodes.filter((n) => n.type === 'junction');
    const rng = mulberry32(424242);
    const sigma = 0.1;

    let top3Hits = 0;
    let totalMs = 0;
    let maxMs = 0;
    const trials = 200;

    for (let i = 0; i < trials; i++) {
      const trueNode = junctions[Math.floor(rng() * junctions.length)];
      const rateM3h = 1 + rng() * 7; // [1, 8] m3/h

      const trueState: ScenarioState = {
        ...BASE_STATE,
        leaks: { [trueNode.id]: rateM3h },
      };
      const sim = solveNetwork(ward7, trueState);
      expect(sim.converged).toBe(true);

      const observed: Record<string, number> = {};
      for (const sensorId of ward7.sensors) {
        observed[sensorId] = sim.nodes[sensorId].pressure + gaussian(rng, sigma);
      }

      const loc = localizeLeak(ward7, BASE_STATE, observed, { sigma });
      totalMs += loc.elapsedMs;
      if (loc.elapsedMs > maxMs) maxMs = loc.elapsedMs;

      const top3 = loc.candidates.slice(0, 3).map((c) => c.nodeId);
      if (top3.includes(trueNode.id)) {
        top3Hits++;
      }
    }

    const recovery = top3Hits / trials;
    const avgMs = totalMs / trials;
    console.info(
      `ward7 Top-3 recovery: ${(recovery * 100).toFixed(1)}% (${top3Hits}/${trials}), avg ${avgMs.toFixed(1)} ms, max ${maxMs.toFixed(1)} ms`
    );

    expect(recovery).toBeGreaterThanOrEqual(0.9);
    expect(avgMs).toBeLessThan(300);
  }, 60000);

  it('recovers the hidden J12 leak in the Silent Night Leak preset in under 300 ms', () => {
    const preset = getPreset('silent-night');
    const net = NETWORKS[preset.networkId];
    const sim = solveNetwork(net, preset.state);
    const rng = mulberry32(9911);
    const sigma = 0.1;

    const observed: Record<string, number> = {};
    for (const sensorId of net.sensors) {
      observed[sensorId] = sim.nodes[sensorId].pressure + gaussian(rng, sigma);
    }

    const loc = localizeLeak(net, preset.state, observed, { sigma });
    expect(loc.candidates.length).toBe(5);
    expect(loc.elapsedMs).toBeLessThan(300);
    const top3 = loc.candidates.slice(0, 3).map((c) => c.nodeId);
    expect(top3).toContain('J12');
    expect(loc.candidates[0].rateM3h).toBeGreaterThan(1.5);
    expect(loc.candidates[0].rateM3h).toBeLessThan(3.5);
  });
});
