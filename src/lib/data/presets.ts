import type { Network, ScenarioState } from '../hydraulics/types';
import ward7Json from './networks/ward7.json';
import silentNightJson from './networks/silent-night.json';
import summerSurgeJson from './networks/summer-surge.json';

export interface Preset {
  id: string;
  label: string;
  networkId: string;
  state: ScenarioState;
  expectedAction: string;
}

export const NETWORKS: Record<string, Network> = {
  ward7: ward7Json as Network,
  'silent-night': silentNightJson as Network,
  'summer-surge': summerSurgeJson as Network,
};

export const PRESETS: Preset[] = [
  {
    id: 'ward7',
    label: 'Ward 7 Morning Low Pressure',
    networkId: 'ward7',
    state: {
      demandMultiplier: 1.0,
      cScale: 1.0,
      pumpBoost: 0,
      valveOverrides: { P2: false },
      leaks: {},
    },
    expectedAction: 'Open bypass pipe P29 (or reopen main pipe P2) to restore tail-end pressures above 10 m.',
  },
  {
    id: 'silent-night',
    label: 'Silent Night Leak',
    networkId: 'silent-night',
    state: {
      demandMultiplier: 0.7,
      cScale: 1.0,
      pumpBoost: 0,
      valveOverrides: {},
      leaks: { J12: 2.4 },
    },
    expectedAction: 'Read virtual pressure loggers and run the Leak Localizer to pinpoint the 2.4 m³/h leak at J12.',
  },
  {
    id: 'summer-surge',
    label: 'Summer Demand Surge',
    networkId: 'summer-surge',
    state: {
      demandMultiplier: 1.8,
      cScale: 1.0,
      pumpBoost: 0,
      valveOverrides: {},
      leaks: {},
    },
    expectedAction: 'Increase Pump Boost to approximately 12 m to lift the high-elevation eastern zone above 10 m.',
  },
];

export function getPreset(id: string): Preset {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0];
}
