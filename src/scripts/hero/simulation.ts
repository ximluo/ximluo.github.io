import type { Camera, Rect } from "./camera"
import { INSTANCE_FLOATS, SCENE } from "./renderer"
import { BEAD_RADIUS, RECEPTACLE_RADIUS, WALL_Y, type Design } from "./solve"
import { seeded, type Vec3 } from "./vec"
import { createAir, PLUCKING_GUST, type Air } from "./wind"

/* The seeds as bodies. Every seed of the design has a place on the head, and up to two copies of itself
   in the air (the one a breath took, and its replacement if that is blown too):

     rooted   pivots at the receptacle. The air leans it, a spring brings it back, and its bead (so its
              dot of the name) goes with it. Air faster than its hold pulls it off.
     aloft    a free body with drag: it is carried by the air, sinks slowly, hangs pappus-up like a
              pendulum and turns about its own axis. It is dropped once it leaves the view.
     growing  a new seed lengthening from the receptacle into the empty place, its pappus opening last.

   The whole head also rides the stalk, a softer spring, and stands a little taller when it is bare.

   This runs on the CPU because it is small and stateful: about two thousand bodies, a few springs each,
   with releases, regrowth and culling that are awkward to express on a GPU, and a state the page can
   inspect. What is large, the filaments (twelve curves a seed) and their shadows, is built from each
   body's sixteen floats in the vertex shaders. Nothing in step() allocates. */

/** Seeds are rooted this far from the centre of the head, in head radii. */
const ROOT = 0.13

/* Rooted seeds. Lean is in radians per metre a second of wind; springs in hertz. */
const SWAY_GIVE = 0.085
const SWAY_HERTZ: readonly [number, number] = [1.3, 2.3]
const SWAY_DAMPING = 0.2
/** A filament's end bends this many metres per metre a second of air across it, up to a limit. */
const FILAMENT_GIVE = 0.0045
const FILAMENT_LIMIT = 0.009
/** Air this fast pulls an ordinary seed off: a range, drawn per seed. A ripe seed goes at `RIPE_HOLD`. */
const HOLD: readonly [number, number] = [1.25, 3.5]
const RIPE_HOLD = PLUCKING_GUST * 0.62

/* The head on its stalk. */
const HEAD_GIVE = 0.02
const HEAD_HERTZ = 0.6
const HEAD_DAMPING = 0.28
/** How much taller the bare head stands, in metres. */
const BARE_LIFT = 0.009
/** A breath knocks the head back at this speed. */
const BREATH_KNOCK = 0.09

/** The stalk's Bezier handles: how far it rises straight from its foot, how far below the head its last
    handle hangs, and how far to the side that handle bows. */
const STALK_RISE = 0.5
const STALK_ARRIVAL = 0.35
const STALK_BOW = 0.02

/* Seeds aloft. No two are alike: each one's drag, sink and swing are spread about these by its own
   random number, so a stream of them never moves as one sheet. */
const DRAG = 1.8
const SINK = 0.03
const PENDULUM_HERTZ = 0.75
const PENDULUM_DAMPING = 0.3
const SPREAD = 0.7
/** How far the relative wind tips a flying seed off upright, and how hard it is spun as it lets go. */
const FLIGHT_TILT = 1.0
const TUMBLE = 3
/** A seed leaves with this share of the air's speed, at least and at most; drag supplies the rest. */
const LEAVE_WITH: readonly [number, number] = [0.2, 0.55]
/** In the air a seed keeps only this much beak, in head radii, and draws it in at this rate. */
const FLIGHT_BEAK = 0.26
const BEAK_DRAW = 9
const CLEAR_OF_WALL = 0.018
const LIFETIME = 16
const FADE_OUT = 1.5

/* Regrowth, in seconds. */
const GROW = 0.95
/** A seed lost to the wind is replaced after this long, plus up to as much again. */
const REPLACE_AFTER = 1.3
/** After a blow the head stays bare a moment; then the plain seeds return over `FILL_OVER`, and the bead
    seeds, in the order the name is written, over `WRITE_OVER` starting `WRITE_AFTER` later. */
const BARE_FOR = 1.25
const FILL_OVER = 1.5
const WRITE_AFTER = 0.45
const WRITE_OVER = 2.0
/** A breath's wave of release crosses the film at this speed. */
const WAVE_SPEED = 0.26
/** Under reduced motion a blow only fades the seeds out and back, each over this long. */
const STILL_FADE = 0.55

/* Per seed aloft: position, velocity, axis, the axis's rate of change, lean, then these. */
const ROLL = 15
const SPIN = 16
const AGE = 17
const BEAK = 18
const OPEN = 19
const BEAD = 20
const FLIGHT_FLOATS = 21
/** How many copies of one seed can be in the air at once: the one a breath took, and the one that grew
    in its place and was blown in turn. */
const COPIES = 2
/** A breath takes any seed grown at least this far; a younger one holds on and keeps growing. */
const BLOWABLE = 0.35

export interface Simulation {
  readonly air: Air
  /** Instance data for the renderer, and how many instances the last step wrote. */
  readonly instances: Float32Array
  count: number
  /** True while anything is in the air, growing or fading. */
  busy: boolean
  /** Moves the scene on by `dt` seconds and rewrites `instances`. */
  step(dt: number): void
  /** A breath lands at a point of the film: every seed lets go as its wave passes, then regrows. */
  blow(fx: number, fy: number): void
  /** Reduced motion: the air is still, nothing sways or flies, and a blow is a fade. */
  setStill(still: boolean): void
  /** The part of the film on view; seeds aloft are dropped once outside it. */
  setBounds(film: Rect): void
  /** Writes the head's centre and the stalk into the renderer's scene block. */
  writeScene(scene: Float32Array): void
}

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

export function createSimulation(
  design: Design,
  camera: Camera,
  breeze: Vec3,
  stalkFoot: Vec3,
): Simulation {
  const n = design.count
  const R = design.radius
  const root = Math.max(RECEPTACLE_RADIUS * 1.2, R * ROOT)
  const [cx, cy, cz] = camera.position
  const [rx, ry, rz] = camera.right
  const [ux, uy, uz] = camera.up
  const [vx, vy, vz] = camera.forward
  const headDepth =
    (design.head[0] - cx) * vx + (design.head[1] - cy) * vy + (design.head[2] - cz) * vz
  const air = createAir(breeze, design.head, camera.right, camera.up)
  /* Seeded: these place every filament, and the poster was captured with the same ones. */
  const fixed = seeded(n)

  /* Rooted state. */
  const grown = new Float32Array(n).fill(1)
  const sprout = new Float32Array(n).fill(Infinity)
  const leave = new Float32Array(n).fill(Infinity)
  const hold = new Float32Array(n)
  const sway = new Float32Array(n * 4)
  const hertz = new Float32Array(n)
  const bend = new Float32Array(n * 3)
  const opacity = new Float32Array(n).fill(1)
  const hidden = new Uint8Array(n)
  const mark = new Float32Array(n * 2)
  /* Two unit vectors across each seed's rest direction: the plane it sways in. */
  const across = new Float32Array(n * 6)
  /* Rooted seeds are drawn far to near, so the near ones are inked over the far ones. */
  const order = Uint16Array.from({ length: n }, (_, i) => i)
  const depth = new Float32Array(n)

  for (let i = 0; i < n; i++) {
    const dx = design.direction[i * 3] as number
    const dy = design.direction[i * 3 + 1] as number
    const dz = design.direction[i * 3 + 2] as number
    depth[i] = dx * vx + dy * vy + dz * vz
    const k = 1 / Math.max(1 + dz, 0.02)
    across.set([1 - dx * dx * k, -dx * dy * k, -dx], i * 6)
    across.set([-dx * dy * k, 1 - dy * dy * k, -dy], i * 6 + 3)
    mark[i * 2] = fixed()
    mark[i * 2 + 1] = fixed() * Math.PI * 2
    hertz[i] = SWAY_HERTZ[0] + fixed() * (SWAY_HERTZ[1] - SWAY_HERTZ[0])
    hold[i] = HOLD[0] + fixed() * (HOLD[1] - HOLD[0])
  }
  order.sort((a, b) => (depth[b] as number) - (depth[a] as number))

  /* Seeds aloft: COPIES slots to a seed. */
  const aloft = new Uint8Array(n * COPIES)
  const flight = new Float32Array(n * COPIES * FLIGHT_FLOATS)

  const instances = new Float32Array(n * (1 + COPIES) * INSTANCE_FLOATS)
  const head = new Float32Array(6)
  let time = 0
  let still = false
  let rooted = n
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
    leanX: number,
    leanY: number,
    leanZ: number,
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
    instances[at + 8] = leanX
    instances[at + 9] = leanY
    instances[at + 10] = leanZ
    instances[at + 11] = alpha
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
    busy: false,

    step(dt) {
      const plucking = air.advance(dt)
      time += dt
      let out = 0
      let busy = false

      /* The head on its stalk: pushed by the air at its centre, lifted by what it has lost. */
      const hx0 = design.head[0]
      const hy0 = design.head[1]
      const hz0 = design.head[2]
      toFilm(hx0, hy0, hz0)
      air.sample(hx0, hy0, hz0, fx, fy)
      const stiff = (2 * Math.PI * HEAD_HERTZ) ** 2
      const damp = 2 * HEAD_DAMPING * 2 * Math.PI * HEAD_HERTZ
      const lift = still ? 0 : BARE_LIFT * (1 - rooted / n)
      for (let a = 0; a < 3; a++) {
        const push = (a === 0 ? air.x : a === 1 ? air.y : air.z) * HEAD_GIVE + (a === 2 ? lift : 0)
        head[a + 3] =
          (head[a + 3] as number) +
          (stiff * (push - (head[a] as number)) - damp * (head[a + 3] as number)) * dt
        head[a] = (head[a] as number) + (head[a + 3] as number) * dt
      }
      const hx = hx0 + (head[0] as number)
      const hy = hy0 + (head[1] as number)
      const hz = hz0 + (head[2] as number)

      /* A plucking gust finds a few ripe seeds: their hold drops below what it will bring. */
      if (plucking)
        for (let k = 2 + Math.floor(Math.random() * 3); k > 0; k--)
          hold[Math.floor(Math.random() * n)] = RIPE_HOLD

      rooted = 0
      for (let slot = 0; slot < n; slot++) {
        const i = order[slot] as number
        const dx = design.direction[i * 3] as number
        const dy = design.direction[i * 3 + 1] as number
        const dz = design.direction[i * 3 + 2] as number
        const reach = design.reach[i] as number
        let g = grown[i] as number

        /* A seed waiting for its moment to leave or to sprout keeps the scene awake. */
        if ((leave[i] as number) < Infinity || (sprout[i] as number) < Infinity) busy = true
        if (g < 1 && time >= (sprout[i] as number)) {
          g = Math.min(1, g + dt / GROW)
          grown[i] = g
          if (g === 1) sprout[i] = Infinity
          busy = true
        }
        if (still) {
          /* No motion: a blown seed fades where it stands, and fades back when its turn comes. */
          if (time >= (leave[i] as number)) {
            hidden[i] = 1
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
          if (hidden[i]) busy = true
        }
        if (g <= 0) continue
        rooted += g

        /* The air where the seed's tip rests. */
        const px = hx + dx * reach
        const py = hy + dy * reach
        const pz = hz + dz * reach
        toFilm(px, py, pz)
        air.sample(px, py, pz, fx, fy)
        const wx = air.x
        const wy = air.y
        const wz = air.z

        /* Sway: the wind across the seed leans it, a damped spring rights it. */
        const s = i * 4
        const e = i * 6
        const omega = 2 * Math.PI * (hertz[i] as number)
        for (let a = 0; a < 2; a++) {
          const lean =
            SWAY_GIVE *
            (wx * (across[e + a * 3] as number) +
              wy * (across[e + a * 3 + 1] as number) +
              wz * (across[e + a * 3 + 2] as number))
          sway[s + 2 + a] =
            (sway[s + 2 + a] as number) +
            (omega * omega * (lean - (sway[s + a] as number)) -
              2 * SWAY_DAMPING * omega * (sway[s + 2 + a] as number)) *
              dt
          sway[s + a] = (sway[s + a] as number) + (sway[s + 2 + a] as number) * dt
        }
        const sa = sway[s] as number
        const sb = sway[s + 1] as number
        let ax = dx + sa * (across[e] as number) + sb * (across[e + 3] as number)
        let ay = dy + sa * (across[e + 1] as number) + sb * (across[e + 4] as number)
        let az = dz + sa * (across[e + 2] as number) + sb * (across[e + 5] as number)
        const length = 1 / Math.sqrt(ax * ax + ay * ay + az * az)
        ax *= length
        ay *= length
        az *= length

        /* The filaments trail the air, a little behind it. */
        const follow = 1 - Math.exp(-9 * dt)
        const b = i * 3
        bend[b] = (bend[b] as number) + (wx * FILAMENT_GIVE - (bend[b] as number)) * follow
        bend[b + 1] =
          (bend[b + 1] as number) + (wy * FILAMENT_GIVE - (bend[b + 1] as number)) * follow
        bend[b + 2] =
          (bend[b + 2] as number) + (wz * FILAMENT_GIVE - (bend[b + 2] as number)) * follow

        const eased = smooth(g)
        const beak = (reach - root) * eased
        const tip = root + beak
        const tx = hx + ax * tip
        const ty = hy + ay * tip
        const tz = hz + az * tip

        /* A bead forms once the growing beak has passed its place, so its dot appears where it belongs. */
        const beadAt = design.bead[i] as number
        const past = beadAt ? (tip - beadAt) / (3 * BEAD_RADIUS) : 0
        const beadSize = past > 0 ? smooth(past) : 0
        const open = smooth((g - 0.45) / 0.55)

        /* Letting go: its moment in a breath's wave has come, or it is full grown and the air is simply
           too fast for it. It needs a free place in the air: a seed with two copies aloft holds on. */
        const blown = time >= (leave[i] as number)
        const free = aloft[i * COPIES] ? (aloft[i * COPIES + 1] ? -1 : 1) : 0
        if (blown) {
          leave[i] = Infinity
          /* If it cannot go after all, it carries on as it was: growing, or grown. */
          if (free < 0) sprout[i] = g < 1 ? 0 : Infinity
        }
        if (
          !still &&
          free >= 0 &&
          (blown || (g === 1 && wx * wx + wy * wy + wz * wz > (hold[i] as number) ** 2))
        ) {
          const f = (i * COPIES + free) * FLIGHT_FLOATS
          const keep = LEAVE_WITH[0] + (LEAVE_WITH[1] - LEAVE_WITH[0]) * Math.random()
          flight[f] = tx
          flight[f + 1] = ty
          flight[f + 2] = tz
          flight[f + 3] = wx * keep
          flight[f + 4] = wy * keep
          flight[f + 5] = wz * keep
          flight[f + 6] = ax
          flight[f + 7] = ay
          flight[f + 8] = az
          for (let a = 0; a < 3; a++) {
            flight[f + 9 + a] = (Math.random() - 0.5) * TUMBLE
            flight[f + 12 + a] = bend[b + a] as number
          }
          flight[f + ROLL] = mark[i * 2 + 1] as number
          flight[f + SPIN] = (Math.random() - 0.5) * 2.6
          flight[f + AGE] = 0
          flight[f + BEAK] = beak
          flight[f + OPEN] = open
          flight[f + BEAD] = beadSize
          aloft[i * COPIES + free] = 1
          grown[i] = 0
          sway.fill(0, s, s + 4)
          hold[i] = HOLD[0] + Math.random() * (HOLD[1] - HOLD[0])
          if (!blown) sprout[i] = time + REPLACE_AFTER * (1 + Math.random())
          continue
        }

        out = emit(
          out,
          tx,
          ty,
          tz,
          beak,
          ax,
          ay,
          az,
          open,
          bend[b] as number,
          bend[b + 1] as number,
          bend[b + 2] as number,
          opacity[i] as number,
          tip - beadAt,
          beadSize,
          mark[i * 2] as number,
          mark[i * 2 + 1] as number,
        )
      }

      const flightBeak = R * FLIGHT_BEAK
      for (let slot = 0; slot < aloft.length; slot++) {
        if (!aloft[slot]) continue
        busy = true
        const i = Math.floor(slot / COPIES)
        const f = slot * FLIGHT_FLOATS
        /* Three unlike numbers from the seed's one: how it differs from the average seed. */
        const own = mark[i * 2] as number
        const light = 1 + SPREAD * (own - 0.5)
        const loose = 1 + SPREAD * (((own * 7.13) % 1) - 0.5)
        const pendulum = 2 * Math.PI * PENDULUM_HERTZ * (1 + SPREAD * (((own * 3.71) % 1) - 0.5))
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
          aloft[slot] = 0
          continue
        }
        air.sample(px, py, pz, fx, fy)

        /* Drag pulls its velocity toward the air's; it sinks slowly through still air. */
        const catchUp = 1 - Math.exp(-DRAG * light * dt)
        const ox = air.x - (flight[f + 3] as number)
        const oy = air.y - (flight[f + 4] as number)
        const oz = air.z - SINK * loose - (flight[f + 5] as number)
        const velX = (flight[f + 3] as number) + ox * catchUp
        let velY = (flight[f + 4] as number) + oy * catchUp
        const velZ = (flight[f + 5] as number) + oz * catchUp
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

        /* It hangs like a pendulum: upright in still air, tipped the way the air drags its pappus. */
        let gx = ox * FLIGHT_TILT
        let gy = oy * FLIGHT_TILT
        let gz = 1 + oz * FLIGHT_TILT
        const upright = 1 / Math.sqrt(gx * gx + gy * gy + gz * gz)
        gx *= upright
        gy *= upright
        gz *= upright
        let ax = flight[f + 6] as number
        let ay = flight[f + 7] as number
        let az = flight[f + 8] as number
        const swing = pendulum * pendulum
        const settle = 2 * PENDULUM_DAMPING * pendulum
        const turnX =
          (flight[f + 9] as number) + (swing * (gx - ax) - settle * (flight[f + 9] as number)) * dt
        const turnY =
          (flight[f + 10] as number) +
          (swing * (gy - ay) - settle * (flight[f + 10] as number)) * dt
        const turnZ =
          (flight[f + 11] as number) +
          (swing * (gz - az) - settle * (flight[f + 11] as number)) * dt
        ax += turnX * dt
        ay += turnY * dt
        az += turnZ * dt
        const length = 1 / Math.sqrt(ax * ax + ay * ay + az * az)
        ax *= length
        ay *= length
        az *= length
        flight[f + 6] = ax
        flight[f + 7] = ay
        flight[f + 8] = az
        flight[f + 9] = turnX
        flight[f + 10] = turnY
        flight[f + 11] = turnZ

        const follow = 1 - Math.exp(-9 * dt)
        const limit = FILAMENT_LIMIT / FILAMENT_GIVE
        for (let a = 0; a < 3; a++) {
          const across = Math.max(-limit, Math.min(limit, a === 0 ? ox : a === 1 ? oy : oz))
          flight[f + 12 + a] =
            (flight[f + 12 + a] as number) +
            (across * FILAMENT_GIVE - (flight[f + 12 + a] as number)) * follow
        }
        const roll = (flight[f + ROLL] as number) + (flight[f + SPIN] as number) * dt
        const beak =
          (flight[f + BEAK] as number) +
          (flightBeak - (flight[f + BEAK] as number)) * (1 - Math.exp(-BEAK_DRAW * dt))
        /* A seed taken before its pappus had opened opens it in the air. */
        const open = Math.min(1, (flight[f + OPEN] as number) + 2 * dt)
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
          flight[f + 12] as number,
          flight[f + 13] as number,
          flight[f + 14] as number,
          Math.min(1, (LIFETIME - age) / FADE_OUT),
          Math.min((design.reach[i] as number) - beadAt, beak - BEAD_RADIUS),
          flight[f + BEAD] as number,
          mark[i * 2] as number,
          roll,
        )
      }

      sim.count = out / INSTANCE_FLOATS
      sim.busy = busy
    },

    blow(bx, by) {
      air.breathe(bx, by)
      /* The breath knocks the head back, away from the viewer and down the breeze. */
      if (!still) {
        head[3] = (head[3] as number) + breeze[0] * BREATH_KNOCK
        head[4] = (head[4] as number) + BREATH_KNOCK
      }
      for (let i = 0; i < n; i++) {
        /* A seed that has barely sprouted holds on and keeps growing. One that has not sprouted yet
           waits its turn again, so the name is rewritten from the start, in order. */
        const g = grown[i] as number
        if (hidden[i] || (g > 0 && g < BLOWABLE)) continue
        const reach = design.reach[i] as number
        toFilm(
          design.head[0] + (design.direction[i * 3] as number) * reach,
          design.head[1] + (design.direction[i * 3 + 1] as number) * reach,
          design.head[2] + (design.direction[i * 3 + 2] as number) * reach,
        )
        const wave = Math.hypot(fx - bx, fy - by) / WAVE_SPEED + Math.random() * 0.09
        if (g) leave[i] = time + wave
        const turn = design.order[i] as number
        sprout[i] =
          time +
          BARE_FOR +
          (i < design.beads ? WRITE_AFTER + turn * WRITE_OVER : turn * FILL_OVER) +
          (still ? 0 : Math.random() * 0.12)
      }
    },

    setStill(value) {
      still = air.calm = value
      if (!value) return
      aloft.fill(0)
      grown.fill(1)
      sprout.fill(Infinity)
      leave.fill(Infinity)
      sway.fill(0)
      bend.fill(0)
      head.fill(0)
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
      const hx = design.head[0] + (head[0] as number)
      const hy = design.head[1] + (head[1] as number)
      const hz = design.head[2] + (head[2] as number)
      scene[SCENE.head] = hx
      scene[SCENE.head + 1] = hy
      scene[SCENE.head + 2] = hz
      scene[SCENE.head + 3] = R
      /* The stalk is planted where it always is and rises straight; its upper end arrives from below
         wherever the head is now, so the head's sway bends it. It ends at the top of the receptacle. */
      for (let a = 0; a < 3; a++) {
        const foot = (design.head[a] as number) + (stalkFoot[a] as number)
        scene[SCENE.stalk + a] = foot
        scene[SCENE.stalk + 4 + a] = foot + (a === 2 ? STALK_RISE : 0)
      }
      scene[SCENE.stalk + 8] = hx - STALK_BOW
      scene[SCENE.stalk + 9] = hy
      scene[SCENE.stalk + 10] = hz - STALK_ARRIVAL
      scene[SCENE.stalk + 12] = hx
      scene[SCENE.stalk + 13] = hy
      scene[SCENE.stalk + 14] = hz + RECEPTACLE_RADIUS
    },
  }
  return sim
}
