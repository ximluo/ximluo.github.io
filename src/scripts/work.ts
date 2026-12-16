import { afterLoadIdle, reducedMotion } from "./page"

const CYCLE = 3000
const tablet = matchMedia("(min-width: 600px) and (max-width: 1023px)")
const hover = matchMedia("(hover: hover)")

/** Puts the colour pictures held in noscript elements into the page. Their markup only becomes elements
    here, so nothing of theirs downloads with the first paint. */
function revealDeferred(root: ParentNode): void {
  for (const holder of root.querySelectorAll<HTMLElement>("noscript[data-deferred]")) {
    const template = document.createElement("template")
    template.innerHTML = holder.textContent ?? ""
    const images = [...template.content.querySelectorAll("img")]
    for (const img of images) img.loading = "eager"
    holder.replaceWith(template.content)
    for (const img of images) img.decode().catch(() => undefined)
  }
}

/** Colour shows on hover and on keyboard focus, so it should be there by then: fetched once the page is
    idle on screens that hover, and straight away at the first pointer or keyboard focus that comes
    sooner. A touch never shows it, and a tap that focuses a link is opening its page, so on a touch
    screen a touch fetches nothing. */
function preloadColour(work: HTMLElement): void {
  const reveal = () => {
    revealDeferred(work)
    work.removeEventListener("pointerover", reveal)
    work.removeEventListener("focusin", onFocus)
  }
  const onFocus = (event: FocusEvent) => {
    if (event.target instanceof Element && event.target.matches(":focus-visible")) reveal()
  }
  afterLoadIdle(() => {
    if (hover.matches) reveal()
  })
  if (hover.matches) work.addEventListener("pointerover", reveal)
  work.addEventListener("focusin", onFocus)
}

/** At tablet widths the index slot steps through the lines every few seconds, so every picture is seen
    without a pointer to hover with. It pauses off screen, in a hidden tab, under reduced motion, and
    while a line has the pointer or the focus; that line becomes the current one. */
function cycleIndex(index: HTMLElement): void {
  const lines = [...index.querySelectorAll<HTMLElement>(".line")]
  let current = Math.max(
    0,
    lines.findIndex((line) => line.hasAttribute("data-current")),
  )
  let onScreen = false
  let engaged = false
  let timer = 0

  const show = (next: number) => {
    lines[current]?.removeAttribute("data-current")
    current = next
    lines[current]?.setAttribute("data-current", "")
  }
  const sync = () => {
    clearInterval(timer)
    const running =
      tablet.matches && onScreen && !document.hidden && !reducedMotion.matches && !engaged
    index.toggleAttribute("data-cycling", tablet.matches && !reducedMotion.matches)
    if (running) timer = window.setInterval(() => show((current + 1) % lines.length), CYCLE)
  }
  const engage = (line: number) => {
    engaged = true
    if (line >= 0) show(line)
    sync()
  }
  const release = () => {
    engaged = false
    sync()
  }

  lines.forEach((line, position) => {
    line.addEventListener("pointerenter", () => engage(position))
    line.addEventListener("pointerleave", release)
  })
  index.addEventListener("focusin", (event) =>
    engage(lines.findIndex((line) => line.contains(event.target as Node))),
  )
  index.addEventListener("focusout", (event) => {
    if (!index.contains(event.relatedTarget as Node | null)) release()
  })
  new IntersectionObserver(([entry]) => {
    onScreen = entry?.isIntersecting ?? false
    sync()
  }).observe(index)
  document.addEventListener("visibilitychange", sync)
  tablet.addEventListener("change", sync)
  reducedMotion.addEventListener("change", sync)
}

const work = document.querySelector<HTMLElement>("[data-work]")
const index = document.querySelector<HTMLElement>("[data-index]")
if (work) preloadColour(work)
if (index) cycleIndex(index)
