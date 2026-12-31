import { growPlant, SOWN } from "./flowers"
import { depthAt, lookFor, paintLand } from "./land"
import { clamp, mix, mulberry } from "./random"
import { paintDisc, paintSky } from "./sky"
import { ALWAYS, FORM, Strokes, type Finish, type Root } from "./strokes"

/* The painting, as a list of brush strokes in the order they are laid down: sky, sun, far trees, meadow,
   flowers. Nothing here is a picture; every dab is placed by these rules. One unit is the hero's height,
   x runs from its centre and y down from its top, so a wider window shows more of the same painting. */

/** Births that mark the strokes of the sun, which sets, and of the moon, which rises (renderer.ts). */
const SUN = -200
const MOON = -300
/** How far the moon climbs from where its strokes are laid. */
export const CLIMB = 0.72

export interface Layout {
  /** Half the hero's width. */
  half: number
  horizon: number
  /** The farthest ground a seed may land on. */
  ground: number
  /** Only the near meadow under plain sky, without a sun or distance. */
  bare?: boolean
  sun: { x: number; y: number; radius: number }
  head: { x: number; y: number; radius: number }
}

export function layoutFor(aspect: number): Layout {
  const half = aspect / 2
  if (aspect < 0.8) {
    const head = {
      x: Math.max(half * 0.2, half - 0.25),
      y: 0.54,
      radius: Math.min(half * 0.8, 0.2),
    }
    return {
      half,
      horizon: 0.68,
      ground: 0.8,
      sun: { x: -half * 0.5, y: 0.618, radius: 0.016 },
      head,
    }
  }
  const head = {
    x: Math.max(half - 0.35, half * 0.56),
    y: 0.41,
    radius: Math.min(0.275, half * 0.35),
  }
  return {
    half,
    horizon: 0.63,
    ground: 0.76,
    sun: { x: head.x - 0.46, y: 0.55, radius: 0.024 },
    head,
  }
}

/** The strip of the same meadow at the foot of every page, with a small dandelion to the right.  */
export const footLayout = (half: number): Layout => ({
  half,
  horizon: 0.68,
  ground: 0.89,
  bare: true,
  sun: { x: 0, y: -1, radius: 0.01 },
  head: { x: Math.max(half - 0.32, half * 0.42), y: 0.862, radius: 0.066 },
})

/** Where the moon stands when it is up. */
export const moonOf = ({ sun, horizon, half }: Layout): Root => ({
  x: sun.x + 0.05,
  y: horizon - (half < 0.4 ? 0.335 : 0.2),
})

export interface Painting {
  strokes: Float32Array
  /** The heads of the near flowers, where a butterfly may sit. */
  perches: Root[]
}

export function paint(layout: Layout): Painting {
  const random = mulberry(7)
  const strokes = new Strokes(random)
  const { sun, bare = false } = layout
  paintSky(strokes, layout, random)
  if (!bare) {
    strokes.birth = SUN
    paintDisc(strokes, sun, 0.93)
    /* The moon waits below the horizon, where the meadow will be painted over it. */
    strokes.birth = MOON
    const moon = moonOf(layout)
    paintDisc(strokes, { x: moon.x, y: moon.y + CLIMB, radius: 0.034 }, 0.97)
    strokes.birth = ALWAYS
  }
  const perches = paintLand(strokes, layout, random)
  return { strokes: new Float32Array(strokes.data), perches }
}

/** A flower a visitor's seed grew into. `birth` is on the hero's clock, or before it for a remembered one. */
export interface Plant extends Root {
  species: number
  seed: number
  birth?: number
}

export function paintPlants(plants: readonly Plant[], layout: Layout): Float32Array {
  const all: number[] = []
  for (const { x, y, species, seed, birth } of [...plants].sort((a, b) => a.y - b.y)) {
    const random = mulberry(seed)
    const strokes = new Strokes(random)
    strokes.birth = birth ?? ALWAYS
    const depth = depthAt(y, layout.horizon)
    const size = mix(0.007, 0.04, depth) * mix(0.85, 1.2, random()) * (layout.bare ? 0.75 : 1)
    const kind = SOWN[species % SOWN.length] ?? "cosmos"
    growPlant(
      strokes,
      { x, y },
      {
        kind,
        size: kind === "spike" ? size * 0.55 : kind === "bell" ? size * 0.7 : size,
        height: size * (layout.bare ? 2 : mix(2.6, 4, random())),
        lean: (random() - 0.5) * 0.3,
        look: lookFor(x, y, layout),
      },
      random,
    )
    for (const value of strokes.data) all.push(value)
  }
  return new Float32Array(all)
}

export const SPECIES = SOWN.length

type Colour = readonly [number, number, number]

/** The tone a colour prints in. */
const printed = ([r, g, b]: Colour): number => {
  const grey = (r * 0.3 + g * 0.59 + b * 0.11) / 255
  const warm = (Math.max(r, g * 0.84) - b * 0.3) / 255
  return clamp(mix(grey * 0.62, warm * 1.12, 0.62))
}

/** Wings, back pair and front pair, in the print's own blues. */
const WINGS: readonly (readonly [Colour, Colour])[] = [
  [
    [206, 224, 234],
    [242, 248, 250],
  ],
  [
    [120, 166, 200],
    [164, 202, 224],
  ],
  [
    [44, 104, 158],
    [82, 144, 194],
  ],
  [
    [16, 52, 98],
    [28, 80, 136],
  ],
]
const WHITE: Colour = [236, 236, 238]
const DOT = { form: FORM.dab }
export const BUTTERFLIES = WINGS.length

/** A butterfly of one `kind`: a few dabs. `open` is how far its wings are spread, 0 to 1. */
export function paintButterfly(
  x: number,
  y: number,
  angle: number,
  open: number,
  kind = 0,
): Float32Array {
  const strokes = new Strokes(mulberry(3))
  strokes.root = { x, y }
  const size = 0.021
  const [back, front] = WINGS[kind % WINGS.length] ?? [WHITE, WHITE]
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const dab = (
    along: number,
    across: number,
    a: number,
    length: number,
    width: number,
    colour: Colour,
    finish: Finish = {},
  ) =>
    strokes.add(
      x + (cos * across - sin * along) * size,
      y + (sin * across + cos * along) * size,
      angle + a,
      length * size,
      width * size,
      printed(colour),
      { loose: 0.01, ...finish },
    )
  /** A wing: a petal whose claw is at the body. `out` and `up` are where its rim is, in wing lengths. */
  const wing = (side: number, out: number, up: number, width: number, colour: Colour, back = 0) => {
    const reach = Math.hypot(out * mix(0.2, 1, open), up)
    dab(
      -up / 2 + back,
      (side * out * mix(0.2, 1, open)) / 2,
      Math.atan2(-up, side * out * mix(0.2, 1, open)),
      reach,
      width * mix(0.42, 1, open),
      colour,
      { form: FORM.petal, veins: 0.7, opacity: 0.94, body: 0.12 },
    )
  }
  for (const side of [-1, 1]) {
    wing(side, 0.82, -0.86, 0.86, back, 0.06)
    wing(side, 1.34, 0.8, 0.98, front)
    const tip = mix(0.2, 1, open) * side
    dab(-0.66, 1.08 * tip, 0.4 * side, 0.3 * Math.abs(tip) + 0.05, 0.17, [52, 56, 66], DOT)
    dab(-0.42, 0.72 * tip, 0, 0.13 * Math.abs(tip) + 0.04, 0.12, [60, 62, 72], DOT)
  }
  const body: Colour = [44, 42, 50]
  dab(0.06, 0, Math.PI / 2, 1.15, 0.17, body, { form: FORM.leaf })
  dab(-0.86, -0.17, -Math.PI / 2 - 0.38, 0.62, 0.05, body, { form: FORM.stem, bend: 0.08 })
  dab(-0.86, 0.17, -Math.PI / 2 + 0.38, 0.62, 0.05, body, { form: FORM.stem, bend: -0.08 })
  return new Float32Array(strokes.data)
}
