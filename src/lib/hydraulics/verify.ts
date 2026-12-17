import type { SolveResult } from './types';

/**
 * Computes network-wide mass balance discrepancy in m^3/s.
 */
export function massBalance(result: SolveResult): number {
  return Math.abs(
    result.reservoirOutflow - result.totalDemandServed - result.totalLeak
  );
}
