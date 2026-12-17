import { describe, expect, it } from 'vitest';
import { NETWORKS } from '@/lib/data/presets';
import { localizeLeak } from '@/lib/hydraulics/leak';
import { gaussian, mulberry32 } from '@/lib/hydraulics/numeric';
import { solveNetwork } from '@/lib/hydraulics/solver';
import type { ScenarioState } from '@/lib/hydraulics/types';
import { predictSurrogate, SURROGATE_MODELS } from '@/lib/surrogate/mlp';

describe('PyTorch surrogate MLP & hybrid localizer', () => {
  it('produces valid probability distributions summing to 1 across all networks', () => {
    for (const [netId, model] of Object.entries(SURROGATE_MODELS)) {
      const net = NETWORKS[netId];
      const baseSolve = solveNetwork(net, {
        demandMultiplier: 1.0,
        cScale: 1.0,
        pumpBoost: 0,
        valveOverrides: {},
        leaks: {},
      });
      const obs: Record<string, number> = {};
      for (const s of model.sensorIds) {
        obs[s] = baseSolve.nodes[s].pressure;
      }

      const pred = predictSurrogate(model, obs);
      const sum = Object.values(pred.probabilities).reduce((a, b) => a + b, 0);
      expect(sum).toBeCloseTo(1, 6);
      for (const p of Object.values(pred.probabilities)) {
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(1);
      }
      expect(pred.ranked[0].probability).toBeGreaterThanOrEqual(
        pred.ranked[pred.ranked.length - 1].probability
      );
    }
  });

  it('matches physics-only top-1 on at least 80% of seeded trials in hybrid mode', () => {
    const ward7 = NETWORKS.ward7;
    const junctions = ward7.nodes.filter((n) => n.type === 'junction');
    const rng = mulberry32(778899);
    const sigma = 0.1;
    const trials = 80;
    let matches = 0;

    for (let i = 0; i < trials; i++) {
      const target = junctions[Math.floor(rng() * junctions.length)];
      const rate = 1.0 + rng() * 7.0;
      const state: ScenarioState = {
        demandMultiplier: 1.0,
        cScale: 1.0,
        pumpBoost: 0,
        valveOverrides: {},
        leaks: { [target.id]: rate },
      };

      const sim = solveNetwork(ward7, state);
      const observed: Record<string, number> = {};
      for (const s of ward7.sensors) {
        observed[s] = sim.nodes[s].pressure + gaussian(rng, sigma);
      }

      const baseQuery: ScenarioState = {
        demandMultiplier: 1.0,
        cScale: 1.0,
        pumpBoost: 0,
        valveOverrides: {},
        leaks: {},
      };

      const phys = localizeLeak(ward7, baseQuery, observed, {
        sigma,
        method: 'physics',
      });
      const hyb = localizeLeak(ward7, baseQuery, observed, {
        sigma,
        method: 'hybrid',
      });

      expect(hyb.method).toBe('hybrid');
      expect(hyb.candidates.length).toBeLessThanOrEqual(5);
      if (hyb.candidates[0]?.nodeId === phys.candidates[0]?.nodeId) {
        matches++;
      }
    }

    const matchRate = matches / trials;
    console.info(
      `Hybrid vs Physics top-1 agreement on ward7: ${(matchRate * 100).toFixed(1)}% (${matches}/${trials})`
    );
    expect(matchRate).toBeGreaterThanOrEqual(0.8);
  }, 60000);
});
