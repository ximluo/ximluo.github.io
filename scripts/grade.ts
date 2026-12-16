// Colour grade for the hero renders, matching the Figma image filters the mockup showed them through
// (exposure 0.12, contrast 0.30, saturation -0.10, temperature -0.12, highlights 0.40, shadows -0.25).
// Figma's filter cannot be called outside Figma, so it is fitted: a tone curve per channel, then a
// slight desaturation. Fitted on all nine raw/graded pairs of the mockup; the mean error is under 1.1 levels.
//
//   npm run grade -- <wide|tablet|phone> <raw render> <graded.jpg>
//
// Prints the wall colour measured at the picture's left, right and bottom edges, and sets a failing exit
// code when an edge is more than 2 levels from the page background of that layout.

import { writeFile } from "node:fs/promises"
import path from "node:path"
import sharp from "sharp"

type Layout = "wide" | "tablet" | "phone"
type RGB = readonly [number, number, number]

/** Page background per layout. The wall colours are set in src/styles/tokens.css (--wall), which this
    repeats: src/content/site.ts imports pictures, so a plain Node script cannot import it. */
const WALL: Record<Layout, RGB> = {
  wide: [0xe6, 0xe3, 0xe2],
  tablet: [0xe9, 0xe6, 0xe4],
  phone: [0xe8, 0xe6, 0xe4],
}

interface Grade {
  /** Output level per channel at 33 evenly spaced input levels from 0 to 255; linear in between. */
  readonly curves: readonly [readonly number[], readonly number[], readonly number[]]
  /** Mix towards Rec. 709 luma after the curves: 0 keeps colour, 1 is grey. */
  readonly desaturate: number
}

const FIGMA_GRADE: Grade = {
  curves: [
    [
      -3.36, 6.13, 15.62, 25.11, 34.6, 44.09, 53.55, 61.9, 70.98, 78.91, 88.44, 98.31, 108.22,
      118.9, 129.69, 140.08, 151.06, 161.83, 172.72, 182.97, 192.74, 201.59, 209.75, 217.13, 223.74,
      229.26, 233.95, 237.53, 239.79, 243.02, 245.97, 248.87, 252.61,
    ],
    [
      -0.76, 8.66, 18.09, 27.51, 36.93, 46.36, 55.28, 63.89, 72.63, 81.47, 91.36, 101.59, 112.46,
      123.53, 134.36, 145.61, 156.55, 167.86, 178.35, 188.46, 197.48, 205.92, 213.19, 219.98,
      226.08, 231.5, 236.03, 237.47, 241.25, 244.27, 247.47, 250.42, 253.83,
    ],
    [
      3.95, 13.43, 22.92, 32.41, 41.9, 51.19, 60.19, 68.97, 78.41, 87.85, 98.46, 109.32, 120.59,
      131.95, 143.47, 154.84, 166.09, 176.71, 186.72, 195.93, 204.23, 211.8, 218.79, 225.17, 230.15,
      233.98, 236.53, 240.07, 243.56, 246.76, 249.94, 253.43, 256.54,
    ],
  ],
  desaturate: 0.15,
}

const LUMA: RGB = [0.2126, 0.7152, 0.0722]
const WALL_TOLERANCE = 2

/** An RGB picture with float levels from 0 to 255, row-major. */
interface Picture {
  readonly data: Float32Array
  readonly width: number
  readonly height: number
}

function curveAt(knots: readonly number[], level: number): number {
  const t = (Math.min(255, Math.max(0, level)) / 255) * (knots.length - 1)
  const i = Math.min(knots.length - 2, Math.floor(t))
  return knots[i] + (knots[i + 1] - knots[i]) * (t - i)
}

/** Applies the grade and rounds to 8-bit RGB. */
function grade(src: Picture, g: Grade = FIGMA_GRADE): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.data.length)
  for (let i = 0; i < src.data.length; i += 3) {
    const r = curveAt(g.curves[0], src.data[i])
    const gr = curveAt(g.curves[1], src.data[i + 1])
    const b = curveAt(g.curves[2], src.data[i + 2])
    const luma = LUMA[0] * r + LUMA[1] * gr + LUMA[2] * b
    out[i] = r + (luma - r) * g.desaturate
    out[i + 1] = gr + (luma - gr) * g.desaturate
    out[i + 2] = b + (luma - b) * g.desaturate
  }
  return out
}

interface Edges {
  readonly left: RGB
  readonly right: RGB
  readonly bottom: RGB
}

/** Median colour of strips along the left, right and bottom edges (middle half of each edge). */
function edgeWalls(rgb: Uint8ClampedArray, width: number, height: number): Edges {
  const strip = Math.max(8, Math.round(width / 60))
  const median = (x0: number, x1: number, y0: number, y1: number): RGB => {
    const channel = (c: number): number => {
      const values: number[] = []
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) values.push(rgb[(y * width + x) * 3 + c])
      values.sort((a, b) => a - b)
      return values[values.length >> 1]
    }
    return [channel(0), channel(1), channel(2)]
  }
  const [qx, qy] = [Math.round(width / 4), Math.round(height / 4)]
  return {
    left: median(0, strip, qy, height - qy),
    right: median(width - strip, width, qy, height - qy),
    bottom: median(qx, width - qx, height - strip, height),
  }
}

/** Largest per-channel distance between any edge and the wall colour. */
function wallError(edges: Edges, wall: RGB): number {
  return Math.max(
    ...Object.values(edges).flatMap((c: RGB) => c.map((v, k) => Math.abs(v - wall[k]))),
  )
}

/** Reads a render as float levels; 16-bit sources keep their precision (v / 257). */
async function readPicture(file: string): Promise<Picture> {
  const { depth } = await sharp(file).metadata()
  const sixteen = depth === "ushort"
  const { data, info } = await sharp(file)
    .removeAlpha()
    .toColourspace(sixteen ? "rgb16" : "srgb")
    .raw({ depth: sixteen ? "ushort" : "uchar" })
    .toBuffer({ resolveWithObject: true })
  const values = sixteen ? new Uint16Array(data.buffer, data.byteOffset, data.length / 2) : data
  const scale = sixteen ? 1 / 257 : 1
  return {
    data: Float32Array.from(values, (v) => v * scale),
    width: info.width,
    height: info.height,
  }
}

async function encodeJpeg(rgb: Uint8ClampedArray, width: number, height: number): Promise<Buffer> {
  return sharp(rgb, { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 95, chromaSubsampling: "4:4:4", mozjpeg: true })
    .toBuffer()
}

const hex = (c: RGB): string =>
  "#" + c.map((v) => v.toString(16).padStart(2, "0").toUpperCase()).join("")

async function main(): Promise<void> {
  const [layout, input, output] = process.argv.slice(2)
  if (!(layout in WALL) || !input || !output) {
    console.error("usage: node scripts/grade.ts <wide|tablet|phone> <raw render> <graded.jpg>")
    process.exit(2)
  }
  const wall = WALL[layout as Layout]
  const src = await readPicture(input)
  const rgb = grade(src)
  await writeFile(output, await encodeJpeg(rgb, src.width, src.height))
  const edges = edgeWalls(rgb, src.width, src.height)
  const error = wallError(edges, wall)
  const ok = error <= WALL_TOLERANCE
  console.log(
    `${path.basename(output)}  left ${hex(edges.left)}  right ${hex(edges.right)}  bottom ${hex(edges.bottom)}  ` +
      `wall ${hex(wall)}  ${ok ? "within" : "off by"} ${error}`,
  )
  if (!ok) process.exitCode = 1
}

await main()
