// Ink engraving filter for the portfolio's black and white prints.
// Port of the canvas filter used in the Figma mockup: the same input gives the same bytes.
//
//   npm run engrave              render every entry in scripts/engrave.config.ts
//   npm run engrave -- rewind    render only the entries whose id contains "rewind"

import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import sharp from "sharp"

type RGB = readonly [number, number, number]

/** An 8-bit image, row-major, `channels` bytes per pixel. */
interface Raster {
  readonly data: Uint8Array | Uint8ClampedArray
  readonly width: number
  readonly height: number
  readonly channels: number
}

export interface Tone {
  /** Weight of fine detail measured against its 37 px neighbourhood. */
  readonly local: number
  /** Weight of the neighbourhood's own brightness. */
  readonly global: number
}

/** Brightens a dark source before engraving: a Gaussian blur, then a gamma curve on each channel. */
export interface Lift {
  readonly gamma: number
  /** Standard deviation in source pixels; 0 for none. */
  readonly blur: number
}

/** A rectangle of the source picture, in its pixels. */
export interface Crop {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

interface Palette {
  readonly ink: RGB
  readonly paper: RGB
}

export interface EngraveJob {
  readonly id: string
  /** Source picture, relative to the config's sourceDir. */
  readonly source: string
  /** Engrave only this part of the source, so a print can be a detail of a picture used elsewhere. */
  readonly crop?: Crop
  /** Output PNG, relative to the config's outDir. */
  readonly out: string
  readonly width: number
  readonly height: number
  readonly tone: Tone
  readonly lift?: Lift
}

export interface EngraveConfig {
  /** Folders relative to the project root (the parent of scripts/). */
  readonly sourceDir: string
  readonly outDir: string
  readonly palette: Palette
  readonly jobs: readonly EngraveJob[]
}

const PERIOD = 6 // line spacing in output pixels
const HATCH_ANGLE = (22 * Math.PI) / 180
const CROSS_ANGLE = (-38 * Math.PI) / 180
const CROSS_BELOW = 0.38 // tones darker than this get a second set of lines
const LINE_SOFTNESS = 0.09
const GRAIN = 6

/** Gaussian blur and per-channel gamma at source resolution; edges are weighted by what lies inside. */
function lift(src: Raster, { gamma, blur }: Lift): Raster {
  const blurred = blur > 0 ? gaussianBlur(src, blur) : src
  const curve = new Uint8ClampedArray(256)
  for (let v = 0; v < 256; v++) curve[v] = 255 * Math.pow(v / 255, gamma)
  const data = new Uint8ClampedArray(blurred.data.length)
  for (let i = 0; i < data.length; i++) data[i] = curve[blurred.data[i]]
  return { ...blurred, data }
}

function gaussianBlur(src: Raster, sigma: number): Raster {
  const { width: w, height: h, channels: ch } = src
  const radius = Math.ceil(sigma * 3)
  const kernel = Array.from({ length: 2 * radius + 1 }, (_, k) =>
    Math.exp(-((k - radius) ** 2) / (2 * sigma * sigma)),
  )
  const pass = (input: Float32Array, horizontal: boolean): Float32Array => {
    const output = new Float32Array(input.length)
    const len = horizontal ? w : h
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const pos = horizontal ? x : y
        for (let c = 0; c < ch; c++) {
          let sum = 0
          let weight = 0
          for (let k = -radius; k <= radius; k++) {
            const p = pos + k
            if (p < 0 || p >= len) continue
            const j = horizontal ? y * w + p : p * w + x
            sum += input[j * ch + c] * kernel[k + radius]
            weight += kernel[k + radius]
          }
          output[(y * w + x) * ch + c] = sum / weight
        }
      }
    }
    return output
  }
  const out = pass(pass(Float32Array.from(src.data), true), false)
  return { width: w, height: h, channels: ch, data: Uint8ClampedArray.from(out) }
}

/** Scales the picture to cover width x height and centres it, sampling bilinearly like a canvas drawImage. */
function cover(src: Raster, width: number, height: number): Raster {
  const { width: w, height: h, channels: ch } = src
  const scale = Math.max(width / w, height / h)
  const ox = (width - w * scale) / 2
  const oy = (height - h * scale) / 2
  const data = new Uint8ClampedArray(width * height * ch)
  for (let y = 0; y < height; y++) {
    const sy = Math.min(h - 1, Math.max(0, (y + 0.5 - oy) / scale - 0.5))
    const y0 = Math.floor(sy)
    const y1 = Math.min(h - 1, y0 + 1)
    const fy = sy - y0
    for (let x = 0; x < width; x++) {
      const sx = Math.min(w - 1, Math.max(0, (x + 0.5 - ox) / scale - 0.5))
      const x0 = Math.floor(sx)
      const x1 = Math.min(w - 1, x0 + 1)
      const fx = sx - x0
      for (let c = 0; c < ch; c++) {
        const top =
          src.data[(y0 * w + x0) * ch + c] * (1 - fx) + src.data[(y0 * w + x1) * ch + c] * fx
        const bottom =
          src.data[(y1 * w + x0) * ch + c] * (1 - fx) + src.data[(y1 * w + x1) * ch + c] * fx
        data[(y * width + x) * ch + c] = top * (1 - fy) + bottom * fy
      }
    }
  }
  return { width, height, channels: ch, data }
}

/** Rec. 709 luma of the gamma-encoded values, 0 to 1. */
function luminance(src: Raster): Float32Array {
  const n = src.width * src.height
  const lum = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const p = i * src.channels
    lum[i] = (0.2126 * src.data[p] + 0.7152 * src.data[p + 1] + 0.0722 * src.data[p + 2]) / 255
  }
  return lum
}

/** Box blur of radius r with clamped edges, rows then columns (a running sum, as in the original). */
function boxBlur(a: Float32Array, w: number, h: number, r: number): Float32Array {
  const rows = new Float32Array(a.length)
  const out = new Float32Array(a.length)
  const span = 2 * r + 1
  for (let y = 0; y < h; y++) {
    let acc = 0
    for (let x = -r; x <= r; x++) acc += a[y * w + Math.min(w - 1, Math.max(0, x))]
    for (let x = 0; x < w; x++) {
      rows[y * w + x] = acc / span
      acc += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)]
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0
    for (let y = -r; y <= r; y++) acc += rows[Math.min(h - 1, Math.max(0, y)) * w + x]
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / span
      acc += rows[Math.min(h - 1, y + r + 1) * w + x] - rows[Math.max(0, y - r) * w + x]
    }
  }
  return out
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))
const fract = (v: number): number => ((v % 1) + 1) % 1

/** Coverage of a line of the given half width at phase f (0 to 1 across one period), with soft edges. */
const line = (halfWidth: number, f: number): number =>
  clamp01((halfWidth - Math.abs(f - 0.5)) / LINE_SOFTNESS + 0.5)

/**
 * Engraves a luminance field (0 to 1, row-major) into RGB bytes: wavy parallel lines whose width
 * follows the tone, cross-hatching in the shadows, ink along edges, and a fixed paper grain.
 */
function engrave(
  lum: Float32Array,
  width: number,
  height: number,
  tone: Tone,
  palette: Palette,
): Uint8ClampedArray {
  const fine = boxBlur(boxBlur(lum, width, height, 2), width, height, 2)
  const wide = boxBlur(lum, width, height, 18)
  const st = Math.sin(HATCH_ANGLE)
  const ct = Math.cos(HATCH_ANGLE)
  const s2 = Math.sin(CROSS_ANGLE)
  const c2 = Math.cos(CROSS_ANGLE)
  const out = new Uint8ClampedArray(width * height * 3)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const t = Math.pow(
        clamp01(0.5 + (fine[i] - wide[i]) * tone.local + (wide[i] - 0.5) * tone.global),
        0.9,
      )
      const ex = fine[i + (x < width - 1 ? 1 : 0)] - fine[i - (x > 0 ? 1 : 0)]
      const ey = fine[i + (y < height - 1 ? width : 0)] - fine[i - (y > 0 ? width : 0)]
      const edge = Math.sqrt(ex * ex + ey * ey) * 6
      // The hatch phase bends with a slow wave and with the tone, so lines follow the forms.
      const u =
        x * st - y * ct + 5 * Math.sin(x / 47 + y / 91) + 9 * (wide[i] - 0.5) + 6 * (fine[i] - 0.5)
      let a = line(0.5 * Math.pow(1 - t, 1.15), fract(u / PERIOD))
      if (t < CROSS_BELOW) {
        const u2 = x * s2 - y * c2 + 4 * Math.sin(y / 53)
        a = Math.max(a, line((0.5 * (CROSS_BELOW - t)) / CROSS_BELOW, fract(u2 / (PERIOD * 0.9))))
      }
      a = Math.max(a, clamp01((edge - 0.35) * 1.6))
      // Hash noise in (-GRAIN, GRAIN); the sign of % follows the dividend.
      const grain = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) * GRAIN
      for (let k = 0; k < 3; k++)
        out[i * 3 + k] = palette.paper[k] * (1 - a) + palette.ink[k] * a + grain
    }
  }
  return out
}

/** Decodes a picture (first frame of an animation), or a rectangle of it, to 8-bit sRGB RGBA. */
async function readRaster(file: string, crop?: Crop): Promise<Raster> {
  const image = sharp(file, { pages: 1 })
  const { data, info } = await (crop ? image.extract(crop) : image)
    .toColourspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  return { data, width: info.width, height: info.height, channels: info.channels }
}

async function renderJob(job: EngraveJob, sourceDir: string, palette: Palette): Promise<Buffer> {
  let src = await readRaster(path.resolve(sourceDir, job.source), job.crop)
  if (job.lift) src = lift(src, job.lift)
  const sized = cover(src, job.width, job.height)
  const rgb = engrave(luminance(sized), job.width, job.height, job.tone, palette)
  return sharp(rgb, { raw: { width: job.width, height: job.height, channels: 3 } })
    .png({ compressionLevel: 9 })
    .toBuffer()
}

async function main(): Promise<void> {
  const scripts = path.dirname(fileURLToPath(import.meta.url))
  const root = path.resolve(scripts, "..")
  const { default: config } = (await import(
    pathToFileURL(path.join(scripts, "engrave.config.ts")).href
  )) as { default: EngraveConfig }
  const filter = process.argv[2]
  const jobs = config.jobs.filter((job) => !filter || job.id.includes(filter))
  for (const job of jobs) {
    const file = path.resolve(root, config.outDir, job.out)
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(
      file,
      await renderJob(job, path.resolve(root, config.sourceDir), config.palette),
    )
    console.log(`${job.id.padEnd(24)} ${job.width}x${job.height}  ${path.relative(root, file)}`)
  }
}

await main()
