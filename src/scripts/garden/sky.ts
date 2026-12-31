import type { Layout } from "./painting"
import { FORM, type Strokes } from "./strokes"
import { mix, noise, smooth, type Random } from "./random"

/* The sky is the quiet part of the picture: a wash that pales toward the horizon, laid with the widest and
   softest strokes, and a few wisps of high cloud drawn out along the wind, away from the name. */

/** The tone of the mist that everything far away sinks into. */
export const MIST = 0.46

export function skyTone(x: number, y: number, { horizon, sun, bare }: Layout): number {
  if (bare) return mix(0.3, 0.17, smooth(0.66, 0.86, y))
  const v = y / horizon
  const wash = mix(0.05, 0.2, smooth(0.05, 0.8, v)) + smooth(0.52, 1.02, v) * 0.2
  const glow = Math.exp(-Math.hypot((x - sun.x) * 0.62, (y - sun.y) * 1.7) * 6.5) * 0.26
  return wash + glow + (noise(x * 1.3 + 3, y * 2.1) - 0.5) * 0.03 * smooth(0.1, 0.5, v)
}

export function paintSky(strokes: Strokes, layout: Layout, random: Random): void {
  const { half, horizon, head, bare = false } = layout
  const top = bare ? 0.62 : -0.06
  const foot = bare ? 1.04 : horizon + 0.06

  for (let y = top; y < foot; y += 0.014)
    strokes.add(0, y, 0, half * 2 + 0.6, 0.075, skyTone(half * 3, y, layout), {
      soft: 1,
      veins: 0,
      loose: 0,
    })
  const lay = (step: number, length: number, width: number, opacity: number, veins: number) => {
    for (let y = top; y < foot; y += step * 0.5)
      for (let x = -half - 0.1; x < half + 0.1; x += step) {
        const px = x + (random() - 0.5) * step
        const py = y + (random() - 0.5) * step
        strokes.add(
          px,
          py,
          -0.1 + (noise(px * 0.9 + 3, py * 1.6) - 0.5) * 0.7 + (random() - 0.5) * 0.12,
          length * mix(0.7, 1.3, random()),
          width * mix(0.7, 1.3, random()),
          skyTone(px, py, layout),
          { soft: 1, veins, opacity, loose: 0.008, bend: (random() - 0.5) * 0.16 },
        )
      }
  }
  lay(0.09, 0.34, 0.12, 0.5, 0)
  lay(0.06, 0.3, 0.05, 0.4, 0.16)
  if (bare) return

  /* Each wisp is a bundle of hairs that follow one bent line and thin out along it. */
  const wide = half > 0.4
  const wisps = wide
    ? [
        {
          x: head.x + 0.02,
          y: 0.36,
          reach: 0.62,
          turn: -0.2,
          spread: 0.026,
          count: 54,
          show: 0.17,
        },
        { x: head.x - 0.3, y: 0.44, reach: 0.72, turn: -0.13, spread: 0.032, count: 74, show: 0.2 },
        {
          x: head.x + 0.28,
          y: 0.52,
          reach: 0.5,
          turn: -0.09,
          spread: 0.018,
          count: 46,
          show: 0.24,
        },
        { x: -half * 0.62, y: 0.6, reach: 0.66, turn: -0.05, spread: 0.016, count: 44, show: 0.18 },
      ]
    : [
        { x: half * 0.3, y: 0.47, reach: 0.44, turn: -0.2, spread: 0.02, count: 44, show: 0.2 },
        { x: -half * 0.4, y: 0.53, reach: 0.4, turn: -0.1, spread: 0.016, count: 40, show: 0.24 },
      ]
  for (const { x, y, reach, turn, spread, count, show } of wisps)
    for (let i = 0; i < count; i++) {
      const t = random() * 2 - 1
      const across = (random() + random() + random() - 1.5) * spread * mix(1.5, 0.5, Math.abs(t))
      const angle = turn + t * 0.16 + (random() - 0.5) * 0.07
      strokes.add(
        x + Math.cos(turn) * t * reach * 0.5 - Math.sin(turn) * across,
        y + Math.sin(turn) * t * reach * 0.5 + Math.cos(turn) * across - t * t * 0.02,
        angle,
        reach * mix(0.16, 0.5, random()),
        spread * mix(0.12, 0.62, random() * random()),
        mix(0.46, 0.66, random()),
        {
          soft: 1,
          veins: 0.5,
          opacity: show * mix(0.35, 1, random()) * (1 - t * t * 0.7),
          bend: (random() - 0.5) * 0.1,
        },
      )
    }
}

/** A pale disc with a soft rim, laid in rings from the outside in. */
export function paintDisc(
  strokes: Strokes,
  { x, y, radius }: { x: number; y: number; radius: number },
  tone: number,
): void {
  for (const [size, soft, opacity] of [
    [1.12, 0.5, 0.5],
    [1, 0.16, 1],
  ] as const)
    strokes.add(x, y, 0.3, radius * 2 * size, radius * 2 * size, tone, {
      form: FORM.dab,
      soft,
      opacity,
      veins: 0.05,
      loose: 0,
    })
}
