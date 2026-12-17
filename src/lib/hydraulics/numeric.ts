const PHI = (Math.sqrt(5) - 1) / 2;

/**
 * 1D Golden-section minimization of f over [a, b] for a fixed iteration count.
 */
export function goldenSection(
  f: (x: number) => number,
  a: number,
  b: number,
  iters: number
): { x: number; fx: number } {
  let lo = a;
  let hi = b;
  let x1 = hi - PHI * (hi - lo);
  let x2 = lo + PHI * (hi - lo);
  let f1 = f(x1);
  let f2 = f(x2);

  for (let i = 0; i < iters; i++) {
    if (f1 < f2) {
      hi = x2;
      x2 = x1;
      f2 = f1;
      x1 = hi - PHI * (hi - lo);
      f1 = f(x1);
    } else {
      lo = x1;
      x1 = x2;
      f1 = f2;
      x2 = lo + PHI * (hi - lo);
      f2 = f(x2);
    }
  }

  return f1 <= f2 ? { x: x1, fx: f1 } : { x: x2, fx: f2 };
}

/**
 * Deterministic 32-bit PRNG (Mulberry32).
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Box-Muller zero-mean Gaussian sample with standard deviation sigma.
 */
export function gaussian(rng: () => number, sigma: number): number {
  let u1 = rng();
  while (u1 <= 1e-12) {
    u1 = rng();
  }
  const u2 = rng();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return z * sigma;
}
