import { getImage } from "astro:assets"
import type { ImageMetadata } from "astro"
import { seeds } from "../assets/seeds/seeds.json"

const files = import.meta.glob<ImageMetadata>("../assets/seeds/seed-*.png", {
  eager: true,
  import: "default",
})

/** A loose seed cut from the blown render, ready for the browser. */
export interface SeedSprite {
  src: string
  width: number
  height: number
  /** The bead, where the seed turns: pixels from the sprite's top left. */
  pivotX: number
  pivotY: number
  /** Pixels of the wide render per sprite pixel, at the depth the seed flew. */
  scale: number
}

/** One sprite as a small file with alpha. AVIF keeps the thin pappus lines at a third of the PNG's size;
    WebP suits a plain img that has no fallback. */
export async function seedSprite(
  index: number,
  format: "avif" | "webp" = "avif",
): Promise<SeedSprite> {
  const seed = seeds[index]
  const image = seed && files[`../assets/seeds/${seed.file}`]
  if (!seed || !image) throw new Error(`No seed sprite ${index}`)
  const { src } = await getImage({ src: image, format })
  const { width, height, pivot, heroScale } = seed
  return { src, width, height, pivotX: pivot.x, pivotY: pivot.y, scale: heroScale }
}

export const seedSprites = (): Promise<SeedSprite[]> =>
  Promise.all(seeds.map((_, index) => seedSprite(index)))
