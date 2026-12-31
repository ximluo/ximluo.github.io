import { getImage } from "astro:assets"
import type { ImageMetadata } from "astro"
import { more, selected } from "../content/work"

/** The picture a project's page is shared with, at a card's shape: the one it has on Work, or else the first on
    its own page. */
export async function shareCard(id: string, first: ImageMetadata, alt: string) {
  const image = [...selected, ...more].find((item) => item.id === id)?.image ?? first
  const height = Math.min(630, Math.floor((image.width * 630) / 1200), image.height)
  const width = Math.round((height * 1200) / 630)
  const { src } = await getImage({
    src: image,
    width,
    height,
    fit: "cover",
    format: "jpg",
    quality: 82,
  })
  return { src, width, height, alt }
}
