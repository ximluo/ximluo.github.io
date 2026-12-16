import type { ImageMetadata } from "astro"
import { compositions, FOOT } from "../scripts/hero/compositions"

/* The Home hero's posters: one still per layout, captured from the hero's own renderer and encoded by
   scripts/hero-posters.ts, served as they are. They are transparent wherever the wall is bare and hold
   only what lies over it (shadow as ink, glints as white), so the same files sit on any wall. */
const files = import.meta.glob<ImageMetadata>("../assets/hero-live/*.{avif,webp}", {
  eager: true,
  import: "default",
})

function file(name: string): string {
  const image = files[`../assets/hero-live/${name}`]
  if (!image) throw new Error(`No poster ${name}: run npm run posters`)
  return image.src
}

export const heroAlt = "A dandelion seed head on a pale wall, its shadow spelling Ximing Luo."

export interface Poster {
  media: string
  /** The poster's width on screen: wider than the viewport by the ratio of its frame to the part of the
      film that must fit, when the viewport's width is what limits the scale. */
  sizes: string
  avif: string
  /** One file, the smallest, for the few browsers without AVIF. */
  webp: string
}

export const heroPosters: Poster[] = compositions.map(
  ({ name, media, fit, poster, posterWidths }) => ({
    media,
    sizes: `${Math.ceil(((poster.right - poster.left) / (fit.right - fit.left)) * 100)}vw`,
    avif: posterWidths.map((width) => `${file(`${name}-${width}.avif`)} ${width}w`).join(", "),
    webp: file(`${name}-${Math.min(...posterWidths)}.webp`),
  }),
)

/** The numbers the renderer places the picture by, handed to the stylesheet: for each layout, the size
    of the part of the film that must fit and the poster's rectangle measured from the centre of that
    part; and the height of the strip at the hero's foot where everything fades out. */
export const heroFrames: string =
  compositions
    .map(({ media, fit, poster }) => {
      const x = (fit.left + fit.right) / 2
      const y = (fit.bottom + fit.top) / 2
      const frame = {
        "fit-w": fit.right - fit.left,
        "fit-h": fit.top - fit.bottom,
        "poster-x": poster.left - x,
        "poster-y": poster.top - y,
        "poster-w": poster.right - poster.left,
        "poster-h": poster.top - poster.bottom,
      }
      const declarations = Object.entries(frame)
        .map(([name, value]) => `--${name}:${Number(value.toFixed(5))}`)
        .join(";")
      return `@media ${media}{.hero-live{${declarations}}}`
    })
    .join("") + `.hero-live{--foot:min(${FOOT.share * 100}%,${FOOT.most}px)}`
