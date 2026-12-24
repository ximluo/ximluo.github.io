import { clamp, cloud, mix, mulberry, noise, smooth, type Random } from "./random"

/* The painting, as a list of brush strokes in the order they are laid down: sky, sun, far trees, meadow,
   flowers. Nothing here is a picture; every dab is placed by these rules. One unit is the hero's height,
   x runs from its centre and y down from its top, so a wider window shows more of the same painting. */

type Colour = readonly [number, number, number]

/** Numbers per stroke: centre x, y, angle, length | width, bend, seed, sway | r, g, b | root x, y, birth. */
export const STRIDE = 14
/** The birth of strokes that were always there. */
const ALWAYS = -100
/** Births that mark the strokes of the sun, which sets, and of the moon, which rises (renderer.ts). */
const SUN = -200
const MOON = -300
/** How far the moon climbs from where its strokes are laid. */
export const CLIMB = 0.31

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
    const head = { x: half * 0.16, y: 0.54, radius: Math.min(half * 0.7, 0.17) }
    return {
      half,
      horizon: 0.7,
      ground: 0.8,
      sun: { x: -half * 0.62, y: 0.625, radius: 0.026 },
      head,
    }
  }
  const head = {
    x: Math.max(half - 0.42, half * 0.42),
    y: 0.41,
    radius: Math.min(0.25, half * 0.36),
  }
  return {
    half,
    horizon: 0.68,
    ground: 0.78,
    sun: { x: head.x - 0.45, y: 0.585, radius: 0.042 },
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
  head: { x: Math.max(half - 0.32, half * 0.42), y: 0.825, radius: 0.05 },
})

/** Where the moon stands when it is up. */
export const moonOf = ({ sun, horizon, half }: Layout): Root => ({
  x: sun.x + 0.05,
  y: horizon - (half < 0.4 ? 0.335 : 0.2),
})

export interface Root {
  x: number
  y: number
}

class Strokes {
  readonly data: number[] = []
  root: Root = { x: 0, y: 0 }
  birth = ALWAYS
  private readonly random: Random
  constructor(random: Random) {
    this.random = random
  }
  /** `loose` is how far the paint may stray from the colour asked for. */
  add(
    x: number,
    y: number,
    angle: number,
    length: number,
    width: number,
    colour: Colour,
    { bend = 0, sway = 0, loose = 0.06 } = {},
  ): void {
    const value = (this.random() - 0.5) * 2 * loose
    const warmth = (this.random() - 0.5) * loose
    const [r, g, b] = colour
    this.data.push(x, y, angle, length, width, bend, this.random(), sway)
    this.data.push(
      clamp(r / 255 + value + warmth),
      clamp(g / 255 + value),
      clamp(b / 255 + value - warmth),
    )
    this.data.push(this.root.x, this.root.y, this.birth)
  }
}

const blend = (a: Colour, b: Colour, t: number): Colour => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
]

const ZENITH: Colour = [28, 74, 138]
const AZURE: Colour = [58, 118, 178]
const HAZE: Colour = [160, 196, 212]
const BLUSH: Colour = [244, 196, 178]
const CLOUD: Colour = [236, 236, 238]
const CLOUD_SHADE: Colour = [128, 150, 200]

function skyColour(x: number, y: number, layout: Layout): Colour {
  const { horizon, sun, head, half } = layout
  if (layout.bare) {
    const low = blend(AZURE, HAZE, smooth(0.66, 1, y) * 0.75)
    const mass = smooth(0.52, 0.7, cloud(x * 2.4 + 9, y * 7 + 2))
    return blend(low, CLOUD, mass * 0.3)
  }
  let colour = blend(
    ZENITH,
    AZURE,
    smooth(0, horizon * 0.8, y + (noise(x * 3, y * 3) - 0.5) * 0.25),
  )
  colour = blend(colour, HAZE, smooth(horizon - 0.2, horizon - 0.02, y))
  /* Clouds gather low and to the right, and leave the sky behind the name deep enough to read on. */
  const open = half > 0.4 ? smooth(-half * 0.35, head.x, x) : smooth(0.36, 0.5, y)
  const mass = cloud(x * 2.2 + 4, y * 5.2 + 1)
  const amount = smooth(0.5, 0.66, mass) * mix(0.16, 0.85, open) * smooth(0.04, 0.3, y)
  const lit = smooth(0.0, 0.09, mass - cloud(x * 2.2 + 4.08, y * 5.2 + 1.24) + 0.05)
  colour = blend(colour, blend(CLOUD_SHADE, CLOUD, lit), amount)
  const glow = Math.exp(-Math.hypot((x - sun.x) * 0.55, (y - sun.y) * 1.2) * 11)
  return blend(colour, BLUSH, clamp(glow * 1.15))
}

const FAR_GRASS: Colour = [142, 178, 112]
const GRASS: Colour = [62, 128, 74]
const DEEP_GRASS: Colour = [12, 58, 58]
const LIME: Colour = [176, 196, 74]
const TEAL: Colour = [26, 104, 112]

function grassColour(x: number, y: number, depth: number, random: Random): Colour {
  let colour =
    depth < 0.4
      ? blend(FAR_GRASS, GRASS, depth / 0.4)
      : blend(GRASS, DEEP_GRASS, (depth - 0.4) / 0.6)
  colour = blend(colour, TEAL, smooth(0.48, 0.72, noise(x * 5 + 9, y * 11)) * 0.75)
  return blend(
    colour,
    LIME,
    smooth(0.5, 0.8, noise(x * 6, y * 14 + 5) * 0.7 + random() * 0.3) * 0.8,
  )
}

export const SPECIES = 4

/** A flower whose stem stands at `root`; `size` is its head's radius, and a `low` one keeps a short
    stem. */
function flower(
  strokes: Strokes,
  root: Root,
  size: number,
  species: number,
  random: Random,
  low = false,
): Root {
  strokes.root = root
  const height = size * (low ? mix(1.3, 2.5, random()) : mix(1.8, 4.4, random()))
  const lean = (random() - 0.5) * size * 1.6
  const x = root.x + lean
  const y = root.y - height
  const stem: Colour = [54, 112, 66]
  const angle = Math.atan2(y - root.y, x - root.x)
  strokes.add((x + root.x) / 2, (y + root.y) / 2, angle, height * 1.08, size * 0.13, stem, {
    bend: (random() - 0.5) * 0.12,
    sway: height * 0.5,
  })
  for (const side of [-1, 1]) {
    if (random() < 0.35) continue
    const t = mix(0.15, 0.5, random())
    const rise = mix(0.9, 1.25, random())
    const reach = size * mix(0.8, 1.3, random())
    strokes.add(
      mix(root.x, x, t) + side * Math.cos(rise) * reach * 0.5,
      mix(root.y, y, t) - Math.sin(rise) * reach * 0.5,
      side < 0 ? Math.PI + rise : -rise,
      reach,
      size * 0.2,
      random() < 0.6 ? [30, 92, 76] : [98, 146, 72],
      { bend: side * 0.07, sway: height * t },
    )
  }

  const squash = mix(0.45, 0.95, random())
  const turn = random() * Math.PI
  /** One petal: a stroke pulled from the centre outward, foreshortened as the flower tips toward us. */
  const petal = (a: number, near: number, far: number, width: number, colour: Colour, bend = 0) => {
    const dx = Math.cos(a)
    const dy = Math.sin(a) * squash
    const middle = ((near + far) / 2) * size
    strokes.add(
      x + dx * middle,
      y + dy * middle,
      Math.atan2(dy, dx),
      (far - near) * size * Math.hypot(dx, dy),
      width * size,
      colour,
      { bend, sway: height, loose: 0.07 },
    )
  }
  const ring = (count: number, near: number, far: number, width: number, a: Colour, b: Colour) => {
    for (let i = 0; i < count; i++)
      petal(
        turn + near + ((i + (random() - 0.5) * 0.5) / count) * Math.PI * 2,
        near,
        far * mix(0.86, 1.1, random()),
        width * mix(0.8, 1.15, random()),
        blend(a, b, random()),
        (random() - 0.5) * 0.25,
      )
  }
  if (species === 0) {
    ring(15, 0.12, 1.08, 0.34, [40, 62, 168], [82, 104, 206])
    ring(12, 0.1, 0.8, 0.26, [94, 116, 216], [158, 164, 236])
    ring(9, 0, 0.36, 0.17, [214, 130, 196], [240, 180, 204])
    ring(5, 0, 0.17, 0.13, [96, 70, 150], [236, 214, 160])
  } else if (species === 1) {
    ring(6, 0.02, 1.02, 0.86, [206, 48, 38], [232, 84, 54])
    ring(6, 0.1, 0.88, 0.42, [240, 106, 74], [250, 150, 122])
    ring(5, 0, 0.27, 0.22, [44, 24, 44], [84, 30, 50])
  } else if (species === 2) {
    ring(18, 0.45, 1.02, 0.36, [228, 142, 20], [244, 172, 30])
    ring(14, 0.24, 0.78, 0.32, [248, 184, 36], [252, 206, 58])
    ring(9, 0, 0.46, 0.28, [252, 212, 70], [255, 234, 128])
  } else {
    ring(10, 0.08, 1.05, 0.46, [230, 178, 196], [250, 226, 226])
    ring(8, 0.12, 0.84, 0.24, [252, 242, 236], [255, 250, 244])
    ring(7, 0, 0.24, 0.17, [236, 168, 32], [250, 208, 70])
  }
  return { x, y }
}

/** How near the ground at `y` is: 0 at the horizon, 1 at the bottom of the picture. */
export const depthAt = (y: number, horizon: number): number => clamp((y - horizon) / (1 - horizon))

const flowerSize = (depth: number, random: Random): number =>
  mix(0.008, 0.058, Math.pow(depth, 1.25)) * mix(0.65, 1.25, random())

export interface Painting {
  strokes: Float32Array
  /** The centres of the near flowers, where a butterfly may sit. */
  perches: Root[]
}

export function paint(layout: Layout): Painting {
  const random = mulberry(7)
  const strokes = new Strokes(random)
  const { half, horizon, sun, head } = layout
  const edge = half + 0.08

  /* Each pass is a jittered grid walked in random order, so strokes overlap like laid paint, not tiles. */
  const pass = (
    step: number,
    top: number,
    bottom: number,
    lay: (x: number, y: number) => void,
  ): void => {
    const cells: Root[] = []
    for (let y = top; y < bottom; y += step * 0.62)
      for (let x = -edge; x < edge; x += step)
        cells.push({ x: x + (random() - 0.5) * step, y: y + (random() - 0.5) * step })
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      const swap = cells[i] as Root
      cells[i] = cells[j] as Root
      cells[j] = swap
    }
    for (const { x, y } of cells) lay(x, y)
  }

  /* Strokes follow slow bands of air. */
  const skyAngle = (x: number, y: number) =>
    -0.2 + (noise(x * 1.7 + 3, y * 2.6) - 0.5) * 1.5 + (random() - 0.5) * 0.35
  const { bare = false, ground } = layout
  const skyPasses = [
    [0.05, 0.13, 0.075],
    [0.055, 0.17, 0.05],
    [0.034, 0.1, 0.024],
    [0.034, 0.06, 0.013],
  ] as const
  for (const [step, length, width] of skyPasses)
    pass(step, bare ? 0.22 : -0.04, bare ? 1 : horizon + 0.03, (x, y) => {
      strokes.add(
        x,
        y,
        skyAngle(x, y),
        length * mix(0.7, 1.3, random()),
        width * mix(0.7, 1.3, random()),
        skyColour(x, y, layout),
        { bend: (random() - 0.5) * 0.3, loose: 0.045 },
      )
    })

  strokes.birth = SUN
  for (let i = 0; i < 46 && !bare; i++) {
    const r = Math.sqrt(1 - i / 46) * sun.radius
    const a = i * 2.4
    strokes.add(
      sun.x + Math.cos(a) * r * 0.8,
      sun.y + Math.sin(a) * r * 0.8,
      a + Math.PI / 2,
      sun.radius * 0.85,
      sun.radius * 0.34,
      blend([255, 178, 120], [255, 240, 206], i / 46),
      { bend: 0.2, loose: 0.03 },
    )
  }

  /* The moon waits below the horizon, where the meadow will be painted over it. It draws on its own chance,
     so the rest of the painting is the same with it or without. */
  const night = new Strokes(mulberry(17))
  night.birth = MOON
  const moon = moonOf(layout)
  for (let i = 0; i < 40 && !bare; i++) {
    const r = Math.sqrt(1 - i / 40) * 0.032
    const a = i * 2.4
    night.add(
      moon.x + Math.cos(a) * r * 0.8,
      moon.y + CLIMB + Math.sin(a) * r * 0.8,
      a + Math.PI / 2,
      0.028,
      0.012,
      blend([206, 214, 232], [250, 248, 236], (Math.sin(i * 1.7) + 1) / 2),
      { bend: 0.2, loose: 0.03 },
    )
  }
  for (const value of night.data) strokes.data.push(value)
  strokes.birth = ALWAYS

  /* Far woods, in the blue of distance: small upright dabs, thinning into the sky. */
  for (let x = -edge; x < edge && !bare; x += 0.0019) {
    const wood = smooth(0.35, 0.75, noise(x * 2.3 + 2, 1))
    const crown = noise(x * 26, 4) * 0.55 + noise(x * 61, 9) * 0.45
    const rise = 0.008 + wood * mix(0.012, 0.062, crown)
    const y = horizon + 0.004 - rise * random()
    strokes.add(
      x,
      y,
      -Math.PI / 2 + (random() - 0.5) * 0.5,
      mix(0.012, 0.024, random()),
      mix(0.004, 0.008, random()),
      blend([64, 106, 140], [104, 152, 148], random()),
      { bend: (random() - 0.5) * 0.3 },
    )
  }

  /* The meadow, from the horizon down, each row nearer and its strokes larger. */
  strokes.birth = ALWAYS
  const start = bare ? depthAt(ground, horizon) : 0
  for (let depth = start; depth < 1.08;) {
    const size = mix(0.012, 0.062, depth)
    const y = horizon + depth * (1 - horizon)
    for (let x = -edge; x < edge; x += size * 0.33) {
      const px = x + (random() - 0.5) * size
      const py = y + (random() - 0.5) * size * 0.5
      strokes.root = { x: px, y: py + size }
      strokes.add(
        px,
        py,
        -Math.PI / 2 + (noise(px * 3, py * 6) - 0.5) * 1.5 + (random() - 0.5) * 0.7,
        size * mix(1.3, 2.7, random()),
        size * mix(0.16, 0.42, random()),
        grassColour(px, py, depth, random),
        { bend: (random() - 0.5) * 0.35, sway: size, loose: 0.05 },
      )
    }
    /* Flowers too far to have petals: dabs, in drifts of one colour. */
    if (depth < 0.52)
      for (let x = -edge; x < edge; x += size * 0.5) {
        const drift = noise(x * 5 + 20, y * 22)
        if (random() > smooth(0.42, 0.75, drift) * 0.95) continue
        const pick = Math.floor(noise(x * 2.2 + 40, y * 9) * 5)
        const colour = (
          [
            [70, 88, 196],
            [226, 84, 62],
            [250, 200, 60],
            [250, 226, 226],
            [238, 150, 176],
          ] as const
        )[clamp(pick, 0, 4)] as Colour
        const dot = size * mix(0.24, 0.5, random())
        strokes.root = { x, y }
        strokes.add(
          x + (random() - 0.5) * size,
          y - size * random(),
          random() * 3,
          dot * 1.5,
          dot * 0.8,
          colour,
          { sway: size },
        )
      }
    depth += (size * 0.36) / (1 - horizon)
  }

  /* Flowers near enough to have petals, back to front, leaving room for the dandelion's stalk. */
  const beds: Root[] = []
  const count = Math.round(half * 2 * (bare ? 11 : 62))
  for (let tries = 0; beds.length < count && tries < count * 30; tries++) {
    const depth = mix(Math.max(0.3, start + 0.04), 1.5, Math.pow(random(), 0.8))
    const bed = { x: mix(-edge, edge, random()), y: horizon + depth * (1 - horizon) }
    const room = bare ? 0.075 : mix(0.012, 0.075, clamp(depth))
    if (Math.abs(bed.x - head.x - 0.05) < 0.045 && depth > 0.45) continue
    if (beds.some((other) => Math.hypot(other.x - bed.x, (other.y - bed.y) * 1.6) < room)) continue
    beds.push(bed)
  }
  beds.sort((a, b) => a.y - b.y)
  const perches: Root[] = []
  for (const bed of beds) {
    const species = Math.floor(
      clamp(noise(bed.x * 3 + 60, bed.y * 7) * 1.5 - 0.25, 0, 0.999) * SPECIES,
    )
    const depth = depthAt(bed.y, horizon)
    const kind = random() < 0.4 ? Math.floor(random() * SPECIES) : species
    const top = flower(
      strokes,
      bed,
      flowerSize(depth, random) * (bare ? 0.8 : 1),
      kind,
      random,
      bare,
    )
    if (depth > 0.5 && top.y < 0.93 && Math.abs(top.x) < half - 0.05) perches.push(top)
  }
  return { strokes: new Float32Array(strokes.data), perches }
}

/** A flower a visitor's seed grew into. `birth` is on the hero's clock, or before it for a remembered one. */
export interface Plant extends Root {
  species: number
  seed: number
  birth?: number
}

export function paintPlants(
  plants: readonly Plant[],
  { horizon, bare = false }: Layout,
): Float32Array {
  const all: number[] = []
  for (const { x, y, species, seed, birth } of [...plants].sort((a, b) => a.y - b.y)) {
    const random = mulberry(seed)
    const strokes = new Strokes(random)
    strokes.birth = birth ?? ALWAYS
    flower(
      strokes,
      { x, y },
      flowerSize(depthAt(y, horizon), random) * (bare ? 0.8 : 1.12),
      species,
      random,
      bare,
    )
    for (const value of strokes.data) all.push(value)
  }
  return new Float32Array(all)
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
  const [back, front] = WINGS[kind % WINGS.length] ?? [CLOUD, CLOUD]
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const dab = (
    along: number,
    across: number,
    a: number,
    length: number,
    width: number,
    colour: Colour,
  ) =>
    strokes.add(
      x + (cos * across - sin * along) * size,
      y + (sin * across + cos * along) * size,
      angle + a,
      length * size,
      width * size,
      colour,
      { loose: 0.015 },
    )
  for (const side of [-1, 1]) {
    const w = mix(0.22, 1, open) * side
    const tilt = (a: number) => (side < 0 ? Math.PI - a : a)
    dab(0.42, 0.52 * w, tilt(0.6), 1.15 * Math.abs(w) + 0.25, 0.86, back)
    dab(-0.34, 0.68 * w, tilt(-0.52), 1.5 * Math.abs(w) + 0.25, 0.92, front)
    dab(-0.74, 1.14 * w, tilt(-0.75), 0.55 * Math.abs(w) + 0.1, 0.36, [52, 56, 66])
    dab(-0.24, 0.8 * w, 0, 0.2, 0.2, [60, 62, 72])
  }
  dab(0.02, 0, Math.PI / 2, 1.35, 0.2, [44, 42, 50])
  dab(-0.92, -0.16, Math.PI / 2 + 0.3, 0.6, 0.06, [44, 42, 50])
  dab(-0.92, 0.16, Math.PI / 2 - 0.3, 0.6, 0.06, [44, 42, 50])
  return new Float32Array(strokes.data)
}
