import { describe, expect, it } from 'vitest';
import { conductance, pipeFlow, resistance } from '@/lib/hydraulics/conductance';

describe('Hazen-Williams resistance, flow, and conductance', () => {
  it('computes resistance using 10.67 * L / (C^1.852 * D^4.87)', () => {
    const L = 400;
    const D = 0.15;
    const C = 110;
    const expected = (10.67 * L) / (Math.pow(C, 1.852) * Math.pow(D, 4.87));
    expect(resistance(L, D, C)).toBeCloseTo(expected, 12);
  });

  it('computes signed flow and inverts Hazen-Williams headloss', () => {
    const r = resistance(500, 0.15, 110);
    const dH = 4.25;
    const q = pipeFlow(dH, r);
    expect(q).toBeGreaterThan(0);
    expect(r * Math.pow(q, 1.852)).toBeCloseTo(dH, 10);

    expect(pipeFlow(-dH, r)).toBeCloseTo(-q, 12);
    expect(pipeFlow(0, r)).toBe(0);
  });

  it('computes analytic conductance matching central finite differences', () => {
    const r = resistance(350, 0.125, 105);
    const eps = 1e-6;
    for (const dH of [0.05, 0.5, 2.5, -1.2]) {
      const numDeriv = (pipeFlow(dH + eps, r) - pipeFlow(dH - eps, r)) / (2 * eps);
      const analytic = conductance(dH, r);
      expect(analytic).toBeCloseTo(numDeriv, 5);
    }
  });

  it('floors |dH| at 1e-6 m for conductance near zero headloss', () => {
    const r = resistance(300, 0.1, 100);
    const gZero = conductance(0, r);
    const gTinyPos = conductance(5e-7, r);
    const gTinyNeg = conductance(-5e-7, r);
    const gFloor = conductance(1e-6, r);
    expect(Number.isFinite(gZero)).toBe(true);
    expect(gZero).toBeGreaterThan(0);
    expect(gZero).toBe(gFloor);
    expect(gTinyPos).toBe(gFloor);
    expect(gTinyNeg).toBe(gFloor);
  });
});
