import { clamp } from "./garden/random"
import { reducedMotion } from "./page"

/* The art titles (src/components/ArtList.astro): the pointed one's picture travels beside the pointer, a
   little behind it and always inside the window, and each new picture fades in. */

/** Every picture gets the same area, so none is louder for its shape. */
const AREA = 150_000

function mount(list: HTMLElement): void {
  const buttons = [...list.querySelectorAll<HTMLButtonElement>("[data-small]")]
  const figure = list.querySelector<HTMLElement>("[data-art-figure]")
  const picture = figure?.querySelector("img")
  const viewer = list.querySelector<HTMLDialogElement>("[data-art-viewer]")
  const large = viewer?.querySelector("img")
  const name = viewer?.querySelector(".art__name")
  const about = viewer?.querySelector(".art__about")
  const won = viewer?.querySelector(".art__won")
  if (!figure || !picture || !viewer || !large || !name || !about || !won) return

  let current: HTMLElement | undefined
  let request = 0
  const at = { x: 0, y: 0 }
  const goal = { x: 0, y: 0 }

  /** The picture hangs under the line its title is on, or stands over it where there is more room, so it
      never covers the title it belongs to. Where neither side has room for all of it, it is made smaller. */
  const aim = (button: HTMLElement, x: number) => {
    const ratio = Number(button.dataset["ratio"])
    const line = button.getBoundingClientRect()
    const below = innerHeight - line.bottom - 22
    const above = line.top - 22
    const full = Math.sqrt(AREA / ratio)
    const under = below >= full || below >= above
    const height = Math.min(full, Math.max(120, under ? below : above))
    const width = height * ratio
    figure.style.setProperty("--w", `${width}px`)
    figure.style.setProperty("--h", `${height}px`)
    goal.x = clamp(x - width * 0.35, 16, Math.max(16, innerWidth - width - 16))
    goal.y = under ? line.bottom + 10 : line.top - 10 - height
  }
  const move = () => {
    const ease = reducedMotion.matches ? 1 : 0.16
    at.x += (goal.x - at.x) * ease
    at.y += (goal.y - at.y) * ease
    figure.style.transform = `translate(${at.x}px, ${at.y}px)`
    const far = Math.hypot(goal.x - at.x, goal.y - at.y) > 0.3
    request = current && far ? requestAnimationFrame(move) : 0
  }
  const show = (button: HTMLElement | undefined) => {
    if (button === current) return
    const { small = "" } = button?.dataset ?? {}
    current?.removeAttribute("data-current")
    figure.toggleAttribute("data-on", button !== undefined)
    current = button
    if (!button) return
    button.setAttribute("data-current", "")
    picture.src = small
    if (!reducedMotion.matches)
      figure.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" })
  }

  for (const button of buttons) {
    button.addEventListener("click", () => {
      const { large: src = "", alt = "" } = button.dataset
      show(undefined)
      large.src = src
      large.alt = alt
      name.textContent = button.dataset["title"] ?? ""
      about.textContent = button.dataset["about"] ?? ""
      won.textContent = button.dataset["award"] ?? ""
      viewer.showModal()
      viewer.focus()
    })
    button.addEventListener("focus", () => {
      if (!button.matches(":focus-visible")) return
      const box = button.getBoundingClientRect()
      show(button)
      aim(button, box.left + box.width / 2)
      Object.assign(at, goal)
      move()
    })
    button.addEventListener("blur", () => show(undefined))
  }
  /* The viewer itself takes the focus, so that the cross is not ringed for a press. */
  viewer.tabIndex = -1
  viewer.addEventListener("click", () => viewer.close())

  list.addEventListener("pointermove", ({ target, clientX, pointerType }) => {
    if (pointerType !== "mouse" || viewer.open) return
    const button = target instanceof Element ? target.closest<HTMLElement>("[data-small]") : null
    const fresh = !current
    show(button ?? undefined)
    if (!button) return
    aim(button, clientX)
    if (fresh) Object.assign(at, goal)
    if (!request) move()
  })
  list.addEventListener("pointerleave", () => show(undefined))

  if (matchMedia("(hover: none)").matches) return
  /* The pictures are fetched once the list is near, so the first hover already has its picture. */
  const near = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return
      near.disconnect()
      for (const { dataset } of buttons) new Image().src = dataset["small"] ?? ""
    },
    { rootMargin: "300px" },
  )
  near.observe(list)
}

document.querySelectorAll<HTMLElement>("[data-art]").forEach(mount)
