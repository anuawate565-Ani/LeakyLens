import { describe, expect, it } from 'vitest';
import { guardBrief } from '@/lib/brief/guard';
import type { BriefPayload } from '@/lib/hydraulics/types';

const SAMPLE_PAYLOAD: BriefPayload = {
  networkName: 'Ward 7 Distribution Zone',
  minPressure: 10,
  pumpBoostM: 0,
  demandMultiplier: 1,
  closedValves: ['P2', 'P29'],
  lowPressureNodes: [
    { id: 'J17', pressure: 7.42 },
    { id: 'J6', pressure: 8.15 },
  ],
  isolatedNodes: ['J18'],
  nonRevenueWaterM3d: 57.6,
  topLeakCandidates: [{ nodeId: 'J12', rateM3h: 2.41, probabilityPct: 92 }],
  solverConverged: true,
  massBalanceErrorM3s: 1.2e-12,
  recommendedPumpBoostM: 5,
};

describe('guardBrief', () => {
  it('accepts valid numbers rounded to 0, 1, or 2 decimals and ignores IDs, list markers, and networkName', () => {
    const text = [
      'Ward 7 Distribution Zone is experiencing low pressure at J17 (7.4 m, exact 7.42 m) and J6 (8.2 m) with closed valves P2, P29 and isolated node J18.',
      '1. Reopen P2 or P29 to restore pressures toward 10 m.',
      '2. Increase pump boost from 0.0 m to 5 m.',
      '3. Dispatch crew to J12 for a 2.4 m³/h leak (92% confidence; 58 m³/day NRW).',
      'Confidence: solver converged at 1.0x demand.',
    ].join('\n');

    const res = guardBrief(text, SAMPLE_PAYLOAD);
    expect(res.ok).toBe(true);
    expect(res.unmatched).toEqual([]);
  });

  it('rejects invented numbers not present in payload', () => {
    const text = [
      'Ward 7 Distribution Zone has low pressure at J17 (7.42 m).',
      '1. Increase pump boost to 14 m to fix the deficit.',
      '2. Dispatch 3 crews within 24 hours.',
    ].join('\n');

    const res = guardBrief(text, SAMPLE_PAYLOAD);
    expect(res.ok).toBe(false);
    expect(res.unmatched).toContain('14');
    expect(res.unmatched).toContain('3');
    expect(res.unmatched).toContain('24');
  });

  it('strips networkName case-insensitively without stripping standalone unmatched numbers', () => {
    const p: BriefPayload = {
      ...SAMPLE_PAYLOAD,
      networkName: 'Ward 7',
    };
    const okText = 'ward 7 has 0.0 m pump boost and 10 m threshold.';
    expect(guardBrief(okText, p).ok).toBe(true);

    const badText = 'ward 7 has 77 m threshold.';
    const res = guardBrief(badText, p);
    expect(res.ok).toBe(false);
    expect(res.unmatched).toEqual(['77']);
  });
});
