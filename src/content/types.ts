import type { ImageMetadata } from "astro"

export interface Link {
  label: string
  href: string
}

/** A sentence that may end in a link, as in "A flower ecosystem simulated live on the GPU. Live demo". */
export interface Line {
  text: string
  link?: Link
}

export interface Picture {
  image: ImageMetadata
  alt: string
  /** An animated AVIF of the same clip; `image` is its first frame, used for size and as the fallback. */
  motion?: ImageMetadata
  /** Lit live by the visitor (src/scripts/statue.ts); `image` shows until then. */
  lit?: boolean
}

/** One or two pictures side by side, with an optional caption under them. */
export interface Figure {
  pictures: readonly [Picture] | readonly [Picture, Picture]
  caption?: string
}

/** A row of a project page: a short term beside a sentence. */
export interface Fact {
  term: string
  text: string
}
