import type { ImageMetadata } from "astro"
import type { Layout } from "./pictures"
import geometry from "../assets/hero/geometry.json"
import phoneName from "../assets/hero/phone-name.jpg"
import phoneBlown from "../assets/hero/phone-blown.jpg"
import tabletName from "../assets/hero/tablet-name.jpg"
import tabletBlown from "../assets/hero/tablet-blown.jpg"
import wideName from "../assets/hero/wide-name.jpg"
import wideBlown from "../assets/hero/wide-blown.jpg"

type LayoutName = "phone" | "tablet" | "wide"

/* The dandelion is rendered once per layout and per state: the shadow spelling the name, and the head
   blown bare. Both states of a layout share one camera. */
const renders: Record<"name" | "blown", Record<LayoutName, ImageMetadata>> = {
  name: { phone: phoneName, tablet: tabletName, wide: wideName },
  blown: { phone: phoneBlown, tablet: tabletBlown, wide: wideBlown },
}

/* The widest the render is shown, in CSS pixels: the page frame. */
const WIDEST = 1440

const media: Record<LayoutName, string> = {
  phone: "(max-width: 599px)",
  tablet: "(min-width: 600px) and (max-width: 1023px)",
  wide: "(min-width: 1024px)",
}

const layoutsOf = (state: Record<LayoutName, ImageMetadata>): Layout[] => [
  { image: state.phone, media: media.phone, widths: [390, 600, 780], sizes: "100vw" },
  {
    image: state.tablet,
    media: media.tablet,
    widths: [600, 834, 1024, 1280, 1668],
    sizes: "100vw",
  },
  {
    image: state.wide,
    media: media.wide,
    widths: [1024, 1280, 1440, 1920, 2560, 2880],
    sizes: `(min-width: ${WIDEST}px) ${WIDEST}px, 100vw`,
  },
]

export const heroLayouts = layoutsOf(renders.name)

/** The state the hero script fades to; it is fetched only once the page is idle. */
export const heroStates = { blown: layoutsOf(renders.blown) }

/** Where the head sits in each layout's render, for the script that blows seeds off it. */
export interface HeadGeometry {
  media: string
  /** The render's size in pixels, and the head's centre and radius in the same pixels. */
  width: number
  height: number
  x: number
  y: number
  r: number
}

export const heroHeads: HeadGeometry[] = (["phone", "tablet", "wide"] as const).map((name) => ({
  media: media[name],
  width: geometry[name].width,
  height: geometry[name].height,
  ...geometry[name].head,
}))

/** The head radius of the wide render, the scale the seed sprites were measured against. */
export const wideHeadRadius = geometry.wide.head.r

/** The head radius in CSS pixels where the render is shown widest: a blow from a head this size sends
    every seed, and a smaller head sends fewer. */
export const widestHeadRadius = (geometry.wide.head.r * WIDEST) / geometry.wide.width

export const heroAlt = "A dandelion seed head on a pale wall, its shadow spelling Ximing Luo."
