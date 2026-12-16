import type { Camera, Rect } from "./camera"
import { INSTANCE_FLOATS, SCENE } from "./renderer"
import { BEAD_RADIUS, RECEPTACLE_RADIUS, WALL_Y, type Design } from "./solve"
import { seeded, type Vec3 } from "./vec"
import { createAir, type Air } from "./wind"

/* The seeds as bodies, after two measurements of real dandelions.

   Attached, a seed is stiff: it does not sway, and the clock is still until the visitor moves the air.
   How a seed lets go follows Shields et al., "Letting go with the flow: directional abscission of
   dandelion seeds" (J. R. Soc. Interface, 2025). The seed sits in a horseshoe-shaped support. Bent toward
   the horseshoe's open side, which faces the top of the head, it comes away at 0.26 mN; bent sideways it
   takes 0.71 mN, toward the stalk 1.3 mN, and pulled straight out 45 mN. Drag grows as the square of the
   wind, so against the easy direction a seed needs about 1.65 and 2.2 times the wind, and wind along its
   own length does nothing. Seeds on the windward side of the head feel the wind in full and go first;
   the head shelters the rest.

   Aloft, a seed follows Cummins et al., "A separated vortex ring underlies the flight of the dandelion"
   (Nature 562, 2018): the vortex ring held above the pappus gives it four times a solid disc's drag and
   keeps it steady, so it travels with the air, falls slowly at a constant 39.1 cm/s, stays upright with
   the seed hanging below, and does not tumble or flutter. It turns slowly about its own axis.

   The scene stages this at about 1.9 times life size (the pappus is 26 mm across here, 13.9 mm in life)
   and a sixteenth of life speed, so every speed from the papers is multiplied by 1.9 / 16.

   This runs on the CPU because it is small and stateful: about two thousand bodies, with releases,
   regrowth and culling that are awkward to express on a GPU, and a state the page can inspect. What is
   large, the filaments (twelve curves a seed) and their shadows, is built from each body's sixteen
   floats in the vertex shaders. Nothing in step() allocates. */

const STAGED = 1.9 / 16

/** Seeds are rooted this far from the centre of the head, in head radii. */
const ROOT = 0.13

/* Letting go. The wind that frees a seed bent the easy way: 0.26 mN of drag, from a seed that weighs
   6.2 µN at its terminal 39.1 cm/s, is 2.53 m/s, which staged is 0.30 m/s. That is a pointer crossing
   the head at about 600 pixels a second; it is halved here so that an ordinary pass of the pointer is
   wind enough. Seeds differ more than the measured forces' interquartile range (0.20 to 0.37 mN) would
   give: most hold to about that wind, a few riper ones let go at a sixth of it, so that a slow pass
   takes a seed or two and the number freed climbs steadily with the wind. */
const RELEASE_SPEED = 2.53 * STAGED * 0.5
const RELEASE_SPREAD: readonly [number, number] = [0.15, 1.7]
/** The wind needed grows by this much from the easy direction round to its opposite: 1, 1.6 and 2.2. */
const AGAINST = 0.6
/** Share of the wind the head keeps from a seed on its leeward side. */
const SHELTER = 0.6

/* Aloft. The fall is the paper's, with its measured spread (34.9 to 43 cm/s). */
const SINK = 0.391 * STAGED
const SINK_SPREAD: readonly [number, number] = [0.89, 1.1]
/** Seconds for a seed to take up the air's speed, and to come upright. No two seeds are alike: each
    takes from 0.7 to 1.3 times as long, and so a gust draws a clump of seeds out into a drift. */
const FOLLOW = 0.35
const FOLLOW_SPREAD: readonly [number, number] = [0.7, 1.3]
const UPRIGHT = 0.5
/** The air drawing the pappus along tips the seed by this many radians per metre a second, at most. */
const TILT = 0.5
const TILT_MOST = 0.3
/** Once the stirred air has died away a freed seed drifts on at this speed, always the same way and on
    the level, so that it leaves the picture and its fall stays the measured one. Each seed's own way
    is a little to one side of the rest, by up to STRAY, and never changes. */
const DRIFT = 0.03
const STRAY = 0.012
/** Radians a second a seed turns about its own axis, at most, either way. */
const TURN = 0.5
/** In the air a seed keeps only this much beak, in head radii, and draws it in at this rate. */
const FLIGHT_BEAK = 0.26
const BEAK_DRAW = 6
const CLEAR_OF_WALL = 0.018
/** The drop a freed seed carries dries to this share of its size, over about this many seconds, so the
    dot it casts goes with it across the wall and softens as it goes. */
const BEAD_DRIES_TO = 0.55
const BEAD_DRIES_OVER = 0.6
const LIFETIME = 40
const FADE_OUT = 2

/* Regrowth, in seconds. When the air about the head has been calm this long, every missing seed is given
   its turn: the plain ones over FILL_OVER, the bead seeds, in the order the name is written, over
   WRITE_OVER starting WRITE_AFTER later. Each takes GROW to grow. */
const CALM = 0.9
const FILL_OVER = 1.2
const WRITE_AFTER = 0.3
const WRITE_OVER = 1.6
const GROW = 0.9
/** A breath's wave of release crosses the film at this speed. */
const WAVE_SPEED = 0.26
/** A breath takes any seed grown at least this far; a younger one holds on and keeps growing. */
const BLOWABLE = 0.35
/** Under reduced motion a blow only fades the seeds out and back, each over this long. */
const STILL_FADE = 0.55

/** How many copies of one seed can be in the air at once: the one that left, and the one that grew in its
    place and left in turn. */
const COPIES = 2
/* Per seed aloft: position, velocity, axis, then these. */
const ROLL = 9
const SPIN = 10
const AGE = 11
const BEAK = 12
const OPEN = 13
const BEAD = 14
const FALL = 15
const FLIGHT_FLOATS = 16

export interface Simulation {
  readonly air: Air
  /** Instance data for the renderer, and how many instances the last step wrote. */
  readonly instances: Float32Array
  count: number
  /** How many seeds are in the air. */
  aloft: number
  /** True while anything is in the air, growing, waiting to grow or fading, or the air is moving. When
      it is false the picture cannot change and need not be drawn. */
  busy: boolean
  /** Moves the scene on by `dt` seconds and rewrites `instances`. */
  step(dt: number): void
  /** A breath lands at a point of the film: every seed lets go as its wave passes, then regrows. */
  blow(fx: number, fy: number): void
  /** Reduced motion: the pointer moves nothing, nothing flies, and a blow is a fade. */
  setStill(still: boolean): void
  /** The part of the film on view; seeds aloft are dropped once outside it. */
  setBounds(film: Rect): void
  /** Writes the head's centre and the stalk into the renderer's scene block. */
  writeScene(scene: Float32Array): void
}

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

/** The stalk's Bezier handles: how far it rises straight from its foot, how far below the head its last
    handle hangs, and how far to the side that handle bows. */
const STALK_RISE = 0.5
const STALK_ARRIVAL = 0.35
const STALK_BOW = 0.02

export function createSimulation(
  design: Design,
  camera: Camera,
  onward: Vec3,
  stalkFoot: Vec3,
): Simulation {
  const n = design.count
  const R = design.radius
  const root = Math.max(RECEPTACLE_RADIUS * 1.2, R * ROOT)
  const [hx, hy, hz] = design.head
  const [cx, cy, cz] = camera.position
  const [rx, ry, rz] = camera.right
  const [ux, uy, uz] = camera.up
  const [vx, vy, vz] = camera.forward
  const headDepth = (hx - cx) * vx + (hy - cy) * vy + (hz - cz) * vz
  const headX = ((hx - cx) * rx + (hy - cy) * ry + (hz - cz) * rz) / headDepth
  const headY = ((hx - cx) * ux + (hy - cy) * uy + (hz - cz) * uz) / headDepth
  const air = createAir(camera.right, camera.up, onward, [headX, headY, R / headDepth])
  /* Seeded: these place every filament, and the poster was captured with the same ones. */
  const fixed = seeded(n)

  /* Rooted state: how far grown, when it will sprout, when a breath's wave reaches it, whether it has
     left and waits for calm air, and the wind speed that frees it when bent the easy way. */
  const grown = new Float32Array(n).fill(1)
  const sprout = new Float32Array(n).fill(Infinity)
  const leave = new Float32Array(n).fill(Infinity)
  const waiting = new Uint8Array(n)
  const hold = new Float32Array(n)
  const opacity = new Float32Array(n).fill(1)
  const hidden = new Uint8Array(n)
  const mark = new Float32Array(n * 2)
  /* The easy direction for each seed: along the head's surface toward its top. */
  const easy = new Float32Array(n * 3)
  /* Rooted seeds are drawn far to near, so the near ones are inked over the far ones. */
  const order = Uint16Array.from({ length: n }, (_, i) => i)
  const depth = new Float32Array(n)

  for (let i = 0; i < n; i++) {
    const dx = design.direction[i * 3] as number
    const dy = design.direction[i * 3 + 1] as number
    const dz = design.direction[i * 3 + 2] as number
    depth[i] = dx * vx + dy * vy + dz * vz
    /* Straight up, less its part along the seed. A seed at the very top has no easy side. */
    const across = Math.sqrt(1 - dz * dz)
    if (across > 0.05) easy.set([(-dz * dx) / across, (-dz * dy) / across, across], i * 3)
    mark[i * 2] = fixed()
    mark[i * 2 + 1] = fixed() * Math.PI * 2
    /* The square root makes the loose seeds the rare ones. */
    hold[i] =
      RELEASE_SPEED *
      (RELEASE_SPREAD[0] + Math.sqrt(fixed()) * (RELEASE_SPREAD[1] - RELEASE_SPREAD[0]))
  }
  order.sort((a, b) => (depth[b] as number) - (depth[a] as number))

  /* Seeds aloft: COPIES slots to a seed. */
  const flying = new Uint8Array(n * COPIES)
  const flight = new Float32Array(n * COPIES * FLIGHT_FLOATS)

  const instances = new Float32Array(n * (1 + COPIES) * INSTANCE_FLOATS)
  let time = 0
  let still = false
  let bounds: Rect = { left: -1, bottom: -1, right: 1, top: 1 }
  /* Where the last sampled point lies on the film. */
  let fx = 0
  let fy = 0

  /** Writes one instance (the four vec4s of shaders/seed.vert) at `at` and returns where the next goes. */
  const emit = (
    at: number,
    tipX: number,
    tipY: number,
    tipZ: number,
    beak: number,
    axisX: number,
    axisY: number,
    axisZ: number,
    pappus: number,
    alpha: number,
    beadBack: number,
    beadSize: number,
    random: number,
    roll: number,
  ): number => {
    instances[at] = tipX
    instances[at + 1] = tipY
    instances[at + 2] = tipZ
    instances[at + 3] = beak
    instances[at + 4] = axisX
    instances[at + 5] = axisY
    instances[at + 6] = axisZ
    instances[at + 7] = pappus
    instances[at + 8] = alpha
    instances[at + 12] = beadBack
    instances[at + 13] = beadSize
    instances[at + 14] = random
    instances[at + 15] = roll
    return at + INSTANCE_FLOATS
  }

  const toFilm = (x: number, y: number, z: number) => {
    const ox = x - cx
    const oy = y - cy
    const oz = z - cz
    const far = ox * vx + oy * vy + oz * vz
    fx = (ox * rx + oy * ry + oz * rz) / far
    fy = (ox * ux + oy * uy + oz * uz) / far
  }

  const sim: Simulation = {
    air,
    instances,
    count: 0,
    aloft: 0,
    busy: false,

    step(dt) {
      air.advance(dt)
      time += dt
      let out = 0
      let aloft = 0
      let busy = air.stirring()
      /* Once the air has been calm a while, every seed that left is given its turn to grow back. */
      const calm = air.calmFor() > CALM
      /* The air is only sampled at the rooted seeds while the visitor is stirring it: what is left of
         it afterwards is too slow to matter, and must not take a seed that has just grown back. */
      const windy = busy && !still && !calm

      for (let slot = 0; slot < n; slot++) {
        const i = order[slot] as number
        const dx = design.direction[i * 3] as number
        const dy = design.direction[i * 3 + 1] as number
        const dz = design.direction[i * 3 + 2] as number
        const reach = design.reach[i] as number
        let g = grown[i] as number

        if (waiting[i] && calm) {
          waiting[i] = 0
          const turn = design.order[i] as number
          sprout[i] = time + (i < design.beads ? WRITE_AFTER + turn * WRITE_OVER : turn * FILL_OVER)
        }
        if (
          waiting[i] ||
          (leave[i] as number) < Infinity ||
          (sprout[i] as number) < Infinity ||
          hidden[i]
        )
          busy = true
        if (g < 1 && time >= (sprout[i] as number)) {
          /* Rounded as the 32-bit store will hold it: a seed a hair short of grown would be read back
             as grown, and never be seen to finish. */
          g = Math.fround(Math.min(1, g + dt / GROW))
          grown[i] = g
          if (g === 1) sprout[i] = Infinity
        }
        if (still) {
          /* No motion: a blown seed fades where it stands, and fades back when its turn comes. */
          if (time >= (leave[i] as number)) {
            hidden[i] = waiting[i] = 1
            leave[i] = Infinity
          }
          if (hidden[i] && time >= (sprout[i] as number)) {
            hidden[i] = 0
            sprout[i] = Infinity
          }
          const toward = hidden[i] ? 0 : 1
          const now = opacity[i] as number
          if (now !== toward) {
            opacity[i] = Math.min(1, Math.max(0, now + (toward ? dt : -dt) / STILL_FADE))
            busy = true
          }
        }
        if (g <= 0) continue

        const eased = smooth(g)
        const beak = (reach - root) * eased
        const tip = root + beak
        const tx = hx + dx * tip
        const ty = hy + dy * tip
        const tz = hz + dz * tip
        /* A bead forms once the growing beak has passed its place, so its dot appears where it belongs. */
        const beadAt = design.bead[i] as number
        const past = beadAt ? (tip - beadAt) / (3 * BEAD_RADIUS) : 0
        const beadSize = past > 0 ? smooth(past) * (design.beadSize[i] as number) : 0
        const open = smooth((g - 0.45) / 0.55)

        /* Letting go: its moment in a breath's wave has come, or it is full grown and the wind frees it.
           It needs a free place in the air: a seed with two copies aloft holds on. */
        const blown = time >= (leave[i] as number)
        let freed = blown
        if (blown) leave[i] = Infinity
        if (windy && !blown && g === 1) {
          toFilm(tx, ty, tz)
          air.sample(fx, fy, ty)
          const along = air.x * dx + air.y * dy + air.z * dz
          /* Only the wind across the seed bends it. */
          const wx = air.x - along * dx
          const wy = air.y - along * dy
          const wz = air.z - along * dz
          const bending = Math.sqrt(wx * wx + wy * wy + wz * wz)
          if (bending > (hold[i] as number) * 0.4) {
            const speed = Math.sqrt(air.x * air.x + air.y * air.y + air.z * air.z)
            /* 1 when the wind bends the seed toward the top of the head, -1 toward the stalk. */
            const way =
              (wx * (easy[i * 3] as number) +
                wy * (easy[i * 3 + 1] as number) +
                wz * (easy[i * 3 + 2] as number)) /
              bending
            const felt = bending * (1 - SHELTER * Math.max(0, along / speed))
            freed = felt > (hold[i] as number) * (1 + AGAINST * (1 - way))
          }
        }
        const free = flying[i * COPIES] ? (flying[i * COPIES + 1] ? -1 : 1) : 0
        if (freed && free >= 0 && !still) {
          const f = (i * COPIES + free) * FLIGHT_FLOATS
          flight[f] = tx
          flight[f + 1] = ty
          flight[f + 2] = tz
          flight[f + 3] = flight[f + 4] = flight[f + 5] = 0
          flight[f + 6] = dx
          flight[f + 7] = dy
          flight[f + 8] = dz
          flight[f + ROLL] = mark[i * 2 + 1] as number
          flight[f + SPIN] = (Math.random() - 0.5) * 2 * TURN
          flight[f + AGE] = 0
          flight[f + BEAK] = beak
          flight[f + OPEN] = open
          flight[f + BEAD] = beadSize
          flight[f + FALL] =
            SINK * (SINK_SPREAD[0] + Math.random() * (SINK_SPREAD[1] - SINK_SPREAD[0]))
          flying[i * COPIES + free] = 1
          grown[i] = 0
          leave[i] = sprout[i] = Infinity
          waiting[i] = 1
          busy = true
          continue
        }
        if (g < 1) busy = true

        out = emit(
          out,
          tx,
          ty,
          tz,
          beak,
          dx,
          dy,
          dz,
          open,
          opacity[i] as number,
          tip - beadAt,
          beadSize,
          mark[i * 2] as number,
          mark[i * 2 + 1] as number,
        )
      }

      const flightBeak = R * FLIGHT_BEAK
      const right = 1 - Math.exp(-dt / UPRIGHT)
      for (let slot = 0; slot < flying.length; slot++) {
        if (!flying[slot]) continue
        const i = Math.floor(slot / COPIES)
        const f = slot * FLIGHT_FLOATS
        let px = flight[f] as number
        let py = flight[f + 1] as number
        let pz = flight[f + 2] as number
        toFilm(px, py, pz)
        const age = (flight[f + AGE] as number) + dt
        if (
          age > LIFETIME ||
          fx < bounds.left ||
          fx > bounds.right ||
          fy < bounds.bottom ||
          fy > bounds.top
        ) {
          flying[slot] = 0
          continue
        }
        aloft++
        air.sample(fx, fy, py)
        const own = mark[i * 2] as number
        const bearing = mark[i * 2 + 1] as number
        const follow =
          1 -
          Math.exp(
            -dt / (FOLLOW * (FOLLOW_SPREAD[0] + own * (FOLLOW_SPREAD[1] - FOLLOW_SPREAD[0]))),
          )

        /* It takes up the air's velocity, plus its own steady fall and the level drift that carries it
           off. */
        const ox = air.x + onward[0] * DRIFT + Math.cos(bearing) * STRAY - (flight[f + 3] as number)
        const oy = air.y + onward[1] * DRIFT + Math.sin(bearing) * STRAY - (flight[f + 4] as number)
        const oz = air.z - (flight[f + FALL] as number) - (flight[f + 5] as number)
        const velX = (flight[f + 3] as number) + ox * follow
        let velY = (flight[f + 4] as number) + oy * follow
        const velZ = (flight[f + 5] as number) + oz * follow
        px += velX * dt
        py += velY * dt
        pz += velZ * dt
        if (py > WALL_Y - CLEAR_OF_WALL) {
          py = WALL_Y - CLEAR_OF_WALL
          velY = Math.min(velY, 0)
        }
        flight[f] = px
        flight[f + 1] = py
        flight[f + 2] = pz
        flight[f + 3] = velX
        flight[f + 4] = velY
        flight[f + 5] = velZ

        /* It comes upright and stays there, tipped a little the way the air is drawing its pappus. */
        const lean = Math.min(TILT, TILT_MOST / (Math.sqrt(ox * ox + oy * oy) + 1e-6))
        let ax = flight[f + 6] as number
        let ay = flight[f + 7] as number
        let az = flight[f + 8] as number
        ax += (ox * lean - ax) * right
        ay += (oy * lean - ay) * right
        az += (1 - az) * right
        const length = 1 / Math.sqrt(ax * ax + ay * ay + az * az)
        ax *= length
        ay *= length
        az *= length
        flight[f + 6] = ax
        flight[f + 7] = ay
        flight[f + 8] = az

        const roll = (flight[f + ROLL] as number) + (flight[f + SPIN] as number) * dt
        const beak =
          (flight[f + BEAK] as number) +
          (flightBeak - (flight[f + BEAK] as number)) * (1 - Math.exp(-BEAK_DRAW * dt))
        /* A seed taken before its pappus had opened opens it in the air. */
        const open = Math.min(1, (flight[f + OPEN] as number) + dt)
        flight[f + ROLL] = roll
        flight[f + AGE] = age
        flight[f + BEAK] = beak
        flight[f + OPEN] = open

        /* As the beak draws in, the bead rides its end: in the air it hangs below the pappus. */
        const beadAt = design.bead[i] as number
        out = emit(
          out,
          px,
          py,
          pz,
          beak,
          ax,
          ay,
          az,
          open,
          Math.min(1, (LIFETIME - age) / FADE_OUT),
          Math.min((design.reach[i] as number) - beadAt, beak - BEAD_RADIUS),
          (flight[f + BEAD] as number) *
            (BEAD_DRIES_TO + (1 - BEAD_DRIES_TO) * Math.exp(-age / BEAD_DRIES_OVER)),
          own,
          roll,
        )
      }

      sim.count = out / INSTANCE_FLOATS
      sim.aloft = aloft
      sim.busy = busy || aloft > 0
    },

    blow(bx, by) {
      air.breathe(bx, by)
      for (let i = 0; i < n; i++) {
        /* A seed that has barely sprouted holds on and keeps growing. One that has not sprouted yet
           waits for calm air again, so the name is rewritten from the start, in order. */
        const g = grown[i] as number
        if (hidden[i] || (g > 0 && g < BLOWABLE)) continue
        if (!g) {
          sprout[i] = Infinity
          waiting[i] = 1
          continue
        }
        const reach = design.reach[i] as number
        toFilm(
          hx + (design.direction[i * 3] as number) * reach,
          hy + (design.direction[i * 3 + 1] as number) * reach,
          hz + (design.direction[i * 3 + 2] as number) * reach,
        )
        leave[i] = time + Math.hypot(fx - bx, fy - by) / WAVE_SPEED + Math.random() * 0.09
      }
      sim.busy = true
    },

    setStill(value) {
      if (still === value) return
      still = value
      air.settle()
      flying.fill(0)
      grown.fill(1)
      sprout.fill(Infinity)
      leave.fill(Infinity)
      waiting.fill(0)
      hidden.fill(0)
      opacity.fill(1)
    },

    setBounds(film) {
      /* Room for a whole seed past the edge before it is dropped. */
      const margin = (R * 0.6) / headDepth
      bounds = {
        left: film.left - margin,
        bottom: film.bottom - margin,
        right: film.right + margin,
        top: film.top + margin,
      }
    },

    writeScene(scene) {
      scene[SCENE.head] = hx
      scene[SCENE.head + 1] = hy
      scene[SCENE.head + 2] = hz
      scene[SCENE.head + 3] = R
      /* The stalk rises straight from its foot and arrives under the head, ending at the top of the
         receptacle. It does not move. */
      scene.set([hx + stalkFoot[0], hy + stalkFoot[1], hz + stalkFoot[2]], SCENE.stalk)
      scene.set(
        [hx + stalkFoot[0], hy + stalkFoot[1], hz + stalkFoot[2] + STALK_RISE],
        SCENE.stalk + 4,
      )
      scene.set([hx - STALK_BOW, hy, hz - STALK_ARRIVAL], SCENE.stalk + 8)
      scene.set([hx, hy, hz + RECEPTACLE_RADIUS], SCENE.stalk + 12)
    },
  }
  sim.step(0)
  return sim
}
