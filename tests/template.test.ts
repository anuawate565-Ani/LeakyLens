import { describe, expect, it } from 'vitest';
import { guardBrief } from '@/lib/brief/guard';
import { buildPayload } from '@/lib/brief/payload';
import { templateBrief } from '@/lib/brief/template';
import { localizeLeak } from '@/lib/hydraulics/leak';
import { gaussian, mulberry32 } from '@/lib/hydraulics/numeric';
import { solveNetwork } from '@/lib/hydraulics/solver';
import { NETWORKS, PRESETS } from '@/lib/data/presets';

describe('templateBrief & buildPayload', () => {
  it('passes guardBrief for all three presets with and without localization', () => {
    const rng = mulberry32(12345);

    for (const preset of PRESETS) {
      const net = NETWORKS[preset.networkId];
      const solve = solveNetwork(net, preset.state);

      // Without localization
      const payloadNoLoc = buildPayload(net, preset.state, solve);
      const textNoLoc = templateBrief(payloadNoLoc);
      const guardNoLoc = guardBrief(textNoLoc, payloadNoLoc);
      expect(guardNoLoc.ok, `${preset.id} (no loc) unmatched: ${guardNoLoc.unmatched}`).toBe(true);

      // With localization
      const observed: Record<string, number> = {};
      for (const s of net.sensors) {
        observed[s] = solve.nodes[s].pressure + gaussian(rng, 0.1);
      }
      const loc = localizeLeak(net, preset.state, observed, { sigma: 0.1 });
      const payloadLoc = buildPayload(net, preset.state, solve, loc);
      const textLoc = templateBrief(payloadLoc);
      const guardLoc = guardBrief(textLoc, payloadLoc);
      expect(guardLoc.ok, `${preset.id} (with loc) unmatched: ${guardLoc.unmatched}`).toBe(true);
    }
  });

  it('computes recommendedPumpBoostM deterministically and passes guardBrief on isolated-node scenarios', () => {
    const ward7 = NETWORKS.ward7;
    const state = {
      demandMultiplier: 1.0,
      cScale: 1.0,
      pumpBoost: 0,
      valveOverrides: { P2: false, P25: false, P26: false },
      leaks: {},
    };
    const solve = solveNetwork(ward7, state);
    const payload = buildPayload(ward7, state, solve);

    expect(payload.isolatedNodes).toContain('J17');
    expect(payload.recommendedPumpBoostM).not.toBeNull();

    const text = templateBrief(payload);
    expect(text).toContain('J17');
    expect(text).toContain('P2');
    expect(guardBrief(text, payload).ok).toBe(true);
  });
});
