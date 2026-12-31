import { afterLoadIdle, reducedMotion } from "../page"
import { Dandelion } from "./dandelion"
import { Letters } from "./letters"
import {
  CLIMB,
  footLayout,
  layoutFor,
  moonOf,
  paint,
  paintPlants,
  SPECIES,
  type Layout,
  type Plant,
} from "./painting"
import { depthAt } from "./land"
import { gardenPerches } from "./perches"
import { clamp, mix, smooth } from "./random"
import { BENDS, createRenderer } from "./renderer"
import type { Root } from "./strokes"

/* The garden: the hero on Home, and the strip of the same meadow at the foot of every page. It is an oil
   painting made of strokes, with a dandelion clock in front of it. A breeze
   moves through it. The pointer bends the flowers it passes, brushes seeds loose and roughens the letters it passes;
   a click blows the dandelion, plants a flower where it lands on the grass, or, on the sun, lets it set. Seeds that land grow flowers too, and all of them are there on the next visit. */

/** The coarse grid the air is kept on. */
const AIR = { width: 64, height: 36 } as const

/** Repaints of the strokes a second in a plain breeze, and once nobody has touched the page for a while,
    which saves a laptop's battery and is hardly seen in so slow a wind. */
const REPAINTS = 30
const IDLE_REPAINTS = 15
const IDLE_AFTER = 6000
const MAX_PLANTS = 30
/** How many of them a page's foot shows. */
const FEW = 6
const STORE = "garden"
/** The most pixels the strokes are painted at, and the most the finished picture is shown at. */
const PAINT_PIXELS = 2_600_000
const SHOW_PIXELS = 6_000_000
const TAP_SLOP = 12
/** Steps from the deepest blue to white that the meadow is printed in. */
const INKS = 4
/** How far the picture takes to thin out into the page, in CSS pixels. */
const HERO_FADE = 84
const FOOT_FADE = 44

function remembered(): Plant[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORE) ?? "[]")
    if (!Array.isArray(saved)) return []
    return saved
      .filter(
        (entry): entry is [number, number, number, number] =>
          Array.isArray(entry) && entry.length === 4 && entry.every(Number.isFinite),
      )
      .slice(-MAX_PLANTS)
      .map(([x, y, species, seed]) => ({ x, y, species: Math.abs(species) % SPECIES, seed }))
  } catch {
    return []
  }
}

function mount(root: HTMLElement): void {
  const canvas = root.querySelector("canvas")
  const blow = root.querySelector<HTMLButtonElement>("[data-blow]")
  const sundial = root.querySelector<HTMLButtonElement>("[data-sun]")
  const foot = root.dataset["garden"] === "foot"
  const gl = canvas?.getContext("webgl2", {
    alpha: true,
    antialias: false,
    depth: false,
    powerPreference: "high-performance",
  })
  if (!canvas || !blow || !gl) return

  let renderer = createRenderer(gl, { inks: INKS })
  let layout: Layout = foot ? footLayout(0.9) : layoutFor(1.6)
  /* CSS pixels to one unit of the picture, and how far down the picture the canvas begins. */
  let unit = 1
  let top = 0
  let width = 0
  let height = 0

  const plants = remembered()
  const letters = new Letters(root, root.querySelectorAll<HTMLElement>("[data-letter]"))
  let replant = true
  const plant = ({ x, y }: Root): void => {
    plants.push({
      x,
      y,
      species: Math.floor(Math.random() * SPECIES),
      seed: Math.floor(Math.random() * 1e9),
      birth: clock,
    })
    if (plants.length > MAX_PLANTS) plants.shift()
    replant = true
    try {
      const saved = plants.map((entry) => [entry.x, entry.y, entry.species, entry.seed])
      localStorage.setItem(STORE, JSON.stringify(saved))
    } catch {
      /* Private windows may refuse; the garden then lasts as long as the page. */
    }
  }
  const dandelion = new Dandelion(layout, (at) => {
    /* One seed in six takes. */
    if (promised > 0 || Math.random() < 1 / 6) plant(at)
    promised = Math.max(0, promised - 1)
  })

  /* The wind: a coarse grid of velocities over the hero, stirred by the pointer and dying away. */
  const air = new Float32Array(AIR.width * AIR.height * 2)
  let gust = 0
  const cellAt = (x: number, y: number): number => {
    const i = Math.round(clamp(x / layout.half / 2 + 0.5) * (AIR.width - 1))
    const j = Math.round(clamp(((y - top) * unit) / height) * (AIR.height - 1))
    return (j * AIR.width + i) * 2
  }
  const airAt = (x: number, y: number) => {
    const cell = cellAt(x, y)
    return [air[cell] ?? 0, air[cell + 1] ?? 0] as const
  }
  const stir = (x: number, y: number, vx: number, vy: number, reach: number): void => {
    for (let j = 0; j < AIR.height; j++)
      for (let i = 0; i < AIR.width; i++) {
        const dx = ((i / (AIR.width - 1)) * 2 - 1) * layout.half - x
        const dy = top + ((j / (AIR.height - 1)) * height) / unit - y
        const share = Math.exp(-(dx * dx + dy * dy) / (reach * reach))
        if (share < 0.02) continue
        const cell = (j * AIR.width + i) * 2
        air[cell] = mix(air[cell] ?? 0, vx, share * 0.5)
        air[cell + 1] = mix(air[cell + 1] ?? 0, vy, share * 0.5)
      }
    gust = Math.max(gust, Math.hypot(vx, vy))
  }

  /* What the pointer's air pushes: a grid of damped springs, each a stretch of the picture. */
  const bends = new Float32Array(BENDS.width * BENDS.height * 2)
  const speeds = new Float32Array(bends.length)
  let swaying = false
  const push = (x: number, y: number, vx: number, vy: number): void => {
    for (let j = 0; j < BENDS.height; j++)
      for (let i = 0; i < BENDS.width; i++) {
        const dx = (((i + 0.5) / BENDS.width) * 2 - 1) * layout.half - x
        const dy = top + (((j + 0.5) / BENDS.height) * height) / unit - y
        const share = Math.exp(-(dx * dx) / 0.0075 - (dy * dy) / 0.012) * 0.3
        if (share < 0.004) continue
        const cell = (j * BENDS.width + i) * 2
        speeds[cell] = mix(speeds[cell] ?? 0, clamp(vx * 1.2, -2.6, 2.6), share)
        speeds[cell + 1] = mix(speeds[cell + 1] ?? 0, clamp(vy * 1.2, -2.6, 2.6), share)
      }
    swaying = true
  }
  /** Moves the springs on; false once they are at rest. */
  const spring = (dt: number): boolean => {
    let most = 0
    for (let cell = 0; cell < bends.length; cell++) {
      let speed = speeds[cell] ?? 0
      let bend = bends[cell] ?? 0
      if (speed === 0 && bend === 0) continue
      speed += (-38 * bend - 4.6 * speed) * dt
      bend = clamp(bend + speed * dt, -0.5, 0.5)
      speeds[cell] = speed
      bends[cell] = bend
      most = Math.max(most, Math.abs(bend), Math.abs(speed) * 0.15)
    }
    if (most > 0.002) return true
    bends.fill(0)
    speeds.fill(0)
    return false
  }

  const pointer = { x: 0, y: 0, time: -Infinity, downX: 0, downY: 0, inside: false }

  let clock = 0
  let sincePaint = Infinity
  let sinceShed = 0
  let evening = false
  /** How far night has fallen, 0 to 1. */
  let night = 0
  /** Seeds whose landing is sure to grow a flower. */
  let promised = 0
  let detail = 1
  let slow = 0
  let onScreen = false
  let lastTouch = performance.now()
  let greeted = false
  let lost = false
  let request = 0
  let last = 0

  const fit = (): void => {
    if (!width || !height || lost) return
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(SHOW_PIXELS / (width * height)))
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    const share = Math.min(1, Math.sqrt(PAINT_PIXELS / (canvas.width * canvas.height)))
    renderer.resize({
      width: canvas.width,
      height: canvas.height,
      half: layout.half,
      top,
      span: height / unit,
      /* A little finer on a phone and at a page's foot, where the picture is smaller. */
      grain: Math.max(2, Math.round((foot || width < 600 ? 2 : 2.5) * ratio)),
      /* The hero thins out into the page at its bottom, a page's foot at its top. */
      fade: foot ? [FOOT_FADE * ratio, 0] : [0, Math.min(height * 0.1, HERO_FADE) * ratio],
      detail: share * detail,
    })
  }

  const arrange = (): void => {
    if (!width || !height || lost) return
    unit = foot ? 520 : height
    top = 1 - height / unit
    layout = foot ? footLayout(width / 2 / unit) : layoutFor(width / height)
    const painting = paint(layout)
    renderer.setLayer(0, painting.strokes)
    replant = true
    dandelion.setLayout(layout)
    fit()
    gardenPerches.set(
      root,
      painting.perches.map(({ x, y }) => ({ x: width / 2 + x * unit, y: (y - top) * unit })),
    )
    const { head, sun } = layout
    const lay = (button: HTMLElement | null, x: number, y: number, r: number) => {
      if (!button) return
      Object.assign(button.style, {
        left: `${width / 2 + (x - r) * unit}px`,
        top: `${(y - r - top) * unit}px`,
        width: `${r * 2 * unit}px`,
        height: `${r * 2 * unit}px`,
      })
    }
    lay(blow, head.x, head.y, head.radius * 1.05)
    const light = evening ? moonOf(layout) : sun
    lay(sundial, light.x, light.y, Math.max(sun.radius * 1.5, 24 / unit))
    letters.measure()
    repaint()
    show()
  }

  /** Everything night moves, from the one number it is kept as, so the moon and its glow, which are drawn in
      different passes, are always in the same place: how dark it is, and how far down the sun and the moon
      are. The sun is gone before the moon shows. */
  const sky = () => ({
    dark: smooth(0, 1, night),
    sunDrop: smooth(0, 0.55, night) * 0.2,
    moonDrop: (1 - smooth(0.5, 1, night)) * CLIMB,
  })

  const repaint = (): void => {
    if (replant) {
      /* The foot of a page is the near part of the same meadow, so it shows the last few flowers planted
         there. */
      const here = foot ? plants.filter(({ y }) => y > layout.ground).slice(-FEW) : plants
      renderer.setLayer(1, paintPlants(here, layout))
    }
    replant = false
    renderer.setBends(bends)
    const { sunDrop, moonDrop } = sky()
    renderer.paint(clock, reducedMotion.matches ? 0 : 1, [sunDrop, moonDrop - CLIMB])
    sincePaint = 0
  }

  const show = (): void => {
    dandelion.draw(night)
    const moon = moonOf(layout)
    const { moonDrop, dark } = sky()
    renderer.show(
      dandelion.lines,
      dandelion.count,
      [moon.x, moon.y + moonDrop, dark],
      foot ? [0, 0, 0] : [layout.head.x, layout.head.y, layout.head.radius],
    )
    root.dataset["live"] = ""
  }

  const tick = (now: number): void => {
    request = 0
    const frame = last ? (now - last) / 1000 : 1 / 60
    last = now
    const dt = Math.min(frame, 1 / 24)
    clock += dt
    sincePaint += dt
    sinceShed += dt

    /* Frames that keep running long lower the resolution the strokes are painted at. */
    if (frame > 1 / 26 && frame < 0.3) slow++
    else slow = Math.max(0, slow - 0.5)
    if (slow > 24 && detail > 0.5) {
      detail *= 0.75
      slow = 0
      fit()
      sincePaint = Infinity
    }

    if (gust > 0) {
      const keep = Math.exp(-dt * 2.6)
      gust *= keep
      for (let i = 0; i < air.length; i++) air[i] = (air[i] ?? 0) * keep
      if (gust < 0.02) {
        gust = 0
        air.fill(0)
      }
    }
    /* The breeze waits for a full head, or the seeds it takes would keep the rest from growing back. */
    if (sinceShed > 5 && dandelion.whole) {
      sinceShed = 0
      dandelion.shed()
    }
    dandelion.step(dt, airAt)
    for (const [x, y] of dandelion.aloft()) letters.disturb(x, y, 0.62)
    letters.step(dt)
    if (swaying) swaying = spring(dt)
    const goal = evening ? 1 : 0
    const turning = night !== goal
    night = evening ? Math.min(1, night + dt / 4) : Math.max(0, night - dt / 4)

    const idle = now - lastTouch > IDLE_AFTER && !turning
    const rate = idle ? IDLE_REPAINTS : REPAINTS
    if (swaying || turning || sincePaint >= 1 / rate - 0.004) {
      repaint()
      show()
    } else if (turning || dandelion.busy) show()
    wake()
  }

  const wake = (): void => {
    if (request) return
    if (lost || !onScreen || document.hidden || reducedMotion.matches) {
      last = 0
      return
    }
    request = requestAnimationFrame(tick)
  }

  const place = (event: PointerEvent | MouseEvent): Root => {
    const box = root.getBoundingClientRect()
    return {
      x: (event.clientX - box.left - box.width / 2) / unit,
      y: top + (event.clientY - box.top) / unit,
    }
  }

  root.addEventListener(
    "pointermove",
    (event) => {
      const { x, y } = place(event)
      const seconds = (event.timeStamp - pointer.time) / 1000
      if (seconds > 0 && seconds < 0.12 && !reducedMotion.matches) {
        const vx = clamp((x - pointer.x) / Math.max(seconds, 0.008), -3.2, 3.2)
        const vy = clamp((y - pointer.y) / Math.max(seconds, 0.008), -3.2, 3.2)
        stir(x, y, vx, vy, 0.085)
        push(x, y, vx, vy)
        dandelion.brush(x, y, vx, vy)
        letters.disturb(x, y, 1)
      }
      lastTouch = performance.now()
      Object.assign(pointer, { x, y, time: event.timeStamp, inside: true })
    },
    { passive: true },
  )
  root.addEventListener("pointerleave", () => (pointer.inside = false))
  root.addEventListener("pointercancel", () => (pointer.inside = false))
  root.addEventListener("pointerdown", (event) => {
    pointer.downX = event.clientX
    pointer.downY = event.clientY
  })
  blow.addEventListener("click", (event) => {
    if (reducedMotion.matches) return
    const keyed = event.detail === 0
    if (
      !keyed &&
      Math.hypot(event.clientX - pointer.downX, event.clientY - pointer.downY) > TAP_SLOP
    )
      return
    const { head } = layout
    const from = keyed ? { x: head.x + head.radius, y: head.y } : place(event)
    dandelion.blow(from.x, from.y)
    stir(from.x - 0.1, from.y, -1.5, -0.3, 0.2)
  })
  root.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest("button, a")) return
    if (Math.hypot(event.clientX - pointer.downX, event.clientY - pointer.downY) > TAP_SLOP) return
    const at = place(event)
    /* The flower opens under the pointer, so its root is a little below. */
    if (at.y > (foot ? layout.ground - 0.05 : layout.horizon + 0.03) && !reducedMotion.matches)
      plant({ x: at.x, y: Math.min(at.y + mix(0.02, 0.13, depthAt(at.y, layout.horizon)), 1.12) })
  })
  /* The butterfly has carried pollen here (src/scripts/butterfly.ts). */
  root.addEventListener("pollen", (event) => {
    const { x, y } = (event as CustomEvent<Root>).detail
    const spot = {
      x: (x - width / 2) / unit + (Math.random() - 0.5) * 0.16,
      y: top + y / unit + 0.1,
    }
    plant({ x: spot.x, y: clamp(spot.y, layout.ground + 0.02, 1.08) })
  })
  /* The sun sets and the moon rises; pressing the moon brings the day back. The button goes where the next
     press is, and says what it does. */
  sundial?.addEventListener("click", () => {
    evening = !evening
    sundial.setAttribute("aria-label", evening ? "Bring back the day" : "Let the sun set")
    const { x, y } = evening ? moonOf(layout) : layout.sun
    const r = sundial.offsetWidth / 2
    Object.assign(sundial.style, {
      left: `${width / 2 + x * unit - r}px`,
      top: `${(y - top) * unit - r}px`,
    })
    if (!reducedMotion.matches) return
    night = evening ? 1 : 0
    repaint()
    show()
  })

  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault()
    lost = true
    delete root.dataset["live"]
  })
  canvas.addEventListener("webglcontextrestored", () => {
    lost = false
    renderer = createRenderer(gl, { inks: INKS })
    arrange()
    wake()
  })
  document.addEventListener("visibilitychange", wake)
  reducedMotion.addEventListener("change", () => {
    arrange()
    wake()
  })
  new ResizeObserver(([entry]) => {
    if (!entry) return
    width = entry.contentRect.width
    height = entry.contentRect.height
    arrange()
  }).observe(root)
  new IntersectionObserver(([entry]) => {
    onScreen = entry?.isIntersecting ?? false
    /* Reaching the foot of a page stirs the air there enough for a few seeds, once. */
    if (foot && onScreen && !greeted) {
      greeted = true
      for (let i = 0; i < 3; i++) setTimeout(() => dandelion.shed(), 900 + i * 420)
    }
    wake()
  }).observe(root)
  blow.hidden = false
  if (sundial) sundial.hidden = false
  if (!reducedMotion.matches && !foot) {
    void letters.open().then(() => letters.measure())
    /* One gust crosses the field as the page opens, which shows what the garden does: it bends the grass,
       takes some seeds, and the first to land grows a flower. */
    const began = performance.now() + 1500
    const cross = (now: number) => {
      const t = (now - began) / 1300
      if (t > 1) return
      if (t >= 0 && onScreen) {
        const x = layout.half * (1.1 - 2.2 * t)
        for (const y of [0.3, 0.6, 0.82, 0.97]) push(x, y, -1.5, 0.1)
        stir(x, 0.45, -0.9, -0.1, 0.25)
        if (promised === 0 && x < layout.head.x) {
          promised = 1
          dandelion.scatter(6)
        }
      }
      requestAnimationFrame(cross)
    }
    requestAnimationFrame(cross)
  }
}

afterLoadIdle(() => {
  for (const root of document.querySelectorAll<HTMLElement>("[data-garden]"))
    try {
      mount(root)
    } catch (error) {
      /* A GPU that cannot build the shaders keeps the still picture; the reason is left on the element. */
      root.dataset["failed"] = String(error)
    }
})
