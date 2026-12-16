// The plaster grain laid over the wall colour on every page (--grain in src/styles/tokens.css).
// A tiling texture of light and dark specks, both translucent, so it works over each layout's wall colour
// without a blend mode. The specks are the relief of a fine plaster surface lit from the upper right, as
// the wall in the hero renders is, so the light catches the side of each bump that faces it. The same
// seed gives the same bytes.
//
//   npm run grain

import { writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

/** Tile size in CSS pixels; one texel per CSS pixel, so a speck is the same size at every density. */
const SIZE = 192
const SEED = 0x9e3779b9
/** The relief: fine grit and broader lumps, each a blur (standard deviation in pixels) of white noise. */
const GRIT = { sigma: 0.6, weight: 1 }
const LUMPS = { sigma: 1.4, weight: 0.5 }
/** Specks by rank: the points that face the light most become white specks, those that face it least
    ink specks. Each level is a share of the tile and an opacity out of 255, from the extreme inwards; on
    the wall each step moves a pixel by about 1.5 levels, so the wall still reads as flat at arm's length. */
const LIGHT = [
  { share: 0.03, alpha: 30 },
  { share: 0.13, alpha: 15 },
] as const
const DARK = [
  { share: 0.03, alpha: 4 },
  { share: 0.13, alpha: 2 },
] as const
const WHITE = [255, 255, 255]
const INK = [14, 15, 16]
const OUT = "src/assets/grain.png"

/** mulberry32: a small seeded generator, uniform in [0, 1). */
function random(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const wrap = (v: number): number => ((v % SIZE) + SIZE) % SIZE

/** White noise blurred with a Gaussian that wraps around the tile's edges, so the tile has no seam. */
function blurredNoise(next: () => number, sigma: number): Float32Array {
  const noise = Float32Array.from({ length: SIZE * SIZE }, () => next() - 0.5)
  const radius = Math.ceil(sigma * 3)
  const kernel = Array.from({ length: 2 * radius + 1 }, (_, k) =>
    Math.exp(-((k - radius) ** 2) / (2 * sigma * sigma)),
  )
  const total = kernel.reduce((sum, weight) => sum + weight, 0)
  const pass = (input: Float32Array, horizontal: boolean): Float32Array => {
    const output = new Float32Array(input.length)
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        let sum = 0
        for (let k = -radius; k <= radius; k++)
          sum +=
            kernel[k + radius] * input[horizontal ? y * SIZE + wrap(x + k) : wrap(y + k) * SIZE + x]
        output[y * SIZE + x] = sum / total
      }
    return output
  }
  return pass(pass(noise, true), false)
}

function standardDeviation(values: Float32Array): number {
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length
  return Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length)
}

function grain(): Buffer {
  const next = random(SEED)
  const grit = blurredNoise(next, GRIT.sigma)
  const lumps = blurredNoise(next, LUMPS.sigma)
  const gritScale = GRIT.weight / standardDeviation(grit)
  const lumpScale = LUMPS.weight / standardDeviation(lumps)
  const height = grit.map((v, i) => v * gritScale + lumps[i] * lumpScale)
  // How much each point faces a light at the upper right: its height above the next point that way.
  const light = height.map((h, i) => {
    const x = i % SIZE
    const y = (i - x) / SIZE
    return h - height[wrap(y - 1) * SIZE + wrap(x + 1)]
  })
  const rgba = Buffer.alloc(SIZE * SIZE * 4)
  const paint = (
    levels: readonly { share: number; alpha: number }[],
    rgb: readonly number[],
    ranked: readonly number[],
  ): void => {
    let start = 0
    for (const { share, alpha } of levels) {
      const end = start + Math.round(share * ranked.length)
      for (const i of ranked.slice(start, end)) rgba.set([...rgb, alpha], i * 4)
      start = end
    }
  }
  const ranked = Array.from(light.keys()).sort((a, b) => light[b] - light[a])
  paint(LIGHT, WHITE, ranked)
  paint(DARK, INK, ranked.toReversed())
  return rgba
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const png = await sharp(grain(), { raw: { width: SIZE, height: SIZE, channels: 4 } })
  .png({
    palette: true,
    colours: LIGHT.length + DARK.length + 1,
    dither: 0,
    compressionLevel: 9,
    effort: 10,
  })
  .toBuffer()
await writeFile(path.join(root, OUT), png)
console.log(`${OUT}  ${SIZE}x${SIZE}  ${(png.length / 1024).toFixed(1)} KB`)
