import type { Rect } from "./camera"
import type { Sunlit } from "./solve"
import type { Vec3 } from "./vec"

/* The three layouts of the hero. Each is a small still life: a sun, a head at some distance from the wall,
   the name as it is set, and a camera. The wide and phone layouts are the Blender scenes the first renders
   came from (round-4/scripts/run_j.sh); the tablet layout is the phone's scene with the name set on one line
   below the hub of the shadow, for a portrait iPad.

   A layout is composed on the camera's film (camera.ts). `fit` is the part that must stay on screen: the
   hero shows the film at the largest scale at which `fit` is inside it, centred. `poster` is the part the
   still poster holds, which is everything that is not bare wall. Both the stylesheet (HeroLive.astro)
   and the renderer place the picture from these same numbers, so the poster and the live frame coincide. */

export type LayoutName = "wide" | "tablet" | "phone"

export interface Composition extends Sunlit {
  readonly name: LayoutName
  /** The media query that selects the layout, for the stylesheet and for matchMedia. */
  readonly media: string
  readonly camera: { readonly position: Vec3; readonly target: Vec3 }
  readonly fit: Rect
  readonly poster: Rect
  /** Pixel widths the poster is served at. It is on screen only until the canvas has drawn, so the widest
      is well short of the canvas's own resolution: the lightest that hands over without a visible step. */
  readonly posterWidths: readonly number[]
  /** Where the stalk leaves the head for the ground, from the head's centre, in metres. */
  readonly stalkFoot: Vec3
  /** The way a freed seed is carried off once the stirred air has died away: a unit vector, mostly along
      the wall, away from the head and toward its shadow. */
  readonly onward: Vec3
}

/* Landscape first; a portrait viewport is a phone below 600 px wide and a tablet from there up. The two
   portrait queries exclude landscape explicitly, so exactly one of the three matches any viewport. */
const LANDSCAPE = "(min-aspect-ratio: 11/10)"
const PORTRAIT = "(max-aspect-ratio: 10999/10000)"

export const compositions: readonly Composition[] = [
  {
    name: "wide",
    media: LANDSCAPE,
    sun: { azimuth: 149.9191897330913, elevation: 4 },
    headRadius: 0.11,
    wallDistance: 0.135,
    lettering: { lines: ["Ximing  Luo"], leading: 0.95, hub: "gap" },
    fillers: 1200,
    camera: { position: [-0.45, -1.15, 1.07], target: [0.07, 0.6, 1.0] },
    fit: { left: -0.195, bottom: -0.118, right: 0.205, top: 0.118 },
    poster: { left: -0.215, bottom: -0.21, right: 0.222, top: 0.12 },
    posterWidths: [1280, 2048],
    stalkFoot: [0.1, -0.06, -1.2],
    onward: [-0.96, 0.2, 0.18],
  },
  {
    name: "tablet",
    media: `(min-width: 600px) and ${PORTRAIT}`,
    sun: { azimuth: 116.56505117707799, elevation: 47.80725120815723 },
    headRadius: 0.13,
    wallDistance: 0.2,
    lettering: { lines: ["Ximing Luo"], leading: 0.95, hub: "above", drop: 0.55 },
    fillers: 1200,
    camera: { position: [-0.3, -1.25, 0.9], target: [0.05, 0.6, 1.12] },
    fit: { left: -0.14, bottom: -0.215, right: 0.158, top: 0.225 },
    poster: { left: -0.155, bottom: -0.28, right: 0.175, top: 0.21 },
    posterWidths: [900, 1300],
    stalkFoot: [0.1, -0.06, -1.2],
    onward: [-0.9, 0.25, 0.35],
  },
  {
    name: "phone",
    media: `(max-width: 599px) and ${PORTRAIT}`,
    sun: { azimuth: 116.56505117707799, elevation: 47.80725120815723 },
    headRadius: 0.13,
    wallDistance: 0.2,
    lettering: { lines: ["Ximing", "Luo"], leading: 0.92, hub: "gap" },
    fillers: 950,
    camera: { position: [-0.3, -1.25, 0.9], target: [0.05, 0.6, 1.13] },
    fit: { left: -0.125, bottom: -0.22, right: 0.145, top: 0.226 },
    poster: { left: -0.152, bottom: -0.355, right: 0.172, top: 0.205 },
    posterWidths: [600, 840],
    stalkFoot: [0.1, -0.06, -1.2],
    onward: [-0.9, 0.25, 0.35],
  },
]

/** Everything in the hero fades out over its lowest strip, so the stalk and the page below meet without
    an edge: this share of the hero's height, and no more than this many CSS pixels. The stylesheet
    fades the poster by the same numbers. */
export const FOOT = { share: 0.18, most: 120 } as const

/** How a hero of a given size shows a layout: CSS pixels per film unit, and the film rectangle on view. */
export interface View {
  readonly scale: number
  readonly film: Rect
}

export function viewOf({ fit }: Composition, width: number, height: number): View {
  const scale = Math.min(width / (fit.right - fit.left), height / (fit.top - fit.bottom))
  const x = (fit.left + fit.right) / 2
  const y = (fit.bottom + fit.top) / 2
  return {
    scale,
    film: {
      left: x - width / 2 / scale,
      right: x + width / 2 / scale,
      bottom: y - height / 2 / scale,
      top: y + height / 2 / scale,
    },
  }
}
