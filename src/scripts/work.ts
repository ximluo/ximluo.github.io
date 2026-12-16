import type { Clip } from "../lib/clips"
import { afterLoadIdle, reducedMotion } from "./page"

/* Work's clips play by themselves over their stills, muted and looping: each only while its picture is
   in view and the tab is visible, from when the page has loaded and is idle, so the stills stay the first
   paint and nothing competes with it. A clip is fetched when its picture first comes into view. The
   still is the clip's first frame, so the change is not seen; once started, a paused clip keeps its
   frame. Under reduced motion or with Save-Data nothing is fetched and the stills stay. */

const frames = [...document.querySelectorAll<HTMLElement>("[data-clip]")]
const inView = new Set<HTMLElement>()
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

function sync(frame: HTMLElement): void {
  const video = videos.get(frame)
  if (!motionAllowed()) {
    video?.remove()
    videos.delete(frame)
    frame.removeAttribute("data-started")
  } else if (!inView.has(frame) || document.hidden) video?.pause()
  else {
    const playing = video ?? createVideo(frame)
    videos.set(frame, playing)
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
    for (const frame of frames) seen.observe(frame)
    const syncAll = () => frames.forEach(sync)
    document.addEventListener("visibilitychange", syncAll)
    reducedMotion.addEventListener("change", syncAll)
  })
