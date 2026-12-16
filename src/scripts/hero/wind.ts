import { WALL_Y } from "./solve"
import type { Vec3 } from "./vec"

/* The air. Everything that moves in the hero is moved by this one velocity field, sampled where each
   seed is. It is the sum of:

     a breeze    always there, along the layout's breeze direction, slowly swelling and easing
     gusts       bumps of faster air that travel along the breeze, so the near side of the head leans
                 first and the far side a moment later
     flutter     a small swirl that varies across the head, so neighbouring seeds do not move as one
     puffs       air set moving by the pointer, where the pointer was, at the pointer's own velocity
     a breath    the blow: air pushed out from where it lands, toward the wall and down the breeze
     a draught   the same everywhere: the page being scrolled carries the plant through the air

   Speeds are metres a second. Nothing here repeats on a fixed period: the swell is a sine whose phase is
   itself swept by a slower sine, and gusts arrive at random. */

const GUSTS = 4
const PUFFS = 12

/** How fast a gust's front travels and how thick the gust is, in metres a second and metres. */
const GUST_SPEED = 0.5
const GUST_WIDTH = 0.13
/** Seconds a gust takes to swell and to die away. */
const GUST_SWELL = 0.3
const GUST_LIFE = 5
/** Seconds between gusts: at least, and at most this much longer. */
const GUST_EVERY: readonly [number, number] = [3, 5]
/** A gust's peak speed, and that of one strong enough to pluck a ripe seed. */
const GUST_SPEEDS: readonly [number, number] = [0.1, 0.22]
export const PLUCKING_GUST = 0.34

/** A puff reaches this far on the film, and fades in this many seconds. */
const PUFF_REACH = 0.04
const PUFF_FADE = 0.4
const PUFF_LIFE = 1.6
/** The pointer drags this many times its own speed of air along with it, up to a limit. */
const PUFF_DRAG = 4
const PUFF_FASTEST = 1.5

/** Within this distance of the wall the air stops moving toward it. */
const WALL_CUSHION = 0.12

/** A draught dies away in about this many seconds once the page stops moving. */
const DRAUGHT_FADE = 0.3

/** A breath: how far it spreads on the film, its speed at the mouth, and how long it lasts. */
const BREATH_REACH = 0.12
const BREATH_SPEED = 0.42
const BREATH_FADE = 0.45
/** The stream that carries the blown seeds off: its speed, and how long it keeps up. */
const STREAM_SPEED = 0.2
const STREAM_FADE = 3.5

export interface Air {
  /** The air's velocity where it was last sampled. */
  x: number
  y: number
  z: number
  /** True when the visitor asked for less motion: the air is still. */
  calm: boolean
  /** Moves time on by `dt` seconds. Returns true when a gust strong enough to pluck seeds has set off. */
  advance(dt: number): boolean
  /** Samples the air at a world point whose place on the film is (fx, fy). */
  sample(px: number, py: number, pz: number, fx: number, fy: number): void
  /** The pointer has just moved `travel` across the film to (fx, fy), at this world velocity. */
  push(fx: number, fy: number, vx: number, vy: number, vz: number, travel: number): void
  /** A breath lands at (fx, fy) on the film. */
  breathe(fx: number, fy: number): void
  /** The air everywhere moves at this world velocity for a moment. */
  draught(vx: number, vy: number, vz: number): void
}

/** The air of a layout: `breeze` is the unit direction it drifts in, `head` where the seed head is, and
    `right` and `up` the camera's axes, along which a breath spreads. */
export function createAir(breeze: Vec3, head: Vec3, right: Vec3, up: Vec3): Air {
  let time = 0
  let nextGust = 1.5 + Math.random() * 2
  let gustsUntilPluck = 2
  let breathAt = -Infinity
  let breathX = 0
  let breathY = 0
  let swell = 0
  let draughtX = 0
  let draughtY = 0
  let draughtZ = 0

  /* Gusts: direction (x, y, z), where the front was when it set off (along that direction), its peak
     speed, and when it set off. */
  const gusts = new Float32Array(GUSTS * 6)
  /* Puffs: film position (x, y), world velocity (x, y, z), and when. */
  const puffs = new Float32Array(PUFFS * 6).fill(-Infinity)
  let nextPuff = 0

  const air: Air = {
    x: 0,
    y: 0,
    z: 0,
    calm: false,

    advance(dt) {
      time += dt
      const fade = Math.exp(-dt / DRAUGHT_FADE)
      draughtX *= fade
      draughtY *= fade
      draughtZ *= fade
      swell = 0.03 + 0.022 * Math.sin(0.31 * time + 1.9 * Math.sin(0.113 * time))
      if (air.calm || time < nextGust) return false
      nextGust = time + GUST_EVERY[0] + Math.random() * GUST_EVERY[1]
      const plucking = --gustsUntilPluck < 0
      if (plucking) gustsUntilPluck = 1 + Math.floor(Math.random() * 3)
      /* The gust comes down the breeze, turned a little about the wall's normal each time. */
      const turn = (Math.random() - 0.5) * 0.7
      const cos = Math.cos(turn)
      const sin = Math.sin(turn)
      const dx = breeze[0] * cos - breeze[2] * sin
      const dz = breeze[0] * sin + breeze[2] * cos
      let oldest = 0
      for (let g = 6; g < gusts.length; g += 6)
        if ((gusts[g + 5] as number) < (gusts[oldest + 5] as number)) oldest = g
      gusts[oldest] = dx
      gusts[oldest + 1] = breeze[1]
      gusts[oldest + 2] = dz
      /* Its front sets off a little upwind of the head. */
      gusts[oldest + 3] = dx * head[0] + breeze[1] * head[1] + dz * head[2] - 0.3
      gusts[oldest + 4] = plucking
        ? PLUCKING_GUST
        : GUST_SPEEDS[0] + Math.random() * (GUST_SPEEDS[1] - GUST_SPEEDS[0])
      gusts[oldest + 5] = time
      return plucking
    },

    sample(px, py, pz, fx, fy) {
      if (air.calm) {
        air.x = air.y = air.z = 0
        return
      }
      let x = breeze[0] * swell + draughtX
      let y = breeze[1] * swell + draughtY
      let z = breeze[2] * swell + draughtZ
      let gusting = swell

      for (let g = 0; g < gusts.length; g += 6) {
        const age = time - (gusts[g + 5] as number)
        const peak = gusts[g + 4] as number
        if (!peak || age > GUST_LIFE) continue
        const dx = gusts[g] as number
        const dy = gusts[g + 1] as number
        const dz = gusts[g + 2] as number
        const behind =
          (dx * px + dy * py + dz * pz - (gusts[g + 3] as number) - GUST_SPEED * age) / GUST_WIDTH
        const speed =
          peak * Math.min(1, age / GUST_SWELL) * (1 - age / GUST_LIFE) * Math.exp(-behind * behind)
        x += dx * speed
        y += dy * speed
        z += dz * speed
        gusting += speed
      }

      /* The breath, for a while after a blow: out from where it landed (across the view), into the wall,
         and then the stream down the breeze that outlasts it. */
      const sinceBreath = time - breathAt
      if (sinceBreath < STREAM_FADE * 4) {
        const ox = fx - breathX
        const oy = fy - breathY
        const far = Math.sqrt(ox * ox + oy * oy) + 1e-4
        const burst =
          BREATH_SPEED *
          Math.exp(-sinceBreath / BREATH_FADE) *
          Math.exp(-(far * far) / (BREATH_REACH * BREATH_REACH))
        const outX = (ox / far) * burst * 0.8
        const outY = (oy / far) * burst * 0.8
        const stream = STREAM_SPEED * Math.exp(-sinceBreath / STREAM_FADE)
        x += right[0] * outX + up[0] * outY + breeze[0] * (stream + burst * 0.6)
        y += right[1] * outX + up[1] * outY + breeze[1] * (stream + burst * 0.6) + burst * 0.35
        z += right[2] * outX + up[2] * outY + breeze[2] * (stream + burst * 0.6)
        gusting += stream + burst
      }

      /* Flutter grows with the wind it rides on. */
      const flutter = 0.01 + 0.3 * gusting
      x += flutter * Math.sin(61 * pz + 23 * py + 1.7 * time)
      y += flutter * 0.5 * Math.sin(47 * px - 53 * pz + 1.3 * time + 2)
      z += flutter * Math.sin(67 * px + 29 * py - 2.1 * time + 4)

      for (let p = 0; p < puffs.length; p += 6) {
        const age = time - (puffs[p + 5] as number)
        if (age > PUFF_LIFE) continue
        /* A puff widens as it ages, like smoke, and thins as it does. */
        const reach = PUFF_REACH * (1 + 2.5 * age)
        const ox = fx - (puffs[p] as number)
        const oy = fy - (puffs[p + 1] as number)
        const near = Math.exp(-(ox * ox + oy * oy) / (reach * reach) - age / PUFF_FADE)
        x += (puffs[p + 2] as number) * near
        y += (puffs[p + 3] as number) * near
        z += (puffs[p + 4] as number) * near
      }

      /* Air cannot pass through the wall: its motion toward it dies out over the last hand's breadth. */
      air.x = x
      air.y = y > 0 ? y * Math.min(1, Math.max(0, (WALL_Y - py) / WALL_CUSHION)) : y
      air.z = z
    },

    push(fx, fy, vx, vy, vz, travel) {
      /* One puff a frame, each a share of the pointer's velocity in proportion to the ground it covered:
         puffs laid along a path overlap, and summed where the pointer passed they come to PUFF_DRAG
         times its velocity whatever the frame rate (the integral of exp(-d² / r²) along a line is
         r √π). */
      const speed = Math.sqrt(vx * vx + vy * vy + vz * vz)
      const share =
        Math.min(1, travel / (PUFF_REACH * 1.7725)) * Math.min(PUFF_DRAG, PUFF_FASTEST / speed) || 0
      puffs[nextPuff] = fx
      puffs[nextPuff + 1] = fy
      puffs[nextPuff + 2] = vx * share
      puffs[nextPuff + 3] = vy * share
      puffs[nextPuff + 4] = vz * share
      puffs[nextPuff + 5] = time
      nextPuff = (nextPuff + 6) % puffs.length
    },

    breathe(fx, fy) {
      breathAt = time
      breathX = fx
      breathY = fy
    },

    draught(vx, vy, vz) {
      draughtX = vx
      draughtY = vy
      draughtZ = vz
    },
  }
  return air
}
