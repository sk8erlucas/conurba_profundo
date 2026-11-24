export type RNG = () => number;

/** PRNG con semilla: el barrio sale igual cada vez que se carga. */
export function mulberry32(seed: number): RNG {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const range = (r: RNG, a: number, b: number) => a + (b - a) * r();
export const pick = <T>(r: RNG, arr: readonly T[]): T => arr[Math.floor(r() * arr.length)];
export const chance = (r: RNG, p: number) => r() < p;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => t * t * (3 - 2 * t);
