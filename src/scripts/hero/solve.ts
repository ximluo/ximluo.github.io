import { CAP_HEIGHT, UNITS_PER_EM } from "./glyphs"
import { setLines, stipple, type Lettering } from "./stipple"
import { add, dot, scale, seeded, sub, type Vec3 } from "./vec"

/* The inverse design. The name is not drawn on the wall: it is the shadow of the clock. Every dot of the
   stippled lettering is the shadow of one small bead, and the bead is threaded on a seed of the clock so
   that it sits exactly on the ray from its dot toward the sun.

   With the sun travelling along the unit vector d, the shadow of a point P falls on the wall y = WALL_Y at
   P + d (WALL_Y - P.y) / d.y. Reading that backwards, a dot q on the wall is shadowed by any point of the
   ray q - t d, t > 0. The ray crosses the ball of the seed head (centre H, radius R) between two depths;
   the bead takes a depth in the half nearer the wall, and the seed that carries it is the one growing from
   H through that point. The rest of the clock is filled with seeds that carry no bead. */

/** The wall is the plane y = WALL_Y; x runs along it to the right and z up, in metres. */
export const WALL_Y = 0.6
/** Where the centre of the head's shadow falls on the wall: (x, z). */
const SHADOW_CENTRE: readonly [number, number] = [0, 1]
/** Radius of the smallest bead, and of the receptacle the seeds grow from. */
export const BEAD_RADIUS = 0.001
export const RECEPTACLE_RADIUS = 0.0065
/** Angular radius of the light, as a tangent: it sets how soft every shadow is. Just under the real
    sun's 0.265 degrees, so each bead's dot is a blur and the dots of a letter run together. */
export const SUN_RADIUS = 0.0042
/** A dot is blurred by the light's width times the bead's distance from the wall. A bead whose blur
    would be wider than itself is made larger, to this share of the blur, so that the letters farthest
    from the head are not washed out. */
const BEAD_HOLDS = 0.75

export interface Sunlit {
  /** Sun azimuth and elevation in degrees: the light travels along
      (cos e cos a, cos e sin a, -sin e). */
  readonly sun: { readonly azimuth: number; readonly elevation: number }
  /** Radius of the seed head and the distance of its centre from the wall, in metres. */
  readonly headRadius: number
  readonly wallDistance: number
  readonly lettering: Lettering
  /** How many seeds without a bead fill out the clock. */
  readonly fillers: number
}

export interface Design {
  /** Unit vector along which the sunlight travels. */
  readonly sun: Vec3
  /** Centre of the seed head at rest. */
  readonly head: Vec3
  readonly radius: number
  /** Seeds in all; the first `beads` of them carry a bead. */
  readonly count: number
  readonly beads: number
  /** Per seed: the unit direction it grows in (x, y, z), how far its tip is from the centre, and how far
      its bead is (0 for none). */
  readonly direction: Float32Array
  readonly reach: Float32Array
  readonly bead: Float32Array
  /** Per seed: the radius of its bead, in units of BEAD_RADIUS. */
  readonly beadSize: Float32Array
  /** Per bead: where its dot lies on the wall (x, z). */
  readonly dots: Float32Array
  /** Per seed, 0 to 1: its place in the order the clock regrows. Beads follow the name as it is written,
      line by line and left to right. */
  readonly order: Float32Array
}

/* The numbers of the Blender design this is ported from (round-4/scripts/j_design.py, j_wide.json). */
/** The name is made as large as fits in the shadow of this fraction of the head. */
const NAME_FIT = 0.95
const DOT_SPACING = 0.0016
const DOT_STRETCH = 1.5
const DOT_INSET = 0.0008
/** Beads may sit out to this fraction of the radius and no nearer the centre than `BEAD_INNER`. */
const BEAD_OUTER = 1.04
const BEAD_INNER = 0.3
/** How far into the wall-side half of its chord a bead may go, and the bias toward the far end. */
const DEPTH_SPAN = 0.75
const DEPTH_BIAS = 1.6
/** Seeds do not grow within this cosine of straight down, where the stalk is. */
const STALK_CONE = -0.82
const FILLER_STALK_CONE = -0.75
/** A filler keeps at least this angle from every bead's seed. */
const FILLER_GAP = Math.cos((3.2 * Math.PI) / 180)
const TIP_SPREAD: readonly [number, number] = [0.96, 1.04]
const SEED = 4

function sunDirection({ azimuth, elevation }: Sunlit["sun"]): Vec3 {
  const a = (azimuth * Math.PI) / 180
  const e = (elevation * Math.PI) / 180
  return [Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), -Math.sin(e)]
}

/** The centre of a head whose shadow is centred on SHADOW_CENTRE. */
function headCentre(layout: Sunlit): Vec3 {
  const d = sunDirection(layout.sun)
  return sub([SHADOW_CENTRE[0], WALL_Y, SHADOW_CENTRE[1]], scale(d, layout.wallDistance / d[1]))
}

export function solve(layout: Sunlit): Design {
  const random = seeded(SEED)
  const d = sunDirection(layout.sun)
  const H = headCentre(layout)
  const R = layout.headRadius

  /* A point w of the wall, measured from the shadow's centre, lies on a ray that passes the head's centre
     at distance sqrt(|w|² - (w·d)²). The lettering is scaled until its farthest outline point, by that
     measure, touches the shadow of NAME_FIT of the head. */
  const along = Math.hypot(d[0], d[2])
  const light = [d[0] / along, d[2] / along] as const
  const { lines, leading } = layout.lettering
  const rings = setLines(layout.lettering, light)
  let farthest = 0
  for (const ring of rings)
    for (let i = 0; i < ring.length; i += 2) {
      const x = ring[i] as number
      const z = ring[i + 1] as number
      farthest = Math.max(farthest, x * x + z * z - (x * d[0] + z * d[2]) ** 2)
    }
  const unit = (NAME_FIT * R) / Math.sqrt(farthest)

  /* The sun stretches each bead's shadow along its own direction on the wall, so dots sit farther apart
     that way. */
  const stippled = stipple(rings, {
    unit,
    spacing: DOT_SPACING,
    inset: DOT_INSET,
    axis: light,
    stretch: DOT_STRETCH,
    random,
  })

  const direction: number[] = []
  const reach: number[] = []
  const bead: number[] = []
  const beadSize: number[] = []
  const dots: number[] = []
  const order: number[] = []
  /* Which line a dot belongs to, from its height: the block of lines, as set, is centred on the shadow's
     centre and then dropped along the light. */
  const lineHeight = leading * UNITS_PER_EM * unit
  const blockTop =
    (lineHeight * (lines.length - 1) + CAP_HEIGHT * unit) / 2 +
    (layout.lettering.drop ?? 0) * UNITS_PER_EM * unit * light[1]
  let left = Infinity
  let right = -Infinity
  for (let i = 0; i < stippled.length; i += 2) {
    left = Math.min(left, stippled[i] as number)
    right = Math.max(right, stippled[i] as number)
  }

  const outer = R * BEAD_OUTER
  for (let i = 0; i < stippled.length; i += 2) {
    const q: Vec3 = [
      SHADOW_CENTRE[0] + (stippled[i] as number),
      WALL_Y,
      SHADOW_CENTRE[1] + (stippled[i + 1] as number),
    ]
    /* Along q - t d the ray is nearest the centre at t = mid, and inside the ball for |t - mid| < half. */
    const fromCentre = sub(q, H)
    const mid = dot(fromCentre, d)
    const miss = dot(fromCentre, fromCentre) - mid * mid
    if (miss >= (outer * 0.98) ** 2) continue
    const half = Math.sqrt(outer * outer - miss)
    /* A few tries for a depth that is neither at the hub nor down the stalk: first in the half of the
       chord nearer the wall, like a drop caught on a stem, then in the half nearer the sun. */
    for (let attempt = 0; attempt < 12; attempt++) {
      const bias = random() ** DEPTH_BIAS
      const t = attempt < 6 ? mid - half * (1 - (1 - bias) * DEPTH_SPAN) : mid + half * bias * 0.9
      const P = sub(q, scale(d, t))
      const offset = sub(P, H)
      const distance = Math.hypot(...offset)
      if (distance <= R * BEAD_INNER || offset[2] / distance <= STALK_CONE) continue
      direction.push(...scale(offset, 1 / distance))
      /* The tip of the seed: a head's radius out, or just past the bead when the bead is farther. */
      const tip = R * (TIP_SPREAD[0] + (TIP_SPREAD[1] - TIP_SPREAD[0]) * random())
      reach.push(Math.max(tip, distance + 2 * BEAD_RADIUS))
      bead.push(distance)
      beadSize.push(Math.max(1, (t * SUN_RADIUS * BEAD_HOLDS) / BEAD_RADIUS))
      dots.push(q[0], q[2])
      const row = Math.min(
        lines.length - 1,
        Math.max(
          0,
          Math.floor((blockTop + lineHeight * 0.3 - (stippled[i + 1] as number)) / lineHeight),
        ),
      )
      order.push((row + ((stippled[i] as number) - left) / (right - left)) / lines.length)
      break
    }
  }
  const beads = bead.length

  /* Fillers: directions spread evenly over the sphere on a golden-angle spiral, less the ones down the
     stalk and the ones that would crowd a bead's seed; a random pick of what is left. */
  const golden = Math.PI * (3 - Math.sqrt(5))
  const spiral = layout.fillers * 3
  const open: Vec3[] = []
  for (let i = 0; i < spiral; i++) {
    const z = 1 - (2 * (i + 0.5)) / spiral
    if (z < FILLER_STALK_CONE) continue
    const ring = Math.sqrt(1 - z * z)
    const v: Vec3 = [ring * Math.cos(golden * i), ring * Math.sin(golden * i), z]
    let crowded = false
    for (let k = 0; !crowded && k < beads * 3; k += 3)
      crowded =
        v[0] * (direction[k] as number) +
          v[1] * (direction[k + 1] as number) +
          v[2] * (direction[k + 2] as number) >
        FILLER_GAP
    if (!crowded) open.push(v)
  }
  for (let n = 0; n < layout.fillers && open.length; n++) {
    const pick = Math.floor(random() * open.length)
    direction.push(...(open[pick] as Vec3))
    open[pick] = open[open.length - 1] as Vec3
    open.pop()
    reach.push(R * (TIP_SPREAD[0] + (TIP_SPREAD[1] + 0.01 - TIP_SPREAD[0]) * random()))
    bead.push(0)
    beadSize.push(0)
    order.push(random())
  }

  return {
    sun: d,
    head: H,
    radius: R,
    count: bead.length,
    beads,
    direction: Float32Array.from(direction),
    reach: Float32Array.from(reach),
    bead: Float32Array.from(bead),
    beadSize: Float32Array.from(beadSize),
    dots: Float32Array.from(dots),
    order: Float32Array.from(order),
  }
}

/** Where the shadow of a point falls on the wall: (x, z). */
export function shadowOf(point: Vec3, sun: Vec3): readonly [number, number] {
  const landed = add(point, scale(sun, (WALL_Y - point[1]) / sun[1]))
  return [landed[0], landed[2]]
}
