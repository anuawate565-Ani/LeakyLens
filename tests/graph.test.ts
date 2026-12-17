import { describe, expect, it } from 'vitest';
import { reachableFromReservoirs } from '@/lib/hydraulics/graph';
import type { Network, ScenarioState } from '@/lib/hydraulics/types';
import { NETWORKS } from '@/lib/data/presets';

const BASE_STATE: ScenarioState = {
  demandMultiplier: 1.0,
  cScale: 1.0,
  pumpBoost: 0,
  valveOverrides: {},
  leaks: {},
};

describe('reachableFromReservoirs & network topology', () => {
  it('reaches all junctions under base open status for all networks', () => {
    for (const net of Object.values(NETWORKS)) {
      const reachable = reachableFromReservoirs(net, BASE_STATE);
      for (const node of net.nodes) {
        expect(reachable.has(node.id)).toBe(true);
      }
    }
  });

  it('satisfies network structural requirements for all three JSON networks', () => {
    for (const net of Object.values(NETWORKS)) {
      expect(net.synthetic).toBe(true);
      const junctions = net.nodes.filter((n) => n.type === 'junction');
      const reservoirs = net.nodes.filter((n) => n.type === 'reservoir');
      expect(junctions.length).toBeGreaterThanOrEqual(15);
      expect(junctions.length).toBeLessThanOrEqual(25);
      expect(reservoirs.length).toBeGreaterThanOrEqual(1);
      expect(reservoirs.length).toBeLessThanOrEqual(2);
      expect(net.sensors).toHaveLength(6);

      const junctionIds = new Set(junctions.map((j) => j.id));
      for (const s of net.sensors) {
        expect(junctionIds.has(s)).toBe(true);
      }

      const degree = new Map<string, number>();
      for (const n of net.nodes) {
        expect(n.x).toBeGreaterThanOrEqual(0);
        expect(n.x).toBeLessThanOrEqual(1000);
        expect(n.y).toBeGreaterThanOrEqual(0);
        expect(n.y).toBeLessThanOrEqual(700);
        degree.set(n.id, 0);
      }
      for (const p of net.pipes) {
        degree.set(p.from, (degree.get(p.from) ?? 0) + 1);
        degree.set(p.to, (degree.get(p.to) ?? 0) + 1);
      }
      for (const j of junctions) {
        expect(degree.get(j.id)!).toBeGreaterThanOrEqual(2);
      }
    }

    const summerHill = NETWORKS['summer-surge'].nodes.filter(
      (n) => n.type === 'junction' && n.elevation >= 30 && n.elevation <= 40
    );
    expect(summerHill.length).toBeGreaterThanOrEqual(4);
  });

  it('excludes isolated junctions when all incident pipes are closed', () => {
    const ward7 = NETWORKS.ward7;
    const state: ScenarioState = {
      ...BASE_STATE,
      valveOverrides: { P25: false, P26: false },
    };
    const reachable = reachableFromReservoirs(ward7, state);
    expect(reachable.has('J17')).toBe(false);
    expect(reachable.has('J5')).toBe(true);
    expect(reachable.has('J6')).toBe(true);
  });

  it('supports multi-source BFS when one reservoir feed is closed in silent-night', () => {
    const silent = NETWORKS['silent-night'];
    const state: ScenarioState = {
      ...BASE_STATE,
      valveOverrides: { P1: false }, // shut off R1 -> J1
    };
    const reachable = reachableFromReservoirs(silent, state);
    for (const node of silent.nodes) {
      if (node.id === 'R1') {
        expect(reachable.has('R1')).toBe(true);
      } else {
        expect(reachable.has(node.id)).toBe(true);
      }
    }
  });

  it('isolates all junctions when reservoir feeders are closed', () => {
    const simple: Network = {
      id: 'simple',
      name: 'Simple',
      description: 'test',
      synthetic: true,
      minPressure: 10,
      sensors: ['J1', 'J1', 'J1', 'J1', 'J1', 'J1'],
      nodes: [
        { id: 'R1', type: 'reservoir', x: 0, y: 0, elevation: 0, baseDemand: 0, baseHead: 50 },
        { id: 'J1', type: 'junction', x: 100, y: 0, elevation: 10, baseDemand: 0.01 },
      ],
      pipes: [
        { id: 'P1', from: 'R1', to: 'J1', length: 500, diameter: 0.15, roughness: 110, open: true },
      ],
    };
    const reachable = reachableFromReservoirs(simple, {
      ...BASE_STATE,
      valveOverrides: { P1: false },
    });
    expect(reachable.has('R1')).toBe(true);
    expect(reachable.has('J1')).toBe(false);
  });
});
