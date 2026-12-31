import { gardenPerches } from "./garden/perches"
import { BUTTERFLIES, paintButterfly } from "./garden/painting"
import { clamp } from "./garden/random"
import { createRenderer, LINE_STRIDE } from "./garden/renderer"
import { afterLoadIdle, reducedMotion } from "./page"

/* One butterfly for the whole site, painted with the garden's own brush.

   It follows the pointer, a little behind and never under it, and settles beside it when it stops. A link or
   picture being pointed at is where it lands. A click sends it up in a flurry; a click on the butterfly
   catches it, and it comes away another colour. When the pointer has been still for a while it wanders off
   to sit on titles, pictures and flowers, and a painted flower it has sat on may seed another. In fast flight
   it drops pollen, square like the pixels the pictures break into. It keeps its colour and its place on
   screen from page to page. On a touch screen it is smaller, comes briefly to where a
   finger last tapped, and sits only on pictures and flowers, or waits off screen where there are none. */

const TOUCH = matchMedia("(hover: none)").matches
const SIZE = TOUCH ? 48 : 72
/** How far the wings are spread in each painted pose. */
const POSES = [1, 0.56, 0.14] as const
/** Which pose each beat holds, flying and sitting. */
const FLYING = [0, 1, 2, 1]
const SITTING = [0, 0, 0, 0, 0, 0, 0, 1, 2, 2, 2, 1]
const PICTURES = ".project-card__picture, .figure__picture"
const PERCHES = TOUCH ? PICTURES : `${PICTURES}, .title, .about__label, .home__heading`
const POLLEN = ["#123f70", "#2a6ca8", "#6fa6cc", "#b4d2e4", "#ffffff"]
/** Milliseconds a still pointer keeps its company. */
const COMPANY = TOUCH ? 2500 : 9000
const STORE = "butterfly"

interface Point {
  x: number
  y: number
}

function paintPoses(density: number): (kind: number) => HTMLCanvasElement[] {
  const easel = document.createElement("canvas")
  easel.width = easel.height = SIZE * density
  const gl = easel.getContext("webgl2", { antialias: false, depth: false })
  if (!gl) return () => []
  const renderer = createRenderer(gl, { clear: true })
  const span = 0.078
  const top = 0.5 - span / 2
  const { width, height } = easel
  renderer.resize({ width, height, half: span / 2, top, span, grain: 1, fade: [0, 0], detail: 1 })
  return (kind) =>
    POSES.map((open) => {
      renderer.setLayer(0, paintButterfly(0, 0.5, 0, open, kind))
      renderer.paint(0, 0)
      renderer.show(new Float32Array(LINE_STRIDE), 0, [0, 0, 0])
      const pose = document.createElement("canvas")
      pose.width = pose.height = width
      pose.getContext("2d")?.drawImage(easel, 0, 0)
      return pose
    })
}

function remembered(): { x: number; y: number; kind: number } | undefined {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(STORE) ?? "null")
    if (!Array.isArray(saved) || saved.length !== 3 || !saved.every(Number.isFinite)) return
    const [x, y, kind] = saved as [number, number, number]
    return { x, y, kind: Math.abs(Math.trunc(kind)) % BUTTERFLIES }
  } catch {
    return
  }
}

function release(): void {
  const paint = paintPoses(Math.min(devicePixelRatio, 2))
  const before = remembered()
  let kind = before?.kind ?? 0
  let poses = paint(kind)
  if (poses.length === 0) return
  const body = document.createElement("div")
  body.className = "butterfly"
  body.style.width = body.style.height = `${SIZE}px`
  body.setAttribute("aria-hidden", "true")
  body.append(...poses)
  document.body.append(body)

  const at = {
    x: scrollX + (before?.x ?? innerWidth * 0.85),
    y: scrollY + (before?.y ?? -60),
    vx: 0,
    vy: 0,
    turn: 0,
  }
  /** The pointer on screen, when it last moved, and what it is over that can be landed on. */
  const pointer = { x: 0, y: 0, time: -Infinity, over: undefined as Element | undefined }
  let perch: (Point & { garden?: HTMLElement }) | undefined
  let rest = 0
  let flurry = 0
  let spin = 0
  let clock = 0
  let shown = -1
  let dropped = 0
  let last = 0
  let request = 0

  const inView = (y: number, margin = 0) =>
    y > scrollY + margin && y < scrollY + innerHeight - margin

  /** Somewhere to sit that can be seen now, and is not where it already is. */
  const choose = (): typeof perch => {
    const places: NonNullable<typeof perch>[] = []
    for (const element of document.querySelectorAll(PERCHES)) {
      const box = element.getBoundingClientRect()
      if (!box.width) continue
      const text = !element.matches(PICTURES)
      const x = box.left + scrollX + box.width * (0.12 + Math.random() * (text ? 0.2 : 0.76))
      places.push({ x, y: box.top + scrollY + (text ? box.height * 0.08 : TOUCH ? 20 : -2) })
    }
    for (const [garden, flowers] of gardenPerches) {
      const box = garden.getBoundingClientRect()
      const seen = flowers.filter(({ y }) => inView(y + box.top + scrollY, 20))
      for (let i = 0; i < 3 && seen.length > 0; i++) {
        const { x, y } = seen[Math.floor(Math.random() * seen.length)] as Point
        places.push({ x: x + box.left + scrollX, y: y + box.top + scrollY, garden })
      }
    }
    const open = places.filter(({ x, y }) => inView(y, 20) && Math.hypot(x - at.x, y - at.y) > 90)
    return open[Math.floor(Math.random() * open.length)]
  }

  /** Where to go beside the pointer: the near top corner of what it is over, or just off its shoulder. */
  const beside = (since: number): Point => {
    if (pointer.over?.isConnected && since > 120) {
      const box = pointer.over.getBoundingClientRect()
      const small = box.height < 90
      const x = small ? box.right + 6 : clamp(pointer.x + 60, box.left + 20, box.right - 20)
      return { x: x + scrollX, y: box.top + scrollY + (small ? 2 : -2) }
    }
    const still = since > 260
    return {
      x: pointer.x + scrollX + 30 + (still ? 0 : Math.cos(clock * 3.1) * 16),
      y: pointer.y + scrollY - 28 + (still ? 0 : Math.sin(clock * 4.3) * 14),
    }
  }

  const drop = (count: number, spread: number): void => {
    for (let i = 0; i < count; i++) {
      const speck = document.createElement("i")
      const size = [4, 5, 7][Math.floor(Math.random() * 3)] ?? 5
      const x = at.x + (Math.random() - 0.5) * 16
      const y = at.y + (Math.random() - 0.5) * 12
      speck.className = "butterfly__pollen"
      speck.setAttribute("aria-hidden", "true")
      Object.assign(speck.style, {
        left: `${Math.min(x, document.documentElement.clientWidth - 10)}px`,
        top: `${y}px`,
        width: `${size}px`,
        height: `${size}px`,
        background: POLLEN[Math.floor(Math.random() * POLLEN.length)],
      })
      document.body.append(speck)
      const across = (Math.random() - 0.5) * spread
      const down = 26 + Math.random() * 34
      speck.animate(
        [
          { transform: "none", opacity: 1 },
          { transform: `translate(${across}px, ${down}px)`, opacity: 0 },
        ],
        { duration: 700 + Math.random() * 600, easing: "steps(9)" },
      ).onfinish = () => speck.remove()
    }
  }

  const tick = (now: number): void => {
    const dt = last ? Math.min((now - last) / 1000, 1 / 20) : 1 / 60
    last = now
    clock += dt
    flurry = Math.max(0, flurry - dt)
    spin = Math.max(0, spin - dt * 1.4)

    /* Left behind by a scroll, it comes back in from the edge it was lost over. */
    if (at.y < scrollY - 160) at.y = scrollY - 60
    if (at.y > scrollY + innerHeight + 160) at.y = scrollY + innerHeight + 60

    const since = now - pointer.time
    const company = since < COMPANY
    let goal: Point
    if (company) {
      perch = undefined
      goal = beside(since)
    } else {
      if (!perch || !inView(perch.y, 6)) {
        perch = choose() ?? {
          x: scrollX + innerWidth * 0.8,
          y: scrollY + (TOUCH ? -80 : innerHeight * 0.3),
        }
        rest = 0
      }
      goal = perch
    }

    const dx = goal.x - at.x
    const dy = goal.y - at.y
    const far = Math.hypot(dx, dy)
    const sitting = flurry === 0 && far < 8 && since > 260
    if (sitting) {
      at.vx = at.vy = 0
      if (!company) {
        if (rest <= 0) rest = 4 + Math.random() * 5
        rest -= dt
        if (rest <= 0) {
          /* It leaves with pollen on it, and now and then a flower comes up where it sat. */
          const { garden, x, y } = perch ?? (goal as typeof perch & Point)
          if (garden && Math.random() < 0.4) {
            const box = garden.getBoundingClientRect()
            const detail = { x: x - box.left - scrollX, y: y - box.top - scrollY }
            garden.dispatchEvent(new CustomEvent("pollen", { detail }))
          }
          perch = undefined
          drop(3, 30)
        }
      }
    } else {
      rest = 0
      const pace = Math.min(company ? 500 : 230, 35 + far * (company ? 2.1 : 1.1))
      const wobble = clamp(far / 110)
      const ease = Math.min(1, dt * (company ? 4.2 : 3))
      const up = flurry * -480
      at.vx += ((dx / (far || 1)) * pace + Math.sin(clock * 3.4) * 70 * wobble - at.vx) * ease
      at.vy += ((dy / (far || 1)) * pace + Math.sin(clock * 5.2) * 85 * wobble + up - at.vy) * ease
      at.x += at.vx * dt
      at.y += at.vy * dt
      if (Math.hypot(at.vx, at.vy) > 280 && now - dropped > 130) {
        dropped = now
        drop(1, 24)
      }
    }
    const lean = sitting ? 0.35 : clamp(at.vx / 300, -0.9, 0.9)
    at.turn += (lean - at.turn) * Math.min(1, dt * 6)

    /* The faster it goes the faster it beats. */
    const beat = Math.floor(clock * (sitting ? 9 : flurry > 0 ? 20 : company ? 13 : 9))
    const pose = (sitting ? SITTING[beat % SITTING.length] : FLYING[beat % FLYING.length]) ?? 0
    if (pose !== shown) {
      poses.forEach((canvas, index) => (canvas.style.opacity = index === pose ? "1" : "0"))
      shown = pose
    }
    const edge = document.documentElement.clientWidth - SIZE / 2
    const x = clamp(at.x, SIZE / 2, edge) - SIZE / 2
    const turned = at.turn + spin * spin * Math.PI * 4
    body.style.transform = `translate(${x}px, ${at.y - SIZE / 2}px) rotate(${turned}rad)`
    request = requestAnimationFrame(tick)
  }

  addEventListener(
    "pointermove",
    ({ clientX, clientY, timeStamp, pointerType, target }) => {
      if (pointerType !== "mouse") return
      const over =
        target instanceof Element ? target.closest("a, button:not([data-blow], [data-sun])") : null
      const landing = over?.querySelector(".project-card__picture") ?? over ?? undefined
      Object.assign(pointer, { x: clientX, y: clientY, time: timeStamp, over: landing })
    },
    { passive: true },
  )
  document.documentElement.addEventListener("pointerleave", () => (pointer.time = -Infinity))
  addEventListener(
    "pointerdown",
    ({ clientX, clientY, timeStamp, pointerType }) => {
      const caught = Math.hypot(clientX + scrollX - at.x, clientY + scrollY - at.y)
      if (caught < (pointerType === "mouse" ? 30 : 40)) {
        kind = (kind + 1) % BUTTERFLIES
        const next = paint(kind)
        body.replaceChildren(...next)
        poses = next
        shown = -1
        spin = 1
        drop(16, 130)
      } else if (caught < 160) drop(4, 60)
      if (caught < 160) flurry = 0.5
      if (pointerType !== "mouse")
        Object.assign(pointer, { x: clientX, y: clientY, time: timeStamp, over: undefined })
    },
    { passive: true },
  )
  addEventListener("pagehide", () => {
    try {
      const place = [Math.round(at.x - scrollX), Math.round(at.y - scrollY), kind]
      sessionStorage.setItem(STORE, JSON.stringify(place))
    } catch {
      /* Without storage it simply flies in again. */
    }
  })
  const wake = () => {
    cancelAnimationFrame(request)
    last = 0
    body.hidden = reducedMotion.matches
    if (!document.hidden && !reducedMotion.matches) request = requestAnimationFrame(tick)
  }
  document.addEventListener("visibilitychange", wake)
  reducedMotion.addEventListener("change", wake)
  wake()
}

if (!reducedMotion.matches) afterLoadIdle(release)
