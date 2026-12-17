import {
  DH_FLOOR,
  HW_DIAMETER_EXPONENT,
  HW_EXPONENT,
  HW_RESISTANCE_COEFF,
} from './constants';

const INV_N = 1 / HW_EXPONENT;

/**
 * Hazen-Williams pipe resistance (SI): r = 10.67 * L / (C^1.852 * D^4.87).
 */
export function resistance(length: number, diameter: number, C: number): number {
  return (
    (HW_RESISTANCE_COEFF * length) /
    (Math.pow(C, HW_EXPONENT) * Math.pow(diameter, HW_DIAMETER_EXPONENT))
  );
}

/**
 * Signed pipe flow from a to b (m^3/s): Q = sign(dH) * (|dH| / r)^(1/n).
 */
export function pipeFlow(dH: number, r: number): number {
  if (dH === 0) return 0;
  return Math.sign(dH) * Math.pow(Math.abs(dH) / r, INV_N);
}

/**
 * Derivative dQ/d(dH) with |dH| floored at 1e-6 m.
 */
export function conductance(dH: number, r: number): number {
  return (
    INV_N *
    Math.pow(r, -INV_N) *
    Math.pow(Math.max(Math.abs(dH), DH_FLOOR), INV_N - 1)
  );
}
