import { WALL_Y } from "./solve"
import type { Vec3 } from "./vec"

/* The air. It is still unless the visitor moves it: there is no breeze, no gust and no flutter of its
   own, so a page left alone does not move. Two things stir it, laid over each other as flow primitives
   in the manner of Wejchert and Haumann's "Animation Aerodynamics" (SIGGRAPH 1991):

     puffs     air set moving by the pointer, where the pointer was, at the pointer's own velocity
     a breath  the blow: air pushed out from where it lands and into the wall

   Both die away smoothly, so a seed they have freed glides on and settles into its own slow fall.
   Speeds are metres a second in the scene, which stages a real clock at about twice life size and a
   sixteenth of life speed (see simulation.ts). */

const PUFFS = 16

/** A puff reaches this far on the film when it is made, spreads as it ages, and its speed falls to 1/e in
    PUFF_FADE seconds. */
const PUFF_REACH = 0.04
const PUFF_SPREAD = 1.2
const PUFF_FADE = 0.7
const PUFF_LIFE = 3
/** The fastest air the pointer can make. */
const PUFF_FASTEST = 2.2

/** A breath: how far it spreads on the film, its speed where it lands, and how long it takes to fade. */
const BREATH_REACH = 0.12
const BREATH_SPEED = 0.5
const BREATH_FADE = 0.7
const BREATH_LIFE = 3
/** How fast the breath spreads sideways, a reach from where it landed, against its speed there. */
const BREATH_OUT = 1.4

/** Within this distance of the wall the air stops moving toward it. */
const WALL_CUSHION = 0.12

export interface Air {
  /** The air's velocity where it was last sampled. */
  x: number
  y: number
  z: number
  /** Moves time on by `dt` seconds. */
  advance(dt: number): void
  /** Seconds since the visitor last stirred the air about the head. */
  calmFor(): number
  /** Whether any air is still moving. */
  stirring(): boolean
  /** Samples the air at the point of the film (fx, fy), at depth `y` in the world (the wall is at WALL_Y). */
  sample(fx: number, fy: number, y: number): void
  /** The pointer has just moved `travel` across the film to (fx, fy), at this world velocity. */
  push(fx: number, fy: number, vx: number, vy: number, vz: number, travel: number): void
  /** A breath lands at (fx, fy) on the film. */
  breathe(fx: number, fy: number): void
  /** Stills the air at once. */
  settle(): void
}

/** The air of a layout: `right` and `up` are the camera's axes, along which a breath spreads, `onward`
    the unit direction it carries seeds off in afterwards, and `head` the head's centre and radius on
    the film. */
export function createAir(right: Vec3, up: Vec3, onward: Vec3, head: Vec3): Air {
  let time = 0
  let stirred = -Infinity
  /* When air was last set moving near enough to the head to reach its seeds. A pointer moving
     elsewhere on the wall does not keep the head from growing back. */
  let disturbed = -Infinity
  const within = head[2] + PUFF_REACH * 2
  let breathAt = -Infinity
  let breathX = 0
  let breathY = 0
  /* Puffs: film position (x, y), world velocity (x, y, z), and when. */
  const puffs = new Float32Array(PUFFS * 6).fill(-Infinity)
  let nextPuff = 0
  /** Ground the pointer has covered since the last puff, in film units. */
  let carried = 0

  const air: Air = {
    x: 0,
    y: 0,
    z: 0,

    advance(dt) {
      time += dt
    },

    calmFor: () => time - disturbed,

    stirring: () => time - stirred < PUFF_LIFE || time - breathAt < BREATH_LIFE,

    sample(fx, fy, depth) {
      let x = 0
      let y = 0
      let z = 0

      for (let p = 0; p < puffs.length; p += 6) {
        const age = time - (puffs[p + 5] as number)
        if (age > PUFF_LIFE) continue
        /* A puff widens as it ages, like smoke, and slows as it does. */
        const reach = PUFF_REACH * (1 + PUFF_SPREAD * age)
        const ox = fx - (puffs[p] as number)
        const oy = fy - (puffs[p + 1] as number)
        const near = Math.exp(-(ox * ox + oy * oy) / (reach * reach) - age / PUFF_FADE)
        x += (puffs[p + 2] as number) * near
        y += (puffs[p + 3] as number) * near
        z += (puffs[p + 4] as number) * near
      }

      /* The breath: out from where it landed (across the view), into the wall and onward. */
      const sinceBreath = time - breathAt
      if (sinceBreath < BREATH_LIFE) {
        const ox = fx - breathX
        const oy = fy - breathY
        const burst =
          BREATH_SPEED *
          Math.exp(-sinceBreath / BREATH_FADE - (ox * ox + oy * oy) / (BREATH_REACH * BREATH_REACH))
        /* A jet that meets a wall spreads along it, slowly near its middle and faster farther out, so
           the seeds it carries part from one another instead of gathering in a ring. */
        const outX = (ox / BREATH_REACH) * burst * BREATH_OUT
        const outY = (oy / BREATH_REACH) * burst * BREATH_OUT
        x += right[0] * outX + up[0] * outY + onward[0] * burst * 0.7
        y += right[1] * outX + up[1] * outY + onward[1] * burst * 0.7 + burst * 0.3
        z += right[2] * outX + up[2] * outY + onward[2] * burst * 0.7
      }

      /* Air cannot pass through the wall: its motion toward it dies out over the last hand's breadth. */
      air.x = x
      air.y = y > 0 ? y * Math.min(1, Math.max(0, (WALL_Y - depth) / WALL_CUSHION)) : y
      air.z = z
    },

    push(fx, fy, vx, vy, vz, travel) {
      /* A puff is laid down each time the pointer has covered a quarter of a puff's reach, so the same
         path leaves the same puffs whatever the frame rate. Each carries a share of the pointer's
         velocity in proportion to the ground covered: puffs along a path overlap, and summed where the
         pointer passed they come to its velocity (the integral of exp(-d² / r²) along a line is r √π). */
      carried += travel
      if (carried < PUFF_REACH / 4) return
      const speed = Math.sqrt(vx * vx + vy * vy + vz * vz)
      const share =
        Math.min(1, carried / (PUFF_REACH * 1.7725)) * Math.min(1, PUFF_FASTEST / speed) || 0
      puffs[nextPuff] = fx
      puffs[nextPuff + 1] = fy
      puffs[nextPuff + 2] = vx * share
      puffs[nextPuff + 3] = vy * share
      puffs[nextPuff + 4] = vz * share
      puffs[nextPuff + 5] = time
      nextPuff = (nextPuff + 6) % puffs.length
      stirred = time
      if ((fx - head[0]) ** 2 + (fy - head[1]) ** 2 < within * within) disturbed = time
      carried = 0
    },

    breathe(fx, fy) {
      breathAt = stirred = disturbed = time
      breathX = fx
      breathY = fy
    },

    settle() {
      carried = 0
      puffs.fill(-Infinity)
      breathAt = stirred = disturbed = -Infinity
    },
  }
  return air
}
