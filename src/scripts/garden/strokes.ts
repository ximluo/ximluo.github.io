import { clamp, type Random } from "./random"

/* What the painting is made of: strokes, each with its own shape, edge and thickness of paint, so that detail
   can be kept for where it is wanted. The picture is a cyanotype, and one rule sets how anything in it is
   drawn: what touches the paper prints white and sharp, and what stands away from it goes soft and blue.
   A stroke therefore has a tone, 0 for the deepest blue and 1 for bare paper, instead of a colour. */

/** Numbers per stroke: centre x, y, angle, length | width, bend, seed, sway | tone at its start and at its
    end, strength of its veins | root x, y, birth | form,
    softness, thickness, opacity. */
export const STRIDE = 18

/** The outlines a stroke may have (renderer.ts draws them). */
export const FORM = { brush: 0, petal: 1, blade: 2, leaf: 3, dab: 4, stem: 5 } as const

export interface Root {
  x: number
  y: number
}

export interface Finish {
  /** The tone at the stroke's far end; its near end has the tone asked for. */
  tip?: number
  veins?: number
  bend?: number
  sway?: number
  /** How far the paint may stray from the tone asked for. */
  loose?: number
  form?: number
  /** 0 for a cut edge, 1 for one that melts away. */
  soft?: number
  /** How thick the paint is, which is how much of the light its ridges catch. */
  body?: number
  opacity?: number
}

/** The birth of strokes that were always there. */
export const ALWAYS = -100

export class Strokes {
  readonly data: number[] = []
  root: Root = { x: 0, y: 0 }
  birth = ALWAYS
  private readonly random: Random
  constructor(random: Random) {
    this.random = random
  }
  add(
    x: number,
    y: number,
    angle: number,
    length: number,
    width: number,
    tone: number,
    {
      tip = tone,
      veins = 0.3,
      bend = 0,
      sway = 0,
      loose = 0.02,
      form = FORM.brush,
      soft = 0,
      body = 0,
      opacity = 1,
    }: Finish = {},
  ): void {
    const stray = (this.random() - 0.5) * 2 * loose
    this.data.push(x, y, angle, length, width, bend, this.random(), sway)
    this.data.push(clamp(tone + stray), clamp(tip + stray), veins)
    this.data.push(this.root.x, this.root.y, this.birth, form, soft, body, opacity)
  }
  /** A stroke from one point to another. */
  line(a: Root, b: Root, width: number, tone: number, finish: Finish = {}): void {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    this.add(middle.x, middle.y, Math.atan2(dy, dx), Math.hypot(dx, dy), width, tone, finish)
  }
}
