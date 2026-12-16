import type { HeadGeometry } from "../lib/hero"
import type { SeedSprite } from "../lib/seeds"
import { afterLoadIdle, reducedMotion } from "./page"
import { Air } from "./seeds"

/* The Home hero: the pointer is a breeze, and a click blows the head bare before it grows back.
   Timings in milliseconds; the bare head holds long enough to be seen before it grows back. */
const BLOW_IN = 600
const BLOWN_FOR = 4000
const REGROW = 1500
const EASE_IN_OUT = "cubic-bezier(0.45, 0, 0.55, 1)"
const EASE_OUT = "var(--ease-out)"
/* Keeps the button's focus ring inside the hero, which clips what overflows it. */
const RING_ROOM = 6

/** A state of the dandelion laid over the name render, cloned from its template on demand. */
class State {
  readonly #template: HTMLTemplateElement
  #picture: HTMLElement | null = null
  #img: HTMLImageElement | null = null

  constructor(template: HTMLTemplateElement) {
    this.#template = template
  }

  load(): void {
    if (this.#picture) return
    const content = this.#template.content.cloneNode(true) as DocumentFragment
    this.#picture = content.querySelector("picture")
    this.#img = content.querySelector("img")
    this.#template.after(content)
    this.#img?.decode().catch(() => undefined)
  }

  /** Fully downloaded for the current layout; a resize across a breakpoint can start a new download. */
  get loaded(): boolean {
    return Boolean(this.#img?.complete && this.#img.naturalWidth)
  }

  fade(shown: boolean, duration: number, easing: string): void {
    if (!this.#picture) return
    this.#picture.style.setProperty("--state-fade", `${duration}ms`)
    this.#picture.style.setProperty("--state-ease", easing)
    this.#picture.toggleAttribute("data-shown", shown)
  }
}

function start(hero: HTMLElement): void {
  const stage = hero.querySelector<HTMLElement>(".hero__stage")
  const layer = hero.querySelector<HTMLElement>(".hero__air")
  const button = hero.querySelector<HTMLButtonElement>(".hero__blow")
  const blownTemplate = hero.querySelector<HTMLTemplateElement>("template[data-state=blown]")
  if (!stage || !layer || !button || !blownTemplate) return

  const heads = (JSON.parse(hero.dataset["heads"] ?? "[]") as HeadGeometry[]).map((head) => ({
    ...head,
    query: matchMedia(head.media),
  }))
  const wideHead = Number(hero.dataset["wideHead"])
  const sprites = JSON.parse(layer.dataset["sprites"] ?? "[]") as SeedSprite[]
  const blown = new State(blownTemplate)
  const air = new Air(layer, sprites, Number(hero.dataset["widestHead"]))

  let blowing = false
  let blowTimers: number[] = []
  let statesWanted = false
  let onScreen = false
  const active = () => onScreen && !document.hidden

  /* Under reduced motion only the blown render is ever shown, so the seed sprites wait until motion is
     allowed. */
  const loadStates = () => {
    statesWanted = true
    blown.load()
    if (reducedMotion.matches) return
    void air.load()
  }

  /* The blow: the bare head fades in while the seeds stream off, holds, then grows back. Clicks during
     a blow are ignored. Under reduced motion it is the fade alone. */
  const blow = () => {
    if (blowing) return
    const fades = blown.loaded
    const streams = air.ready && !reducedMotion.matches
    if (!fades && !streams) {
      loadStates()
      return
    }
    blowing = true
    if (fades) blown.fade(true, BLOW_IN, EASE_OUT)
    if (streams) air.blow()
    const after = (delay: number, step: () => void) =>
      blowTimers.push(window.setTimeout(step, delay))
    if (fades) after(BLOWN_FOR, () => blown.fade(false, REGROW, EASE_IN_OUT))
    after(BLOWN_FOR + REGROW, () => {
      blowTimers = []
      blowing = false
    })
  }

  /* A blow nobody can see ends at once. Its timers keep running in a hidden tab while the seeds stand
     still, so on return the seeds would stream off a head that has already grown back. */
  const endBlow = () => {
    for (const timer of blowTimers) clearTimeout(timer)
    blowTimers = []
    air.clear()
    blown.fade(false, 0, "linear")
    blowing = false
  }

  /* Layout is read only here, when the hero changes size: where the head sits in the hero, and the
     button laid over it. */
  const measure = () => {
    const geometry = heads.find((head) => head.query.matches) ?? heads.at(-1)
    if (!geometry) return
    const box = hero.getBoundingClientRect()
    const picture = stage.getBoundingClientRect()
    const scale = picture.width / geometry.width
    const head = {
      x: picture.left - box.left + geometry.x * scale,
      y: picture.top - box.top + geometry.y * scale,
      r: geometry.r * scale,
    }
    air.setFrame({
      width: box.width,
      height: box.height,
      pageX: box.left + scrollX,
      pageY: box.top + scrollY,
      head,
      unit: head.r / wideHead,
    })
    const left = Math.max(RING_ROOM, head.x - head.r)
    const top = Math.max(RING_ROOM, head.y - head.r)
    const right = Math.min(box.width - RING_ROOM, head.x + head.r)
    const bottom = Math.min(box.height - RING_ROOM, head.y + head.r)
    Object.assign(button.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${right - left}px`,
      height: `${bottom - top}px`,
    })
    button.hidden = false
  }

  /* Everything moving stops when the hero is scrolled away or the tab is hidden. */
  const sync = () => {
    air.setRunning(active())
    if (!active() && blowing) endBlow()
  }

  const motionChanged = () => {
    air.setDrifting(!reducedMotion.matches)
    if (statesWanted) loadStates()
  }

  new ResizeObserver(measure).observe(hero)
  new IntersectionObserver(([entry]) => {
    onScreen = entry?.isIntersecting ?? false
    sync()
  }).observe(hero)
  document.addEventListener("visibilitychange", sync)
  reducedMotion.addEventListener("change", motionChanged)
  motionChanged()

  /* A mouse or pen is the breeze; on touch the page scrolls, and a tap on the head blows. */
  hero.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType !== "touch") air.movePointer(event.pageX, event.pageY, event.timeStamp)
    },
    { passive: true },
  )
  hero.addEventListener("pointerleave", () => air.leavePointer())
  button.addEventListener("click", blow)
  button.addEventListener("pointerenter", loadStates, { once: true })
  button.addEventListener("focus", loadStates, { once: true })
  afterLoadIdle(loadStates)
}

const hero = document.querySelector<HTMLElement>("[data-hero]")
if (hero) start(hero)
