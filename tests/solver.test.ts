import { describe, expect, it } from 'vitest';
import { resistance } from '@/lib/hydraulics/conductance';
import { solveNetwork } from '@/lib/hydraulics/solver';
import { massBalance } from '@/lib/hydraulics/verify';
import type { Network, ScenarioState } from '@/lib/hydraulics/types';
import { getPreset, NETWORKS, PRESETS } from '@/lib/data/presets';

const BASE_STATE: ScenarioState = {
  demandMultiplier: 1.0,
  cScale: 1.0,
  pumpBoost: 0,
  valveOverrides: {},
  leaks: {},
};

describe('Hydraulic Newton-Raphson solver', () => {
  it('matches analytic head 50 - r * Q^n within 1e-8 m on a single-pipe network', () => {
    const Q = 0.01;
    const L = 500;
    const D = 0.15;
    const C = 110;
    const r = resistance(L, D, C);
    const expectedHead = 50 - r * Math.pow(Q, 1.852);

    const net: Network = {
      id: 'single-pipe',
      name: 'Single Pipe',
      description: 'Analytic test',
      synthetic: true,
      minPressure: 10,
      sensors: ['J1', 'J1', 'J1', 'J1', 'J1', 'J1'],
      nodes: [
        { id: 'R1', type: 'reservoir', x: 100, y: 100, elevation: 10, baseDemand: 0, baseHead: 50 },
        { id: 'J1', type: 'junction', x: 300, y: 100, elevation: 15, baseDemand: Q },
      ],
      pipes: [
        { id: 'P1', from: 'R1', to: 'J1', length: L, diameter: D, roughness: C, open: true },
      ],
    };

    const result = solveNetwork(net, BASE_STATE);
    expect(result.converged).toBe(true);
    expect(Math.abs(result.nodes.J1.head - expectedHead)).toBeLessThan(1e-8);
    expect(result.pipes.P1.flow).toBeCloseTo(Q, 10);
    expect(massBalance(result)).toBeLessThan(1e-12);
  });

  it('achieves mass balance < 1e-9 m3/s on all three presets', () => {
    for (const preset of PRESETS) {
      const net = NETWORKS[preset.networkId];
      const result = solveNetwork(net, preset.state);
      expect(result.converged).toBe(true);
      expect(result.massBalanceError).toBeLessThan(1e-9);
      expect(massBalance(result)).toBeLessThan(1e-9);
    }
  });

  it('handles isolated junctions cleanly without NaN or singularity', () => {
    const singleNet: Network = {
      id: 'iso-test',
      name: 'Isolation Test',
      description: 'Single junction isolation',
      synthetic: true,
      minPressure: 10,
      sensors: ['J1', 'J1', 'J1', 'J1', 'J1', 'J1'],
      nodes: [
        { id: 'R1', type: 'reservoir', x: 100, y: 100, elevation: 10, baseDemand: 0, baseHead: 50 },
        { id: 'J1', type: 'junction', x: 300, y: 100, elevation: 22, baseDemand: 0.005 },
      ],
      pipes: [
        { id: 'P1', from: 'R1', to: 'J1', length: 300, diameter: 0.15, roughness: 110, open: true },
      ],
    };

    const singleRes = solveNetwork(singleNet, {
      ...BASE_STATE,
      valveOverrides: { P1: false },
    });
    expect(singleRes.converged).toBe(true);
    expect(singleRes.nodes.J1.isolated).toBe(true);
    expect(singleRes.nodes.J1.pressure).toBe(0);
    expect(singleRes.nodes.J1.head).toBe(22);
    expect(singleRes.nodes.J1.demand).toBe(0);
    expect(singleRes.nodes.J1.warning).toBe('Supply Cut Off');
    expect(singleRes.pipes.P1.flow).toBe(0);
    expect(Number.isNaN(singleRes.massBalanceError)).toBe(false);

    // Also isolate J17 in ward7 by closing its two incident pipes
    const ward7Res = solveNetwork(NETWORKS.ward7, {
      ...BASE_STATE,
      valveOverrides: { P25: false, P26: false },
    });
    expect(ward7Res.converged).toBe(true);
    expect(ward7Res.nodes.J17.isolated).toBe(true);
    expect(ward7Res.nodes.J17.pressure).toBe(0);
    expect(ward7Res.nodes.J17.warning).toBe('Supply Cut Off');
    expect(ward7Res.isolatedNodes).toEqual(['J17']);
    expect(ward7Res.massBalanceError).toBeLessThan(1e-9);
  });

  it('produces expected hydraulic behavior for Ward 7 Morning Low Pressure preset', () => {
    const preset = getPreset('ward7');
    const net = NETWORKS[preset.networkId];
    const res = solveNetwork(net, preset.state);

    expect(res.converged).toBe(true);
    expect(res.isolatedNodes).toHaveLength(0);
    expect(res.lowPressureNodes.length).toBeGreaterThan(0);

    // Opening bypass pipe P29 fixes low pressure even while P2 stays closed
    const bypassFix = solveNetwork(net, {
      ...preset.state,
      valveOverrides: { ...preset.state.valveOverrides, P29: true },
    });
    expect(bypassFix.converged).toBe(true);
    expect(bypassFix.lowPressureNodes).toHaveLength(0);

    // Reopening main pipe P2 also fixes low pressure
    const mainReopen = solveNetwork(net, {
      ...preset.state,
      valveOverrides: {},
    });
    expect(mainReopen.converged).toBe(true);
    expect(mainReopen.lowPressureNodes).toHaveLength(0);
  });

  it('produces expected hydraulic behavior for Silent Night Leak preset', () => {
    const preset = getPreset('silent-night');
    const net = NETWORKS[preset.networkId];
    const res = solveNetwork(net, preset.state);

    expect(res.converged).toBe(true);
    expect(res.isolatedNodes).toHaveLength(0);
    expect(res.lowPressureNodes).toHaveLength(0);
    expect(res.totalLeak).toBeGreaterThan(0);
    expect(res.nonRevenueWaterM3d).toBeGreaterThan(40);
  });

  it('produces expected hydraulic behavior for Summer Demand Surge preset', () => {
    const preset = getPreset('summer-surge');
    const net = NETWORKS[preset.networkId];

    // Baseline demand 1.0x should have no low-pressure nodes
    const baseline = solveNetwork(net, BASE_STATE);
    expect(baseline.converged).toBe(true);
    expect(baseline.lowPressureNodes).toHaveLength(0);

    // Surge 1.8x causes hill zone to fall below minPressure
    const surge = solveNetwork(net, preset.state);
    expect(surge.converged).toBe(true);
    expect(surge.lowPressureNodes.length).toBeGreaterThan(0);

    // Pump boost of 12 m restores all nodes above minPressure
    const boosted = solveNetwork(net, {
      ...preset.state,
      pumpBoost: 12,
    });
    expect(boosted.converged).toBe(true);
    expect(boosted.lowPressureNodes).toHaveLength(0);
  });
});
