import { Letters } from "./garden/letters"
import { afterLoadIdle, reducedMotion } from "./page"

/* Words behave as the name on Home does. A heading ([data-pixels]) comes up out of pixels, and breaks into
   them again where the pointer crosses it. A link's words ([data-ripple]) break when the link is pointed
   at or focused, and come back letter by letter. The text is split into letters here, and still read
   aloud as whole words. */

/** Splits an element's text into letters, returning them. */
function split(element: HTMLElement): HTMLElement[] {
  const text = element.textContent.trim()
  const letters: HTMLElement[] = []
  const words = text.split(/\s+/).map((word) => {
    const box = document.createElement("span")
    box.style.whiteSpace = "nowrap"
    for (const character of word) {
      const letter = document.createElement("span")
      letter.textContent = character
      letters.push(letter)
      box.append(letter)
    }
    return box
  })
  const shown = document.createElement("span")
  shown.setAttribute("aria-hidden", "true")
  shown.append(...words.flatMap((word, index) => (index ? [" ", word] : [word])))
  const spoken = document.createElement("span")
  spoken.className = "visually-hidden"
  spoken.textContent = text
  element.replaceChildren(spoken, shown)
  return letters
}

/** Runs a word's letters while any is disturbed, then calls `done`. */
function runner(set: Letters, done?: () => void): () => void {
  let last = 0
  let request = 0
  const tick = (now: number) => {
    const busy = set.step(last ? Math.min((now - last) / 1000, 0.05) : 1 / 60)
    last = busy ? now : 0
    request = busy ? requestAnimationFrame(tick) : 0
    if (!busy) done?.()
  }
  return () => {
    if (!request) request = requestAnimationFrame(tick)
  }
}

function heading(element: HTMLElement): void {
  const set = new Letters(element, split(element))
  const wake = runner(set)
  element.addEventListener(
    "pointermove",
    ({ clientX, clientY }) => {
      const box = element.getBoundingClientRect()
      const x = (clientX - box.left - box.width / 2) / box.height
      set.disturb(x, (clientY - box.top) / box.height, 1)
      wake()
    },
    { passive: true },
  )
  element.addEventListener("pointerenter", () => set.measure())
  const seen = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting) return
    seen.disconnect()
    set.measure()
    void set.open().then(wake)
  })
  seen.observe(element)
}

function link(element: HTMLElement): void {
  const target = element.closest<HTMLElement>("a, button")
  if (!target) return
  let set: Letters | undefined
  let wake: () => void = () => undefined
  const ripple = () => {
    if (!set) {
      /* The word keeps the room it had, so nothing beside it moves as its letters change width, and has its
         own text back, kerned, once they have settled. */
      const text = element.textContent
      const { width } = element.getBoundingClientRect()
      const single = element.getClientRects().length === 1
      set = new Letters(element, split(element), 0.42)
      if (single && getComputedStyle(element).display === "inline")
        Object.assign(element.style, {
          display: "inline-block",
          width: `${width}px`,
          whiteSpace: "nowrap",
        })
      const letters = element.lastChild
      wake = runner(set, () => {
        set = undefined
        /* Something else may have written here meanwhile, as Email does when it says Copied. */
        if (element.lastChild === letters) element.textContent = text
        element.removeAttribute("style")
      })
    }
    set.measure()
    set.ripple()
    wake()
  }
  target.addEventListener("pointerenter", ({ pointerType }) => {
    if (pointerType === "mouse") ripple()
  })
  target.addEventListener("focus", () => {
    if (target.matches(":focus-visible")) ripple()
  })
}

if (!reducedMotion.matches)
  afterLoadIdle(() => {
    document.querySelectorAll<HTMLElement>("[data-pixels]").forEach(heading)
    document.querySelectorAll<HTMLElement>("[data-ripple]").forEach(link)
  })
