import { getImage } from "astro:assets"
import type { ImageMetadata } from "astro"

const files = import.meta.glob<ImageMetadata>("../assets/painted/*.jpg", {
  eager: true,
  import: "default",
})

/** A project's picture repainted with the garden's brush (scripts/repaint.ts). */
export function painted(id: string): ImageMetadata {
  const image = files[`../assets/painted/${id}.jpg`]
  if (!image) throw new Error(`No painting of "${id}": see scripts/repaint.ts`)
  return image
}

/** The picture a project's page is shared with: its painting, or its own first picture, at a card's shape. */
export async function shareCard(id: string, first: ImageMetadata, alt: string) {
  const image = files[`../assets/painted/${id}.jpg`] ?? first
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
