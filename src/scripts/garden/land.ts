import { growPlant, type Kind, type Look, type Plan } from "./flowers"
import type { Layout } from "./painting"
import { MIST, skyTone } from "./sky"
import { FORM, type Root, type Strokes } from "./strokes"
import { clamp, mix, noise, smooth, type Random } from "./random"

/* The ground: hills and woods sunk in mist, then the meadow, which rolls, darkens as it nears us and is lit
   from one place, so that most of it can stay in the shade. */

/** How near the ground at `y` is: 0 at the horizon, 1 at the bottom of the picture. */
export const depthAt = (y: number, horizon: number): number => clamp((y - horizon) / (1 - horizon))

/** How far the ground at a place rises (less than 0) or falls from the plain. */
const roll = (x: number, depth: number): number =>
  ((noise(x * 1.15 + 5, 2) - 0.5) * 0.05 + (noise(x * 3.1 + 9, 7) - 0.5) * 0.014) *
    Math.pow(1 - clamp(depth), 1.6) +
  (noise(x * 1.7 + 21, depth * 2.6) - 0.5) * 0.045 * (1 - clamp(depth))

const groundAt = (x: number, depth: number, horizon: number): number =>
  horizon + depth * (1 - horizon) + roll(x, depth)

/** How much of the low light reaches a place in the meadow. */
function lit(x: number, depth: number, { sun, half }: Layout): number {
  const across = (x - sun.x - depth * 0.1) / (half > 0.4 ? 0.52 : 0.22)
  const patch = smooth(0.3, 0.7, noise(x * 2.3 + 60, depth * 3.4 + 8))
  return Math.exp(-across * across) * mix(1, 0.5, smooth(0.35, 1, depth)) * mix(0.5, 1, patch)
}

/** What touches the paper is sharp and white. That is a band across the middle of the meadow; the nearest
    plants stand over it, off the paper, and the far ones sink into the mist. */
function lookAt(x: number, depth: number, layout: Layout, share: number): Look {
  const glow = lit(x, depth, layout)
  const near = smooth(0.95, 1.7, depth)
  return {
    light: (mix(0.46, 0.74, glow) + share * 0.46) * mix(1, 0.8, near),
    soft: Math.max(near * 0.3, 0.35 * (1 - smooth(0.05, 0.3, depth))),
    haze: 0.75 * (1 - smooth(0.02, 0.42, depth)),
  }
}

export function lookFor(x: number, y: number, layout: Layout): Look {
  return lookAt(x, depthAt(y, layout.horizon), layout, 1)
}

function paintDistance(strokes: Strokes, layout: Layout, random: Random): void {
  const { half, horizon, head } = layout
  const edge = half + 0.1
  const crest = (x: number, k: number) =>
    horizon -
    (k ? 0.03 : 0.062) * mix(0.35, 1, smooth(-half, half, x + k * 0.2)) -
    (noise(x * (1.5 + k) + 13 + k * 9, 3) - 0.5) * 0.05
  for (const k of [0, 1]) {
    for (let x = -edge; x < edge; x += 0.011)
      for (const drop of [0.004, 0.02, 0.04]) {
        const slope = Math.atan2(crest(x + 0.02, k) - crest(x - 0.02, k), 0.04)
        const y = crest(x, k) + drop
        strokes.add(x, y, slope, 0.075, 0.026, skyTone(x, y, layout) - (k ? 0.1 : 0.045), {
          soft: 0.45,
          veins: 0.12,
          opacity: 0.6,
          loose: 0.012,
        })
      }
    /* Firs along the nearer crest, in stands, the tallest behind the dandelion. */
    if (k === 1)
      for (let x = -edge; x < edge; x += 0.0034) {
        const stand =
          smooth(0.42, 0.72, noise(x * 3.2 + 2, 1)) * mix(0.35, 1, smooth(-0.2, head.x, x))
        if (stand < 0.05 || random() > 0.35 + stand) continue
        const tall = (0.008 + stand * 0.05) * mix(0.45, 1.1, random())
        const y = crest(x, k) + 0.012
        strokes.add(x, y - tall / 2, -Math.PI / 2, tall, tall * 0.34 + 0.002, 0.3, {
          tip: 0.2,
          form: FORM.blade,
          soft: 0.2,
          opacity: 0.55,
          veins: 0.5,
        })
      }
    /* Mist lies in the fold below each. */
    for (let i = 0; i < 46 * Math.max(half, 0.4); i++) {
      const x = mix(-edge, edge, random())
      strokes.add(
        x,
        crest(x, k) + mix(0.02, 0.055, random()),
        (random() - 0.5) * 0.08,
        mix(0.26, 0.6, random()),
        mix(0.018, 0.044, random()),
        MIST + 0.06 + lit(x, 0, layout) * 0.12,
        { soft: 1, veins: 0.1, opacity: 0.26 },
      )
    }
  }
}

interface Bed extends Plan {
  x: number
  depth: number
}

const LOW: readonly Kind[] = ["cosmos", "poppy", "lace", "bell", "spike", "cosmos", "grass"]

/** Flowers in drifts: each kind keeps to its own patches, with quiet ground between them. */
function sow(layout: Layout, random: Random): Bed[] {
  const { half, head, bare = false } = layout
  const beds: Bed[] = []
  const count = Math.round(half * (bare ? 15 : 150))
  for (let tries = 0; beds.length < count && tries < count * 40; tries++) {
    const depth = bare ? mix(0.7, 1.12, random()) : mix(0.1, 1.02, Math.pow(random(), 0.9))
    const x = mix(-half - 0.05, half + 0.05, random())
    const drift = noise(x * 3.4 + 70, depth * 5 + 3)
    if (!bare && random() > smooth(0.4, 0.68, drift)) continue
    if (Math.abs(x - head.x - 0.04) < 0.03 && depth > 0.3) continue
    const room = bare ? 0.09 : mix(0.006, 0.05, clamp(depth))
    if (beds.some((bed) => Math.hypot(bed.x - x, (bed.depth - depth) * 0.5) < room)) continue
    const patch = clamp(noise(x * 2.6 + 11, depth * 3 + 40) * 1.5 - 0.25, 0, 0.999)
    const kind = LOW[Math.floor((random() < 0.5 ? patch : random()) * LOW.length)] as Kind
    const size =
      mix(0.005, 0.042, Math.pow(clamp(depth), 1.1)) * mix(0.75, 1.25, random()) * (bare ? 1.45 : 1)
    const share =
      random() < (bare ? 0.6 : 0.24) && kind !== "grass"
        ? 1
        : random() * random() * 0.6 + (bare ? 0.3 : 0)
    beds.push({
      x,
      depth,
      kind,
      size: size * ({ spike: 0.5, bell: 0.66, grass: 0.6 }[kind as string] ?? 1),
      height: size * (bare ? mix(1.5, 2.3, random()) : mix(2.2, 5.4, random())),
      lean: (random() - 0.62) * 0.3,
      leaves: depth > 0.45 ? 2 : 0,
      look: lookAt(x, depth, layout, share),
    })
  }
  return beds
}

/** The few plants that stand close to us, placed by hand: tall at the sides, cropped by the edges, and
    nothing in front of the open ground in the middle. */
function foreground({ half, head }: Layout): Omit<Bed, "look">[] {
  const wide = half > 0.4
  const l = -half
  const r = half
  if (!wide)
    return [
      { kind: "lace", x: l + 0.05, depth: 1.2, size: 0.055, height: 0.26, lean: 0.1, leaves: 2 },
      { kind: "cosmos", x: r - 0.03, depth: 1.3, size: 0.062, height: 0.2, lean: 0.12, leaves: 2 },
      { kind: "grass", x: l + 0.14, depth: 1.1, size: 0.03, height: 0.24, lean: 0.24, leaves: 1 },
      { kind: "spike", x: r - 0.09, depth: 1.12, size: 0.022, height: 0.2, lean: -0.1, leaves: 2 },
    ]
  return [
    { kind: "fern", x: l + 0.01, depth: 1.24, size: 0.062, height: 0.36, lean: 0.36, leaves: 0 },
    { kind: "lace", x: l + 0.24, depth: 1.16, size: 0.085, height: 0.32, lean: -0.06, leaves: 2 },
    { kind: "grass", x: l + 0.33, depth: 1.12, size: 0.036, height: 0.3, lean: 0.26, leaves: 2 },
    { kind: "cosmos", x: l + 0.42, depth: 1.36, size: 0.07, height: 0.2, lean: -0.16, leaves: 3 },
    { kind: "spike", x: r - 0.13, depth: 1.22, size: 0.036, height: 0.37, lean: 0.06, leaves: 3 },
    { kind: "cosmos", x: r - 0.03, depth: 1.5, size: 0.1, height: 0.3, lean: 0.1, leaves: 2 },
    { kind: "grass", x: r - 0.22, depth: 1.16, size: 0.032, height: 0.28, lean: -0.2, leaves: 2 },
    { kind: "bell", x: head.x - 0.2, depth: 1.1, size: 0.034, height: 0.2, lean: -0.2, leaves: 2 },
  ]
}

/** Paints the ground and all that grows on it, and returns the heads of the near flowers. */
export function paintLand(strokes: Strokes, layout: Layout, random: Random): Root[] {
  const { half, horizon, ground, bare = false } = layout
  const edge = half + 0.1
  if (!bare) paintDistance(strokes, layout, random)

  const beds: Bed[] = [
    ...sow(layout, random),
    ...(bare ? [] : foreground(layout)).map((bed) => ({
      ...bed,
      look: lookAt(bed.x, bed.depth, layout, bed.depth < 1.25 ? 1 : 0.35),
    })),
  ].sort((a, b) => a.depth - b.depth)
  const heads: Root[] = []
  let next = 0
  const grow = (depth: number): void => {
    for (let bed = beds[next]; bed && bed.depth <= depth; bed = beds[++next]) {
      const y = groundAt(bed.x, Math.min(bed.depth, 1), horizon) + Math.max(bed.depth - 1, 0) * 0.18
      /* At a page's foot every stem goes down to the edge. */
      const drop = bare ? Math.max(0, 1.03 - y) : 0
      const plant = { ...bed, height: bed.height + drop }
      const top = growPlant(strokes, { x: bed.x, y: y + drop }, plant, random)
      if (bed.size > 0.018 && top.y < 0.86 && Math.abs(top.x) < half - 0.05) heads.push(top)
    }
  }

  const start = bare ? depthAt(ground, horizon) : 0
  /* A flat coat first, so that nothing behind the ground, the waiting moon least of all, shows through it. */
  strokes.root = { x: 0, y: 0 }
  for (let depth = start; depth < 1.2; depth += 0.02)
    for (let x = -edge; x < edge; x += 0.05) {
      const tone = mix(0.27, 0.07, smooth(0.04, 0.74, depth)) * 0.8
      strokes.add(
        x,
        groundAt(x, depth, horizon) + 0.012,
        Math.atan2(groundAt(x + 0.02, depth, horizon) - groundAt(x - 0.02, depth, horizon), 0.04),
        0.16,
        0.032,
        mix(tone, MIST, (1 - smooth(0.02, 0.4, depth)) * 0.8),
        { soft: 0.35, veins: 0, loose: 0 },
      )
    }
  for (let depth = start; depth < 1.1;) {
    const size = mix(0.009, 0.072, depth)
    const haze = 1 - smooth(0.02, 0.4, depth)
    /* The paint is thickest in the middle distance, where the eye goes, and thin before and behind it. */
    const body = 0.42 * smooth(0.08, 0.34, depth) * (1 - smooth(0.62, 1, depth))
    const shade = mix(0.27, 0.075, smooth(0.04, 0.74, depth))
    for (let x = -edge; x < edge; x += size * 0.36) {
      const px = x + (random() - 0.5) * size
      const y = groundAt(px, depth, horizon) + (random() - 0.5) * size * 0.4
      const glow = lit(px, depth, layout)
      const patch = (noise(px * 4.2 + 9, depth * 9) - 0.5) * 0.07
      const tone = mix(shade + patch + glow * 0.19, MIST + glow * 0.1, haze * 0.82)
      strokes.root = { x: px, y: y + size * 0.6 }
      strokes.add(
        px,
        y,
        -Math.PI / 2 + (noise(px * 3, depth * 5) - 0.5) * 1.3 + (random() - 0.5) * 0.6,
        size * mix(1.2, 2.2, random()),
        size * mix(0.24, 0.5, random()),
        tone * 0.8,
        {
          tip: tone,
          sway: size,
          body,
          soft: mix(0.12, 0.5, Math.max(haze, smooth(0.7, 1.1, depth))),
          veins: 0.3,
          bend: (random() - 0.5) * 0.3,
          loose: 0.016,
        },
      )
      /* Single blades over the paint, more of them where the light is. */
      if (random() > mix(0.34, 0.72, glow)) continue
      const tall = size * mix(1.1, 2.8, random() * random() + 0.1)
      const angle =
        -Math.PI / 2 + (noise(px * 2.2 + 4, depth * 3) - 0.62) * 1.1 + (random() - 0.5) * 0.5
      strokes.line(
        { x: px, y: y + size * 0.4 },
        { x: px + Math.cos(angle) * tall, y: y + size * 0.4 + Math.sin(angle) * tall },
        size * mix(0.05, 0.1, random()),
        tone * 0.9,
        {
          tip: tone + mix(0.05, 0.24, glow) * mix(0.4, 1, random()) * (1 - haze * 0.6),
          form: FORM.blade,
          bend: (random() - 0.5) * 0.24,
          sway: size,
          soft: Math.max(0.1 * haze, smooth(0.8, 1.1, depth) * 0.2),
        },
      )
    }
    /* Flowers too far off to have petals: two or three touches each, some round and some upright, in drifts,
       brightest where the light falls. */
    if (depth < 0.34)
      for (let x = -edge; x < edge; x += size * 0.3) {
        const drift = noise(x * 4.4 + 20, depth * 11) * 0.75 + noise(x * 17, depth * 30) * 0.25
        const glow = lit(x, depth, layout)
        if (random() > smooth(0.44, 0.7, drift) * mix(0.34, 0.95, glow)) continue
        const px = x + (random() - 0.5) * size
        const y = groundAt(px, depth, horizon) - size * random()
        const dot = size * mix(0.1, 0.27, random() * random())
        const tone = mix(mix(0.42, 1, glow * 0.45 + random() * 0.5), MIST + 0.16, haze * 0.6)
        const upright = noise(x * 2.9 + 50, depth * 8) > 0.62
        strokes.root = { x: px, y: y + size }
        for (let k = 0; k < 3; k++)
          strokes.add(
            px + (random() - 0.5) * dot * (upright ? 0.3 : 1.3),
            y + (upright ? (k - 1) * dot * 1.1 : (random() - 0.5) * dot * 0.7),
            upright ? -Math.PI / 2 : (random() - 0.5) * 0.9,
            dot * mix(0.8, 1.4, random()),
            dot * mix(0.4, 0.8, random()),
            tone * mix(0.78, 1.05, random()),
            { form: FORM.dab, soft: 0.25, sway: size, veins: 0.2 },
          )
      }
    /* In the thin strip at a page's foot the grass would hide the stems, so there the flowers come last. */
    if (!bare) grow(depth)
    depth += (size * 0.4) / (1 - horizon)
  }
  grow(9)
  return heads
}
