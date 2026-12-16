import { getImage } from "astro:assets"
import type { ImageMetadata } from "astro"
import { site } from "../content/site"

/** One version of a picture: the file, the media query it serves and its candidate widths. */
export interface Layout {
  image: ImageMetadata
  /** Where this version applies. The last layout's query may be omitted; it also serves as the fallback. */
  media?: string
  widths: readonly number[]
  sizes: string
}

export interface ResolvedLayout {
  media?: string
  sizes: string
  width: number
  height: number
  avif: string
  webp: string
}

/** Builds the AVIF and WebP srcsets of every layout, so a picture and its preload links name the same
    files. The widest listed width is the most a layout serves; the source's own width stands in for
    listed widths the source cannot reach, since nothing is scaled up. */
export async function resolveLayouts(layouts: readonly Layout[]): Promise<ResolvedLayout[]> {
  return Promise.all(
    layouts.map(async ({ image, media, widths, sizes }) => {
      const smaller = widths.filter((width) => width < image.width)
      const candidates = smaller.length < widths.length ? [...smaller, image.width] : smaller
      const [avif, webp] = await Promise.all([
        getImage({ src: image, format: "avif", widths: candidates }),
        getImage({ src: image, format: "webp", widths: candidates }),
      ])
      return {
        ...(media ? { media } : {}),
        sizes,
        width: image.width,
        height: image.height,
        avif: avif.srcSet.attribute,
        webp: webp.srcSet.attribute,
      }
    }),
  )
}

/** One file for browsers without AVIF or WebP: a JPEG, or WebP for the still of a moving picture. */
export async function fallbackSrc(image: ImageMetadata, format: "jpg" | "webp" = "jpg") {
  const { src } = await getImage({
    src: image,
    format,
    width: Math.min(image.width, 1280),
    background: site.wall.desktop,
  })
  return src
}
