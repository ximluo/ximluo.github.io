/* Seeded randomness, so the same painting is painted on every visit. */

export type Random = () => number

export function mulberry(seed: number): Random {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const lattice = (x: number, y: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export const clamp = (x: number, low = 0, high = 1): number => Math.min(Math.max(x, low), high)
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Smooth value noise, 0 to 1. */
export function noise(x: number, y: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const u = smooth(0, 1, x - i)
  const v = smooth(0, 1, y - j)
  return mix(
    mix(lattice(i, j), lattice(i + 1, j), u),
    mix(lattice(i, j + 1), lattice(i + 1, j + 1), u),
    v,
  )
}

export const cloud = (x: number, y: number): number =>
  noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1 + 3) * 0.3 + noise(x * 4.3, y * 4.3 + 11) * 0.15
