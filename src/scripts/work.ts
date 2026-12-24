import type { Clip } from "../lib/clips"
import { afterLoadIdle, reducedMotion } from "./page"

/* Work's clips play by themselves over their stills, muted and looping: each only while its picture is
   in view and the tab is visible, from when the page has loaded and is idle, so the stills stay the first
   paint and nothing competes with it. A clip is fetched when its picture first comes into view. The
   still is the clip's first frame, so the change is not seen; once started, a paused clip keeps its
   frame. A painted picture has two clips: the painting's, which plays so, and the real one under it
   ([data-real]), which is fetched and played only while its card is pointed at or focused, from the moment
   the painting has reached. A touch screen has no pointing, so there the cards in the middle of the screen
   count as pointed at. Under reduced motion or with Save-Data nothing is fetched and the stills stay. */

const frames = [...document.querySelectorAll<HTMLElement>("[data-clip]")]
const inView = new Set<HTMLElement>()
const pointed = new Set<HTMLElement>()
const videos = new Map<HTMLElement, HTMLVideoElement>()

const motionAllowed = (): boolean =>
  !reducedMotion.matches &&
  (navigator as { connection?: { saveData?: boolean } }).connection?.saveData !== true

function createVideo(frame: HTMLElement): HTMLVideoElement {
  const video = document.createElement("video")
  video.muted = true
  video.loop = true
  video.playsInline = true
  video.disableRemotePlayback = true
  video.setAttribute("aria-hidden", "true")
  for (const [src, type] of JSON.parse(frame.dataset["clip"] ?? "[]") as Clip) {
    const source = document.createElement("source")
    source.src = src
    source.type = type
    video.append(source)
  }
  video.addEventListener("playing", () => frame.setAttribute("data-started", ""), { once: true })
  frame.append(video)
  return video
}

/** The real clip of a painted picture waits to be pointed at; every other clip only needs to be seen. */
const wanted = (frame: HTMLElement): boolean =>
  frame.dataset["real"] === undefined || pointed.has(frame)

function sync(frame: HTMLElement): void {
  const video = videos.get(frame)
  if (!motionAllowed()) {
    video?.remove()
    videos.delete(frame)
    frame.removeAttribute("data-started")
  } else if (!inView.has(frame) || document.hidden || !wanted(frame)) video?.pause()
  else {
    const playing = video ?? createVideo(frame)
    videos.set(frame, playing)
    const painting = videos.get(frame.nextElementSibling as HTMLElement)
    if (painting && frame.dataset["real"] === "") playing.currentTime = painting.currentTime
    playing.play().catch(() => undefined)
  }
}

if (frames.length > 0)
  afterLoadIdle(() => {
    const seen = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        const frame = target as HTMLElement
        if (isIntersecting) inView.add(frame)
        else inView.delete(frame)
        sync(frame)
      }
    })
    const cards = new Map<Element, { point: () => void; leave: () => void }>()
    for (const frame of frames) {
      seen.observe(frame)
      if (frame.dataset["real"] === undefined) continue
      const card = frame.closest("a") ?? frame
      const point = () => {
        pointed.add(frame)
        sync(frame)
      }
      const leave = () => {
        pointed.delete(frame)
        /* It plays on until the paint has covered it again. */
        setTimeout(() => sync(frame), 450)
      }
      cards.set(card, { point, leave })
      card.addEventListener("pointerenter", ({ pointerType }) => pointerType === "mouse" && point())
      card.addEventListener("pointerleave", leave)
      card.addEventListener("focus", point)
      card.addEventListener("blur", leave)
    }
    if (matchMedia("(hover: none)").matches) {
      const middle = new IntersectionObserver(
        (entries) => {
          for (const { target, isIntersecting } of entries) {
            target.closest(".project-card")?.toggleAttribute("data-bare", isIntersecting)
            const card = cards.get(target.closest("a") ?? target)
            if (isIntersecting) card?.point()
            else card?.leave()
          }
        },
        { rootMargin: "-42% 0px -42% 0px" },
      )
      for (const picture of document.querySelectorAll(".project-card__picture"))
        middle.observe(picture)
    }
    const syncAll = () => frames.forEach(sync)
    document.addEventListener("visibilitychange", syncAll)
    reducedMotion.addEventListener("change", syncAll)
  })

/* An open strip's picture leans a little toward the pointer, as a view does when one moves past a window. */
if (matchMedia("(hover: hover)").matches)
  for (const picture of document.querySelectorAll<HTMLElement>(".project-card__picture")) {
    picture.addEventListener("pointermove", ({ clientX, clientY }) => {
      if (reducedMotion.matches) return
      const box = picture.getBoundingClientRect()
      picture.style.setProperty("--lean-x", `${((clientX - box.left) / box.width - 0.5) * -18}px`)
      picture.style.setProperty("--lean-y", `${((clientY - box.top) / box.height - 0.5) * -12}px`)
    })
    picture.addEventListener("pointerleave", () => {
      picture.style.removeProperty("--lean-x")
      picture.style.removeProperty("--lean-y")
    })
  }
