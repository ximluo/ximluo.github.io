import type { SeedSprite } from "../lib/seeds"

/** The hero as the seeds see it, in CSS pixels from the hero's top left. */
export interface Frame {
  width: number
  height: number
  /** The hero's top left in page coordinates, to place pointer events without reading layout. */
  pageX: number
  pageY: number
  head: { x: number; y: number; r: number }
  /** CSS pixels per pixel of the wide render: sizes each sprite by its `scale`. */
  unit: number
}

type Kind = "drift" | "shaken" | "stream"

/** How a seed leaves the head and how it settles into the air. Speeds in CSS pixels per second. */
interface Flight {
  vx: number
  vy: number
  /** The breeze the seed settles into, and how quickly (per second): light seeds settle slowly. */
  windX: number
  drag: number
  life: number
  fadeIn: number
}

interface Seed extends Flight {
  kind: Kind
  el: HTMLImageElement
  pivotX: number
  pivotY: number
  x: number
  y: number
  /** Vertical wander and rotation, as slow sines with their own rates and phases. */
  wander: number
  wanderRate: number
  angle: number
  spin: number
  sway: number
  swayRate: number
  phase: number
  age: number
  peak: number
}

/* Lengths are in head radii (per second, per second squared), so the air feels alike on every layout.
   The stream instead scales with the wall left of the head, so it takes about four seconds to cross. */
const SINK = 0.03
const WANDER = [0.05, 0.14] as const
const MAX_SPEED = 2.6
const POINTER_REACH = 0.9
const POINTER_PUSH = 2.4
const POINTER_CARRY = 1.1
const POINTER_FASTEST = 4
const SHAKE_SPEED = 1.4
/* Times in seconds. A frame after a long pause counts as this long at most, so nothing jumps. */
const MAX_STEP = 1 / 20
const SHAKE_EVERY = 0.2
const STREAM_SECONDS = 1
/* A blow sends this many seeds from the head where the hero is widest, fewer from a smaller one. At
   most this many seeds drift, are loose, or are in the air at all. */
const STREAM_SEEDS = 56
const DRIFT_ALIVE = 3
const LOOSE_ALIVE = 10
const MOST_ALIVE = 80

const between = (low: number, high: number) => low + Math.random() * (high - low)

/** A point on the side of the head that faces the wall, at a fraction of its radius from the centre. */
function offHead(head: Frame["head"], reach: number): { x: number; y: number } {
  const angle = between(0.55, 1.45) * Math.PI
  return { x: head.x + Math.cos(angle) * reach, y: head.y + Math.sin(angle) * reach }
}

/** Loose seeds in the hero's air: a few drift on their own, the pointer pushes them like a breeze, and a
    blow sends a stream off the head. One requestAnimationFrame loop moves them with transform and
    opacity only, and it stops whenever nothing is in the air or the hero cannot be seen. */
export class Air {
  readonly #layer: HTMLElement
  readonly #sprites: readonly SeedSprite[]
  readonly #widestHead: number
  #loaded: SeedSprite[] = []
  #loading: Promise<void> | undefined
  #frame: Frame | undefined
  #seeds: Seed[] = []
  #spare: HTMLImageElement[] = []
  /** Seconds until each queued stream seed leaves the head. */
  #queue: number[] = []
  #pointer = { x: 0, y: 0, vx: 0, vy: 0, time: 0, inside: false, lastShake: 0 }
  #running = false
  #drifting = false
  #request = 0
  #lastTick = 0
  #driftTimer = 0

  /** `widestHead` is the head's radius in CSS pixels where the hero is widest. */
  constructor(layer: HTMLElement, sprites: readonly SeedSprite[], widestHead: number) {
    this.#layer = layer
    this.#sprites = sprites
    this.#widestHead = widestHead
  }

  get ready(): boolean {
    return this.#loaded.length > 0
  }

  /** Fetches and decodes the sprites once, however often it is asked; a sprite that fails is left out. */
  load(): Promise<void> {
    this.#loading ??= this.#fetch()
    return this.#loading
  }

  async #fetch(): Promise<void> {
    const decoded = await Promise.allSettled(
      this.#sprites.map(async (sprite) => {
        const image = new Image()
        image.src = sprite.src
        await image.decode()
        return sprite
      }),
    )
    this.#loaded = decoded.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    )
    this.#scheduleDrift()
  }

  setFrame(frame: Frame): void {
    this.#frame = frame
  }

  /** Whether the hero is on screen in a visible tab. Off, the loop and the drift timer stop. */
  setRunning(running: boolean): void {
    this.#running = running
    if (running) this.#wake()
    else {
      cancelAnimationFrame(this.#request)
      this.#request = 0
      this.#lastTick = 0
    }
    this.#scheduleDrift()
  }

  /** Whether seeds drift and shake loose on their own; off under reduced motion. */
  setDrifting(drifting: boolean): void {
    this.#drifting = drifting
    this.#scheduleDrift()
  }

  /** The full blow: a stream of seeds leaves the head over about a second. */
  blow(): void {
    const frame = this.#frame
    if (!frame || !this.ready) return
    const size = frame.head.r / this.#widestHead
    const count = Math.round(STREAM_SEEDS * Math.min(1, Math.max(0.6, size)))
    for (let i = 0; i < count; i++) this.#queue.push((i / count) * STREAM_SECONDS * between(0.8, 1))
    this.#wake()
  }

  /** Takes every seed out of the air and drops the stream still waiting to leave the head. */
  clear(): void {
    for (const seed of this.#seeds) {
      seed.el.hidden = true
      this.#spare.push(seed.el)
    }
    this.#seeds = []
    this.#queue = []
  }

  movePointer(pageX: number, pageY: number, time: number): void {
    const frame = this.#frame
    if (!frame) return
    const x = pageX - frame.pageX
    const y = pageY - frame.pageY
    const pointer = this.#pointer
    const dt = (time - pointer.time) / 1000
    if (pointer.inside && dt > 0 && dt < 0.1) {
      /* A short average, so one jittery event does not fling the seeds, and a cap for a pointer that
         jumps. */
      pointer.vx += ((x - pointer.x) / dt - pointer.vx) * 0.5
      pointer.vy += ((y - pointer.y) / dt - pointer.vy) * 0.5
      const speed = Math.hypot(pointer.vx, pointer.vy)
      const fastest = POINTER_FASTEST * frame.head.r
      if (speed > fastest) {
        pointer.vx *= fastest / speed
        pointer.vy *= fastest / speed
      }
    }
    Object.assign(pointer, { x, y, time, inside: true })
    this.#shake(time / 1000)
    this.#wake()
  }

  leavePointer(): void {
    Object.assign(this.#pointer, { inside: false, vx: 0, vy: 0 })
  }

  /** Brushing across the head shakes a seed loose now and then, where the pointer passes. */
  #shake(now: number): void {
    const frame = this.#frame
    const pointer = this.#pointer
    if (!frame || !this.#drifting || !this.#running || !this.ready) return
    const { r } = frame.head
    const speed = Math.hypot(pointer.vx, pointer.vy) / r
    const onHead = Math.hypot(pointer.x - frame.head.x, pointer.y - frame.head.y) < r * 0.95
    if (!onHead || speed < SHAKE_SPEED || now - pointer.lastShake < SHAKE_EVERY) return
    if (this.#count("shaken") + this.#count("drift") >= LOOSE_ALIVE) return
    pointer.lastShake = now
    this.#spawn("shaken", pointer.x + between(-8, 8), pointer.y + between(-8, 8), {
      vx: pointer.vx * 0.25 + between(-0.3, -0.1) * r,
      vy: pointer.vy * 0.25 + between(-0.2, 0.05) * r,
      windX: between(-0.18, -0.08) * r,
      drag: between(0.5, 0.8),
      life: between(5, 8),
      fadeIn: between(0.3, 0.6),
    })
  }

  #scheduleDrift(): void {
    clearTimeout(this.#driftTimer)
    if (!this.#running || !this.#drifting || !this.ready) return
    this.#driftTimer = window.setTimeout(
      () => {
        const frame = this.#frame
        if (frame && this.#count("drift") < DRIFT_ALIVE) {
          /* Off the side of the head that faces the wall, as if the breeze had plucked it. */
          const { r } = frame.head
          const from = offHead(frame.head, between(0.7, 0.95) * r)
          this.#spawn("drift", from.x, from.y, {
            vx: between(-0.3, -0.12) * r,
            vy: between(-0.1, 0.04) * r,
            windX: between(-0.18, -0.08) * r,
            drag: between(0.5, 0.8),
            life: between(9, 13),
            fadeIn: between(0.6, 1.2),
          })
          this.#wake()
        }
        this.#scheduleDrift()
      },
      between(3500, 7000),
    )
  }

  #count(kind: Kind): number {
    return this.#seeds.reduce((sum, seed) => sum + (seed.kind === kind ? 1 : 0), 0)
  }

  #spawn(kind: Kind, x: number, y: number, flight: Flight): void {
    const frame = this.#frame
    const sprite = this.#loaded[Math.floor(Math.random() * this.#loaded.length)]
    if (!frame || !sprite || this.#seeds.length >= MOST_ALIVE) return
    const size = sprite.scale * frame.unit * between(0.85, 1.1)
    const el = this.#spare.pop() ?? this.#layer.appendChild(this.#makeElement())
    el.src = sprite.src
    el.style.width = `${sprite.width * size}px`
    el.style.height = `${sprite.height * size}px`
    el.style.transformOrigin = `${sprite.pivotX * size}px ${sprite.pivotY * size}px`
    el.style.opacity = "0"
    el.hidden = false
    this.#seeds.push({
      ...flight,
      kind,
      el,
      pivotX: sprite.pivotX * size,
      pivotY: sprite.pivotY * size,
      x,
      y,
      wander: between(...WANDER) * frame.head.r,
      wanderRate: between(0.6, 1.3),
      angle: between(-25, 25),
      spin: between(-10, 10),
      sway: between(4, 12),
      swayRate: between(0.8, 1.6),
      phase: between(0, Math.PI * 2),
      age: 0,
      peak: between(0.75, 1),
    })
  }

  #makeElement(): HTMLImageElement {
    const el = new Image()
    el.alt = ""
    el.decoding = "async"
    el.draggable = false
    return el
  }

  #wake(): void {
    if (this.#running && !this.#request && (this.#seeds.length || this.#queue.length))
      this.#request = requestAnimationFrame(this.#tick)
  }

  #tick = (now: number): void => {
    this.#request = 0
    const dt = this.#lastTick ? Math.min((now - this.#lastTick) / 1000, MAX_STEP) : 1 / 60
    this.#lastTick = now
    this.#release(dt)
    this.#step(dt)
    this.#render()
    if (this.#seeds.length || this.#queue.length) this.#wake()
    else this.#lastTick = 0
  }

  /** Lets go of the stream seeds whose time has come. They fly at a speed set by the wall to the left of
      the head, and rise less where the head is near the top of the hero. */
  #release(dt: number): void {
    const frame = this.#frame
    if (!frame) return
    const { head } = frame
    const lift = Math.min(1, head.y / (2 * head.r))
    const waiting: number[] = []
    for (const delay of this.#queue) {
      if (delay > dt) {
        waiting.push(delay - dt)
        continue
      }
      const from = offHead(head, Math.sqrt(between(0.15, 0.9)) * head.r)
      this.#spawn("stream", from.x, from.y, {
        vx: -between(0.3, 0.55) * head.x,
        vy: between(-0.5 * lift, 0.2) * head.r,
        windX: -between(0.04, 0.08) * head.x,
        drag: between(0.35, 0.55),
        life: between(3.4, 4.4),
        fadeIn: between(0.15, 0.35),
      })
    }
    this.#queue = waiting
  }

  #step(dt: number): void {
    const frame = this.#frame
    if (!frame) return
    const { r } = frame.head
    const pointer = this.#pointer
    const reach = POINTER_REACH * r
    const margin = r * 0.6
    /* A pointer that stops moving stops carrying air, but still nudges seeds away from it. */
    const settle = Math.exp(-6 * dt)
    pointer.vx *= settle
    pointer.vy *= settle

    this.#seeds = this.#seeds.filter((seed) => {
      seed.age += dt
      let ax = 0
      let ay = 0
      if (pointer.inside) {
        const dx = seed.x - pointer.x
        const dy = seed.y - pointer.y
        const distance = Math.hypot(dx, dy)
        if (distance < reach && distance > 0.5) {
          const near = (1 - distance / reach) ** 2
          ax += (dx / distance) * POINTER_PUSH * r * near + pointer.vx * POINTER_CARRY * near
          ay += (dy / distance) * POINTER_PUSH * r * near + pointer.vy * POINTER_CARRY * near
        }
      }
      const follow = 1 - Math.exp(-seed.drag * dt)
      const windY = SINK * r + seed.wander * Math.sin(seed.wanderRate * seed.age + seed.phase)
      seed.vx += (seed.windX - seed.vx) * follow + ax * dt
      seed.vy += (windY - seed.vy) * follow + ay * dt
      const speed = Math.hypot(seed.vx, seed.vy)
      if (speed > MAX_SPEED * r) {
        seed.vx *= (MAX_SPEED * r) / speed
        seed.vy *= (MAX_SPEED * r) / speed
      }
      seed.x += seed.vx * dt
      seed.y += seed.vy * dt

      const outside =
        seed.x < -margin ||
        seed.y < -margin ||
        seed.x > frame.width + margin ||
        seed.y > frame.height + margin
      if (seed.age < seed.life && !outside) return true
      seed.el.hidden = true
      this.#spare.push(seed.el)
      return false
    })
  }

  #render(): void {
    for (const seed of this.#seeds) {
      const t = seed.age
      const fadeOut = Math.min(1.2, seed.life * 0.3)
      const opacity =
        seed.peak * Math.min(1, t / seed.fadeIn, Math.max(0, (seed.life - t) / fadeOut))
      const angle =
        seed.angle + seed.spin * t + seed.sway * Math.sin(seed.swayRate * t + seed.phase)
      seed.el.style.transform = `translate3d(${(seed.x - seed.pivotX).toFixed(1)}px, ${(seed.y - seed.pivotY).toFixed(1)}px, 0) rotate(${angle.toFixed(2)}deg)`
      seed.el.style.opacity = opacity.toFixed(3)
    }
  }
}
