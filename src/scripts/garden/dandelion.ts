import type { Layout } from "./painting"
import type { Root } from "./strokes"
import { clamp, mix, mulberry, noise, smooth } from "./random"
import { LINE_STRIDE } from "./renderer"

/* The dandelion clock: hairs as thin as the screen allows, white where the light reaches them and blue round
   the back. It has lost some seeds on the side the wind takes them. Seeds hold still on the head
   until air moves them. A freed seed is carried by the wind and sinks slowly, upright under its parachute;
   where it touches the ground, `land` is told, and once the air has been calm the head grows back. */

const HAIRS = 28
type Vector = [number, number, number]

/** Lines a seed takes at most: its stalk, its fruit and its hairs, each in two pieces. */
const LINES = HAIRS * 2 + 4
/** The light comes from high on the left, a little in front. */
const LIGHT: Vector = [-0.66, -0.52, 0.54]
/** Where the wind has already been: seeds are few around here. */
const BARE: Vector = [-0.74, 0.5, 0.45]
/** Seconds of calm before the head grows back. */
const CALM = 2.5
/** Fall speed of a seed in still air, in hero heights a second. */
const SINK = 0.06

const enum State {
  Held,
  Loosening,
  Flying,
  Gone,
}

interface Seed {
  state: State
  /** Where it sits on the head, as a direction from the centre. */
  readonly seat: Vector
  /** Where the parachute joins the stalk, and which way the parachute faces. */
  at: Vector
  axis: Vector
  side: Vector
  velocity: Vector
  /** Seconds until a loosened seed lets go, or until a gone one starts to grow back. */
  wait: number
  /** 0 to 1, as it grows. */
  size: number
  /** How large it is drawn; a flying seed may drift toward the viewer. */
  scale: number
  /** How long its stalk is, and how far it bows. */
  readonly reach: number
  readonly bow: number
  readonly nearness: number
  readonly ground: number
  readonly hairs: readonly { angle: number; spread: number; length: number; fine: number }[]
}

const unit = (v: Vector): Vector => {
  const length = Math.hypot(...v) || 1
  return [v[0] / length, v[1] / length, v[2] / length]
}
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const upright = (side: Vector, axis: Vector): Vector => {
  const d = dot(side, axis)
  return unit([side[0] - axis[0] * d, side[1] - axis[1] * d, side[2] - axis[2] * d])
}

export type AirAt = (x: number, y: number) => readonly [number, number]

export class Dandelion {
  readonly lines: Float32Array
  count = 0
  /** Seeds in the air. */
  flying = 0
  private readonly seeds: Seed[] = []
  private readonly random = mulberry(23)
  private quiet = 0
  private time = 0
  private layout: Layout
  private readonly land: (at: Root) => void
  /** Specks of pollen. */
  private readonly pollen: number

  constructor(layout: Layout, land: (at: Root) => void) {
    const count = layout.bare ? 90 : 190
    this.pollen = layout.bare ? 14 : 34
    this.lines = new Float32Array((count * LINES + this.pollen * 2 + 90) * LINE_STRIDE)
    this.layout = layout
    this.land = land
    const { random } = this
    for (let i = 0; i < count; i++) {
      const y = 1 - ((i + 0.5) / count) * 2
      const ring = Math.sqrt(1 - y * y)
      const turn = i * 2.399963
      const loose = () => (random() - 0.5) * 0.3
      const seat = unit([
        Math.cos(turn) * ring + loose(),
        y + loose(),
        Math.sin(turn) * ring + loose(),
      ])
      if (random() < smooth(0.62, 0.93, dot(seat, BARE)) * 0.92) continue
      const seed: Seed = {
        state: State.Held,
        seat,
        at: [0, 0, 0],
        axis: seat,
        side: [1, 0, 0],
        velocity: [0, 0, 0],
        wait: 0,
        size: 1,
        scale: 1,
        reach: mix(0.84, 1.07, Math.sqrt(random())),
        bow: (random() - 0.5) * 0.2,
        nearness: mix(0.75, 1.55, random()),
        ground: random(),
        hairs: Array.from({ length: HAIRS }, (_, k) => ({
          angle: ((k + (random() - 0.5) * 0.7) / HAIRS) * Math.PI * 2,
          spread: mix(0.95, 1.66, random()),
          length: mix(0.22, 0.34, random()),
          fine: mix(0.45, 1, random()),
        })),
      }
      this.seeds.push(seed)
      this.seatSeed(seed)
    }
    this.seeds.sort((a, b) => a.seat[2] - b.seat[2])
  }

  setLayout(layout: Layout): void {
    this.layout = layout
    for (const seed of this.seeds) if (seed.state !== State.Flying) this.seatSeed(seed)
  }

  /** Whether anything will look different next frame. */
  get busy(): boolean {
    return this.seeds.some(({ state }) => state !== State.Held) || this.quiet < 0.1
  }

  /** Whether every seed is on the head. */
  get whole(): boolean {
    return this.seeds.every(({ state }) => state === State.Held)
  }

  /** Where the flying seeds are. */
  *aloft(): Generator<Vector> {
    for (const { state, at } of this.seeds) if (state === State.Flying) yield at
  }

  private seatSeed(seed: Seed): void {
    const { head } = this.layout
    const reach = head.radius * 0.74 * seed.reach
    const [x, y, z] = seed.seat
    seed.at = [head.x + x * reach, head.y + y * reach * 0.97, z * reach]
    seed.axis = [...seed.seat]
    seed.side = upright(Math.abs(y) < 0.9 ? [0, 1, 0] : [1, 0, 0], seed.axis)
    seed.velocity = [0, 0, 0]
    seed.scale = 1
  }

  private loosen(seed: Seed, wait: number, velocity: Vector): void {
    seed.state = State.Loosening
    seed.wait = wait
    seed.velocity = velocity
    this.quiet = 0
  }

  /** A breath at a point takes seeds around it, the nearest first and away from it; the rest of the head
      stays, so it takes a few breaths to bare it. */
  blow(x: number, y: number): void {
    for (const seed of this.seeds) {
      if (seed.state !== State.Held || this.random() < 0.45) continue
      if (Math.hypot(seed.at[0] - x, seed.at[1] - y) > this.layout.head.radius * 0.42) continue
      const dx = seed.at[0] - x
      const dy = seed.at[1] - y
      const far = Math.hypot(dx, dy) + 0.02
      const push = mix(0.35, 0.95, this.random())
      this.loosen(seed, far * 1.5 + this.random() * 0.45, [
        (dx / far) * push * 0.7 - 0.5 * push,
        (dy / far) * push * 0.5 - 0.34 * push,
        0,
      ])
    }
  }

  /** The pointer passing at a speed: it frees the seeds it brushes. */
  brush(x: number, y: number, vx: number, vy: number): void {
    const speed = Math.hypot(vx, vy)
    if (speed < 0.9) return
    const reach = Math.min(0.02 + speed * 0.009, 0.042)
    for (const seed of this.seeds) {
      if (seed.state !== State.Held || seed.seat[2] < -0.35) continue
      if (Math.hypot(seed.at[0] - x, seed.at[1] - y) > reach || this.random() < 0.82) continue
      const carry = 0.28 / Math.max(speed, 1)
      this.loosen(seed, this.random() * 0.12, [vx * carry, vy * carry - 0.08, 0])
    }
  }

  /** A gust takes a scattering of seeds from all over the head. */
  scatter(count: number): void {
    const held = this.seeds.filter(({ state }) => state === State.Held)
    for (let i = 0; i < count && held.length > 0; i++) {
      const [seed] = held.splice(Math.floor(this.random() * held.length), 1)
      if (seed) this.loosen(seed, i * 0.07, [-0.5 - this.random() * 0.3, -0.12 * this.random(), 0])
    }
  }

  /** The breeze takes one seed, from the side it blows toward. */
  shed(): void {
    const held = this.seeds.filter(({ state, seat }) => state === State.Held && seat[0] < -0.2)
    const seed = held[Math.floor(this.random() * held.length)]
    if (seed) this.loosen(seed, 0, [-0.12, -0.13, 0])
  }

  step(dt: number, airAt: AirAt): void {
    this.time += dt
    this.quiet += dt
    this.flying = 0
    const { half, ground: nearest } = this.layout
    for (const seed of this.seeds) {
      if (seed.state === State.Loosening) {
        seed.wait -= dt
        if (seed.wait <= 0) seed.state = State.Flying
      }
      if (seed.state === State.Gone) {
        if (seed.wait > 0) {
          seed.size = Math.max(0, seed.size - dt * 1.6)
          if (this.quiet > CALM && seed.size === 0) seed.wait -= dt
        } else {
          if (seed.size === 0) this.seatSeed(seed)
          seed.size = Math.min(1, seed.size + dt * 0.9)
          if (seed.size === 1) seed.state = State.Held
        }
      }
      if (seed.state !== State.Flying) continue
      this.flying++
      this.quiet = 0
      const { at, velocity } = seed
      const swirl = noise(at[0] * 3 + this.time * 0.35, at[1] * 3 + seed.ground * 4) - 0.5
      const lift = noise(at[0] * 2.4 + 30, at[1] * 2.4 - this.time * 0.3 + seed.ground * 3) - 0.5
      const air = airAt(at[0], at[1])
      const ease = Math.min(1, dt * 1.5)
      velocity[0] += (-0.135 * seed.nearness + swirl * 0.22 + air[0] * 0.55 - velocity[0]) * ease
      velocity[1] += (SINK * seed.nearness + lift * 0.2 + air[1] * 0.55 - velocity[1]) * ease
      at[0] += velocity[0] * dt
      at[1] += velocity[1] * dt
      seed.scale += (seed.nearness - seed.scale) * Math.min(1, dt * 0.5)

      /* The parachute rides above its fruit and leans the way it is blown. */
      const goal = unit([velocity[0] * 1.6 + swirl * 0.5, -1, lift * 0.9])
      const turn = Math.min(1, dt * 1.7)
      seed.axis = unit([
        mix(seed.axis[0], goal[0], turn),
        mix(seed.axis[1], goal[1], turn),
        mix(seed.axis[2], goal[2], turn),
      ])
      const spin = dt * 0.5 * (seed.ground - 0.5)
      const across = cross(seed.axis, seed.side)
      seed.side = upright(
        [
          seed.side[0] + across[0] * spin,
          seed.side[1] + across[1] * spin,
          seed.side[2] + across[2] * spin,
        ],
        seed.axis,
      )

      const foot = at[1] - seed.axis[1] * this.layout.head.radius * 0.6 * seed.scale
      const ground = mix(nearest, 1.02, seed.ground)
      const footX = at[0] - seed.axis[0] * this.layout.head.radius * 0.6 * seed.scale
      if (foot > ground || at[0] < -half - 0.2 || at[0] > half + 0.2 || at[1] < -0.35) {
        if (foot > ground && Math.abs(footX) < half) this.land({ x: footX, y: ground })
        seed.state = State.Gone
        seed.wait = 0.2 + this.random() * 2.2
      }
    }
  }

  /** Writes every line of the clock, front seeds last. */
  draw(night = 0): void {
    this.count = 0
    const { head, half, horizon } = this.layout
    const { lines } = this
    const line = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      width: number,
      strength: number,
      tone = 1,
    ): void => {
      const o = this.count++ * LINE_STRIDE
      lines[o] = x0
      lines[o + 1] = y0
      lines[o + 2] = x1
      lines[o + 3] = y1
      lines[o + 4] = width
      lines[o + 5] = strength
      lines[o + 6] = tone
    }

    /* The stalk, thickening a little toward the ground and paler down the side the light is on. */
    const foot = this.layout.bare ? 1.03 : 1.01
    const bow = head.radius * 0.42
    const steps = 26
    const stalk = (t: number): [number, number] => [
      head.x + Math.sin(t * Math.PI * 0.66) * bow,
      mix(head.y, foot, t),
    ]
    for (let i = 0; i < steps; i++) {
      const [x0, y0] = stalk(i / steps)
      const [x1, y1] = stalk((i + 1.1) / steps)
      const width = mix(0.0032, 0.0056, i / steps)
      const tone = mix(0.62, 0.36, i / steps)
      line(x0, y0, x1, y1, width, 0.99, tone)
      line(x0 - width * 0.24, y0, x1 - width * 0.24, y1, width * 0.34, 0.8, tone + 0.3)
    }
    /* The bracts, folded back down the stalk, and the button the seeds sit on. */
    for (let i = 0; i < 9; i++) {
      const a = mix(0.2, Math.PI - 0.2, i / 8)
      const r = head.radius * mix(0.13, 0.19, (i * 0.37) % 1)
      const x = head.x + Math.cos(a) * r * 0.75
      line(head.x, head.y + r * 0.2, x, head.y + r * (0.45 + Math.sin(a) * 0.7), 0.0016, 0.85, 0.5)
    }
    const button = head.radius * 0.066
    const seat = () => {
      for (let i = -5; i <= 5; i++) {
        const w = Math.sqrt(1 - (i / 5.6) ** 2) * button
        const y = head.y + (i / 5) * button * 0.86
        line(head.x - w, y, head.x + w, y, button * 0.24, 0.99, mix(0.6, 0.24, (i + 5) / 10))
      }
    }

    let seated = false
    for (const seed of this.seeds) {
      /* The button hides the seeds behind it and is hidden by the ones in front. */
      if (!seated && seed.seat[2] > -0.1) {
        seat()
        seated = true
      }
      if (seed.size <= 0) continue
      const free = seed.state === State.Flying || (seed.state === State.Gone && seed.wait > 0)
      const r = head.radius * seed.scale
      const grown = seed.size
      const [ax, ay] = seed.axis
      /* Seeds at the back are blue and faint, seen through the ones in front of them. */
      const front = free ? 1 : clamp(seed.seat[2] * 0.62 + 0.5)
      const lit = free ? 0.9 : clamp(dot(seed.seat, LIGHT) * 0.5 + 0.56)
      const tone = clamp(mix(0.12, 1, lit) * mix(0.55, 1, front))
      const strength = (free ? grown * 0.95 : mix(0.26, 0.88, front)) * mix(0.72, 1, lit)
      /* While it grows on the head a seed rises out of the middle. */
      const held = free ? 1 : grown
      const x = free ? seed.at[0] : mix(head.x, seed.at[0], held)
      const y = free ? seed.at[1] : mix(head.y, seed.at[1], held)
      const reach = (free ? 0.6 : 0.68 * seed.reach) * r * held
      const bend = seed.bow * reach * (free ? 0.16 : 1)
      const point = (t: number): [number, number] => {
        const off = bend * 4 * t * (1 - t)
        return [x - ax * reach * t - ay * off, y - ay * reach * t + ax * off]
      }
      const [x1, y1] = point(0.42)
      const [x2, y2] = point(0.86)
      const [x3, y3] = point(1)
      line(x, y, x1, y1, 0.0007, strength * 0.72, tone)
      line(x1, y1, x2, y2, 0.0007, strength * 0.56, tone * 0.86)
      line(x2, y2, x3, y3, 0.0018 * seed.scale, strength * 0.9, tone * (free ? 0.85 : 0.62))
      const [sx, sy] = seed.side
      const other = cross(seed.axis, seed.side)
      for (const { angle, spread, length, fine } of seed.hairs) {
        const c = Math.cos(angle)
        const s = Math.sin(angle)
        const ox = sx * c + other[0] * s
        const oy = sy * c + other[1] * s
        /* Each hair leaves nearly along the stalk and curves outward until it is almost flat. */
        const first = spread * 0.6
        const l = length * r * grown
        const mx = x + (ax * Math.cos(first) + ox * Math.sin(first)) * l * 0.42
        const my = y + (ay * Math.cos(first) + oy * Math.sin(first)) * l * 0.42
        const ex = mx + (ax * Math.cos(spread) + ox * Math.sin(spread)) * l * 0.58
        const ey = my + (ay * Math.cos(spread) + oy * Math.sin(spread)) * l * 0.58
        line(x, y, mx, my, 0.00058, strength * 0.6 * fine, tone)
        line(mx, my, ex, ey, 0.00046, strength * 0.48 * fine, tone)
      }
    }

    for (let i = 0; i < this.pollen; i++) {
      const a = noise(i * 7.3, 1) * 1.4 - 0.2
      const speed = mix(0.006, 0.02, noise(i * 3.1, 8))
      const rise = (noise(i * 5.7, 3) * 1.7 + this.time * speed) % 1
      const px = (a * 2 - 1) * half + Math.sin(this.time * 0.3 + i) * 0.02
      const py = mix(1, horizon - 0.22, rise)
      const s = [0.0014, 0.002, 0.0028][i % 3] as number
      /* At night the pollen is fireflies, each blinking in its own time, a bright pixel in a
         faint one. */
      const blink = Math.max(0, Math.sin(this.time * (0.9 + (i % 5) * 0.17) + i * 2.1))
      if (night > 0.5) {
        const lit = blink * blink
        line(px - s, py, px + s * 2, py, s * 3, 1.001 + lit * 0.3)
        line(px, py, px + s, py, s * 1.4, 1.12 + lit * 0.87)
      } else line(px, py, px + s, py, s, Math.sin(rise * Math.PI) * 0.6 * (1 - night), 0.9)
    }
  }
}
