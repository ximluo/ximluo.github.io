import { afterLoadIdle, reducedMotion } from "../page"
import { compositions, FOOT, viewOf, type Composition, type View } from "./compositions"
import { createRenderer, FILAMENTS, type Renderer } from "./renderer"
import { createScene, frameScene, haloScale, type Colour, type Scene } from "./scene"

/* The live hero: mounts on the element HeroLive.astro writes, which already shows the poster. The canvas
   takes over once it has drawn the same picture, and from then on this file only decides when to draw:
   never off screen, never in a hidden tab, and under reduced motion only while a blow is fading. */

/** Device pixels drawn per CSS pixel, at most: past this the filaments gain nothing a viewer can see.
    And the most pixels drawn in all, so a very large window does not cost a very large frame. */
const MAX_PIXEL_RATIO = 2
const MAX_PIXELS = 6_000_000
/** A frame after a pause counts as this long at most, so nothing jumps. */
const MAX_STEP = 1 / 30
/** A press that travels farther than this before it lifts was a sweep of wind, not a blow. */
const TAP_SLOP = 10
/** Scrolling carries the plant through the air: this share of the page's speed is felt as a draught,
    up to a limit in metres a second. */
const SCROLL_DRAUGHT = 0.4
const DRAUGHT_LIMIT = 0.6

/* Quality steps down when frames run long: first the resolution, then filaments per pappus. Frames are
   judged a window at a time. A window slower than SLOW on average takes the next step. If a step does
   not help, the frame rate is being capped by something else (a low-power mode, say), so the step is
   undone and quality is left alone. And if the hero is a slideshow even so (software rendering), it
   stops moving altogether and behaves as it does under reduced motion: a still frame is better than a
   stutter. Times are milliseconds. */
const QUALITY: readonly { readonly scale: number; readonly filaments: number }[] = [
  { scale: 1, filaments: FILAMENTS },
  { scale: 0.8, filaments: FILAMENTS },
  { scale: 0.65, filaments: 8 },
  { scale: 0.5, filaments: 6 },
]
const WINDOW = 750
const SLOW = 1000 / 50
const HOPELESS = 1000 / 20
/** Time ignored after the loop starts or resumes, while shaders warm and the page settles; and the
    longest frame that still counts as rendering rather than as the page being busy elsewhere. */
const WARM_UP = 500
const STALL = 400

function colourOf(css: string): Colour {
  const [r = 0, g = 0, b = 0] = (css.match(/[\d.]+/g) ?? []).map(Number)
  return [r / 255, g / 255, b / 255]
}

const snapped = (expected: number, reported = expected): number =>
  Math.round(Math.abs(reported - expected) < 1 ? reported : expected)

function mount(root: HTMLElement): void {
  const canvas = root.querySelector("canvas")
  const button = root.querySelector("button")
  /* The canvas is transparent (the default): the page's wall shows through it. */
  const gl = canvas?.getContext("webgl2", { antialias: false, depth: false })
  if (!canvas || !button || !gl) return

  const scenes = new Map<Composition, Scene>()
  let renderer: Renderer
  let scene: Scene | undefined
  let view: View
  /* The hero's box: its size in CSS pixels, in device pixels, and its top left corner on the page. */
  let width = 0
  let height = 0
  let deviceWidth = 0
  let deviceHeight = 0
  let pageX = 0
  let pageY = 0

  let onScreen = false
  let lost = false
  let scrolled = false
  let scrollTop = scrollY
  let dirty = false
  let request = 0
  let last = 0

  let level = 0
  let warm = 0
  let frames = 0
  let elapsed = 0
  let before = 0
  let settled = false
  let halted = false

  /* The pointer, in CSS pixels from the hero's corner: where it is, and where and when it was last
     turned into wind. */
  const pointer = {
    x: 0,
    y: 0,
    time: 0,
    fromX: 0,
    fromY: 0,
    fromTime: -Infinity,
    downX: 0,
    downY: 0,
  }

  const still = () => halted || reducedMotion.matches
  const quality = () => QUALITY[level] as (typeof QUALITY)[number]

  /** Fits the canvas and the scene to the hero as it is now. */
  const layout = () => {
    if (!width || !height || lost) return
    const composition =
      compositions.find(({ media }) => matchMedia(media).matches) ??
      (compositions[0] as Composition)
    let next = scenes.get(composition)
    if (!next) scenes.set(composition, (next = createScene(composition)))
    scene = next
    next.simulation.setStill(still())
    view = viewOf(composition, width, height)
    next.simulation.setBounds(view.film)

    const ratio =
      Math.min(
        1,
        MAX_PIXEL_RATIO / devicePixelRatio,
        Math.sqrt(MAX_PIXELS / (deviceWidth * deviceHeight)),
      ) * quality().scale
    canvas.width = Math.round(deviceWidth * ratio)
    canvas.height = Math.round(deviceHeight * ratio)
    frameScene(
      renderer.scene,
      next,
      view.film,
      canvas.width,
      canvas.height,
      colourOf(getComputedStyle(root).color),
      (Math.min(height * FOOT.share, FOOT.most) * canvas.height) / height,
    )
    const coarse = haloScale(next, view.scale)
    renderer.resize(Math.round(width * coarse), Math.round(height * coarse))

    /* The button lies over the head. */
    const [x, y, depth] = next.head
    const radius = ((next.design.radius * 1.12) / depth) * view.scale
    Object.assign(button.style, {
      left: `${(x - view.film.left) * view.scale - radius}px`,
      top: `${(view.film.top - y) * view.scale - radius}px`,
      width: `${radius * 2}px`,
      height: `${radius * 2}px`,
    })

    const box = root.getBoundingClientRect()
    pageX = box.left + scrollX
    pageY = box.top + scrollY
    dirty = true
    wake()
  }

  const tick = (now: number) => {
    request = 0
    if (!scene) return
    const frame = last ? now - last : 0
    const dt = Math.min(frame / 1000 || 1 / 60, MAX_STEP)
    last = now
    const { simulation } = scene
    /* Coming back from a pause, whatever the page scrolled meanwhile is not wind. */
    if (!frame) scrollTop = scrollY

    /* The pointer's travel since the last frame becomes one puff of air, moving as the pointer moved. */
    if (pointer.time > pointer.fromTime && !still()) {
      const seconds = Math.max(pointer.time - pointer.fromTime, 8) / 1000
      if (seconds < 0.1) {
        const speed = scene.head[2] / view.scale / seconds
        const across = (pointer.x - pointer.fromX) * speed
        const upward = (pointer.fromY - pointer.y) * speed
        const { right, up } = scene.camera
        simulation.air.push(
          view.film.left + pointer.x / view.scale,
          view.film.top - pointer.y / view.scale,
          right[0] * across + up[0] * upward,
          right[1] * across + up[1] * upward,
          right[2] * across + up[2] * upward,
          Math.hypot(pointer.x - pointer.fromX, pointer.y - pointer.fromY) / view.scale,
        )
      }
      pointer.fromX = pointer.x
      pointer.fromY = pointer.y
      pointer.fromTime = pointer.time
    }

    /* The page scrolling up is the plant rising through the air, which it feels as a wind downward. */
    if (scrolled) {
      const speed = ((scrollY - scrollTop) / dt) * (scene.head[2] / view.scale) * SCROLL_DRAUGHT
      const down = -Math.max(-DRAUGHT_LIMIT, Math.min(DRAUGHT_LIMIT, speed))
      const { up } = scene.camera
      if (!still()) simulation.air.draught(up[0] * down, up[1] * down, up[2] * down)
      scrollTop = scrollY
      scrolled = false
    }

    simulation.step(dt)
    simulation.writeScene(renderer.scene)
    renderer.draw(simulation.instances, simulation.count, quality().filaments)
    dirty = false
    if (!root.dataset["live"]) {
      /* The first frame is the poster's own picture; from here the canvas is what is seen. */
      root.dataset["live"] = ""
      button.hidden = false
    }

    if (frame && !settled) adapt(frame)
    wake()
  }

  const adapt = (frame: number) => {
    if (frame > STALL || (warm += frame) < WARM_UP) return
    elapsed += frame
    if (++frames < 6 || elapsed < WINDOW) return
    const average = elapsed / frames
    frames = elapsed = 0
    const helped = !before || average < before * 0.9
    if (helped && average > SLOW && level < QUALITY.length - 1) {
      before = average
      level++
    } else if (helped && average <= HOPELESS) {
      before = 0
      return
    } else {
      /* The last step bought nothing, or there are no steps left. */
      if (!helped) level--
      settled = true
      halted = average > HOPELESS
    }
    layout()
  }

  /** Draws the next frame, if there is anything to see and any reason for it to differ. */
  const wake = () => {
    const moving = dirty || !still() || scene?.simulation.busy
    if (request || lost || !scene || !onScreen || document.hidden || !moving) {
      if (!request) last = warm = frames = elapsed = 0
      return
    }
    request = requestAnimationFrame(tick)
  }

  const start = () => {
    renderer = createRenderer(gl)
    layout()
  }

  const observer = new ResizeObserver(([entry]) => {
    if (!entry) return
    const size = entry.contentBoxSize[0]
    const device = entry.devicePixelContentBoxSize?.[0]
    width = size?.inlineSize ?? 0
    height = size?.blockSize ?? 0
    /* The box in device pixels is the product below, give or take the rounding the browser did when it
       snapped the box to the pixel grid. Where the browser reports that snapped size it is used, so the
       drawing buffer matches the screen pixel for pixel; a report that is further off is not believed. */
    deviceWidth = snapped(width * devicePixelRatio, device?.inlineSize)
    deviceHeight = snapped(height * devicePixelRatio, device?.blockSize)
    layout()
  })

  try {
    start()
    /* Where the browser can report the box in device pixels, the drawing buffer matches it exactly. */
    try {
      observer.observe(root, { box: "device-pixel-content-box" })
    } catch {
      observer.observe(root)
    }
  } catch (error) {
    /* A shader that will not build on this GPU: the poster stays, and the reason is left on the element. */
    root.dataset["failed"] = String(error)
    return
  }

  new IntersectionObserver(([entry]) => {
    onScreen = entry?.isIntersecting ?? false
    wake()
  }).observe(root)
  document.addEventListener("visibilitychange", wake)
  reducedMotion.addEventListener("change", layout)

  canvas.addEventListener("webglcontextlost", (event) => {
    /* Asking for the context back; until it comes, the poster shows again. */
    event.preventDefault()
    lost = true
    cancelAnimationFrame(request)
    request = 0
    delete root.dataset["live"]
    button.hidden = true
  })
  canvas.addEventListener("webglcontextrestored", () => {
    lost = false
    try {
      start()
    } catch (error) {
      root.dataset["failed"] = String(error)
    }
  })

  addEventListener(
    "scroll",
    () => {
      scrolled = true
    },
    { passive: true },
  )

  /* The pointer is wind. A finger is too, sideways: vertical drags stay the page's (touch-action: pan-y). */
  root.addEventListener(
    "pointermove",
    (event) => {
      pointer.x = event.pageX - pageX
      pointer.y = event.pageY - pageY
      pointer.time = event.timeStamp
      wake()
    },
    { passive: true },
  )
  button.addEventListener("pointerdown", (event) => {
    pointer.downX = event.pageX
    pointer.downY = event.pageY
  })
  button.addEventListener("click", (event) => {
    /* A click from the keyboard has no place: the breath lands on the middle of the head. */
    const keyed = event.detail === 0
    if (!scene) return
    if (!keyed && Math.hypot(event.pageX - pointer.downX, event.pageY - pointer.downY) > TAP_SLOP)
      return
    scene.simulation.blow(
      keyed ? scene.head[0] : view.film.left + (event.pageX - pageX) / view.scale,
      keyed ? scene.head[1] : view.film.top - (event.pageY - pageY) / view.scale,
    )
    /* Under reduced motion the loop is asleep; this frame starts the fade, which keeps it awake. */
    dirty = true
    wake()
  })
}

const root = document.querySelector<HTMLElement>("[data-hero-live]")
/* The poster is laid out with container units; where they are missing, it stays as the hero. */
if (root && CSS.supports("width", "1cqw")) afterLoadIdle(() => mount(root))
