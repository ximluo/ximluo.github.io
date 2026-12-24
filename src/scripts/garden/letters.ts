import { clamp } from "./random"

/* The name, like every heading, is set in Redaction, a serif drawn again and again at coarser resolutions until it is all
   pixels. Each letter carries a disturbance from 0 to 1, raised by the pointer and by seeds drifting
   past, and is shown in the cut that matches it; left alone it settles back to the clean one. */

const CUTS = [
  "",
  "Redaction 10",
  "Redaction 20",
  "Redaction 35",
  "Redaction 50",
  "Redaction 70",
  "Redaction 100",
]

interface Letter {
  element: HTMLElement
  disturbance: number
  cut: number
  x: number
  y: number
  size: number
}

export class Letters {
  private letters: Letter[] = []
  private readonly root: HTMLElement
  private readonly elements: HTMLElement[]
  private ready = false

  /** Seconds for a fully disturbed letter to settle. */
  private readonly settle: number

  constructor(root: HTMLElement, elements: Iterable<HTMLElement>, settle = 1.5) {
    this.settle = settle
    this.root = root
    this.elements = [...elements]
  }

  /** Fetches the pixel cuts, then lets the words resolve out of them, letter by letter. */
  async open(): Promise<void> {
    const text = this.elements.map((element) => element.textContent).join("")
    await Promise.all(CUTS.slice(1).map((cut) => document.fonts.load(`20px "${cut}"`, text)))
    this.ready = true
    const each = Math.min(0.14, 1.2 / this.letters.length)
    this.letters.forEach((letter, index) => (letter.disturbance = 1 + index * each))
  }

  /** Reads where the letters stand, in heights of the root from its top centre. */
  measure(): void {
    const box = this.root.getBoundingClientRect()
    this.letters = this.elements.map((element, index) => {
      const own = element.getBoundingClientRect()
      return {
        element,
        disturbance: this.letters[index]?.disturbance ?? 0,
        cut: this.letters[index]?.cut ?? 0,
        x: (own.left + own.width / 2 - box.left - box.width / 2) / box.height,
        y: (own.top + own.height / 2 - box.top) / box.height,
        size: own.height / box.height,
      }
    })
  }

  /** Breaks every letter at once; they come back one after another. */
  ripple(): void {
    this.letters.forEach((letter, index) => (letter.disturbance = 0.75 + index * 0.13))
  }

  disturb(x: number, y: number, strength: number): void {
    if (!this.ready) return
    for (const letter of this.letters) {
      const far = Math.hypot(letter.x - x, (letter.y - y) * 0.8) / letter.size
      const felt = strength * clamp(1.25 - far * 1.7)
      if (felt > letter.disturbance) letter.disturbance = felt
    }
  }

  /** Settles the letters; true while any is still disturbed. */
  step(dt: number): boolean {
    let busy = false
    for (const letter of this.letters) {
      if (letter.disturbance > 0) busy = true
      letter.disturbance = Math.max(0, letter.disturbance - dt / this.settle)
      const cut = Math.ceil(clamp(letter.disturbance) * (CUTS.length - 1))
      if (cut === letter.cut) continue
      letter.cut = cut
      letter.element.style.fontFamily = CUTS[cut] ? `"${CUTS[cut]}"` : ""
    }
    return busy
  }
}
