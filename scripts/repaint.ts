// Repaints a picture with the garden's own brush (src/scripts/garden), for the pictures on Work at rest, in
// the picture's own colours, so that only the paint goes when it is pointed at.
// It needs a browser's WebGL2, so it runs on the development server: in the page's console,
//
//   const { repaint } = await import("/scripts/repaint.ts")
//   await repaint("/src/assets/work/neuroscent.jpg")
//
// resolves with the painting as a JPEG data URL, to be saved as src/assets/painted/<id>.jpg.
// A clip is repainted frame by frame the same way, ten a second, joined into a video in the clip sources
// (painted/<id>.mp4) and cut by npm run clips.

import { clamp, mix, mulberry, noise, smooth } from "../src/scripts/garden/random"
import { createRenderer, type Renderer } from "../src/scripts/garden/renderer"

const WIDTH = 1280
const HEIGHT = 854
/** The picture is read at half size. */
const W = WIDTH / 2
const H = HEIGHT / 2

type Plane = Float32Array

/** A box blur, run twice, of one plane. */
function blur(source: Plane, radius: number): Plane {
  let from = source
  for (let run = 0; run < 2; run++)
    for (const [length, count, step, stride] of [
      [W, H, 1, W],
      [H, W, W, 1],
    ] as const) {
      const to = new Float32Array(W * H)
      for (let line = 0; line < count; line++) {
        const at = (i: number) => from[line * stride + clamp(i, 0, length - 1) * step] ?? 0
        let sum = 0
        for (let i = -radius; i <= radius; i++) sum += at(i)
        for (let i = 0; i < length; i++) {
          to[line * stride + i * step] = sum / (radius * 2 + 1)
          sum += at(i + radius + 1) - at(i - radius)
        }
      }
      from = to
    }
  return from
}

let easel: { canvas: HTMLCanvasElement; renderer: Renderer } | undefined

function setUp(half: number) {
  const canvas = document.createElement("canvas")
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false })
  if (!gl) throw new Error("No WebGL2")
  const renderer = createRenderer(gl, [0, 0], false, false)
  renderer.resize({ width: WIDTH, height: HEIGHT, half, top: 0, span: 1, pixel: 12, detail: 1 })
  return { canvas, renderer }
}

export async function repaint(url: string): Promise<string> {
  const image = new Image()
  image.src = url
  await image.decode()
  const reader = new OffscreenCanvas(W, H).getContext("2d")
  if (!reader) throw new Error("No 2D canvas")
  const scale = Math.max(W / image.width, H / image.height)
  reader.drawImage(
    image,
    (W - image.width * scale) / 2,
    (H - image.height * scale) / 2,
    image.width * scale,
    image.height * scale,
  )
  const { data } = reader.getImageData(0, 0, W, H)
  const planes = [0, 1, 2].map((c) =>
    Float32Array.from({ length: W * H }, (_, i) => (data[i * 4 + c] ?? 0) / 255),
  )
  const levels = [9, 4, 2, 1, 0].map((radius) => planes.map((plane) => blur(plane, radius)))

  /* Which way the picture runs at each point: along its edges, from the averaged gradient tensor. */
  const light = blur(
    Float32Array.from(
      { length: W * H },
      (_, i) =>
        (planes[0]?.[i] ?? 0) * 0.3 + (planes[1]?.[i] ?? 0) * 0.59 + (planes[2]?.[i] ?? 0) * 0.11,
    ),
    1,
  )
  const xx = new Float32Array(W * H)
  const yy = new Float32Array(W * H)
  const xy = new Float32Array(W * H)
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x
      const dx = (light[i + 1] ?? 0) - (light[i - 1] ?? 0)
      const dy = (light[i + W] ?? 0) - (light[i - W] ?? 0)
      xx[i] = dx * dx
      yy[i] = dy * dy
      xy[i] = dx * dy
    }
  const [sxx, syy, sxy] = [blur(xx, 5), blur(yy, 5), blur(xy, 5)]
  const detail = blur(
    Float32Array.from({ length: W * H }, (_, i) => Math.sqrt((xx[i] ?? 0) + (yy[i] ?? 0))),
    3,
  )

  const random = mulberry(5)
  const half = WIDTH / HEIGHT / 2
  const strokes: number[] = []
  const passes = [
    { step: 0.05, length: 0.17, width: 0.07, from: 0 },
    { step: 0.03, length: 0.1, width: 0.032, from: 0 },
    { step: 0.0155, length: 0.052, width: 0.0155, from: 0.012 },
    { step: 0.0085, length: 0.026, width: 0.0078, from: 0.022 },
    { step: 0.0048, length: 0.014, width: 0.0044, from: 0.05 },
  ]
  passes.forEach(({ step, length, width, from }, pass) => {
    const cells: [number, number][] = []
    for (let y = -step; y < 1 + step; y += step * 0.7)
      for (let x = -half - step; x < half + step; x += step)
        cells.push([x + (random() - 0.5) * step, y + (random() - 0.5) * step])
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      const swap = cells[i] as [number, number]
      cells[i] = cells[j] as [number, number]
      cells[j] = swap
    }
    for (const [x, y] of cells) {
      /* Drawn for every cell, painted or not, so in a moving picture each stroke stays the same stroke. */
      const [r1, r2, r3, r4, r5] = [random(), random(), random(), random(), random()]
      const i =
        clamp(Math.round(y * H), 0, H - 1) * W +
        clamp(Math.round((x / half / 2 + 0.5) * W), 0, W - 1)
      if ((detail[i] ?? 0) < from) continue
      const a = sxx[i] ?? 0
      const c = syy[i] ?? 0
      const b = sxy[i] ?? 0
      const sure = smooth(0.00002, 0.0006, a + c)
      const edge = 0.5 * Math.atan2(2 * b, a - c) + Math.PI / 2
      const drift = -0.25 + (noise(x * 2.4 + 3, y * 3) - 0.5) * 1.6
      const turn = edge - drift - Math.PI * Math.round((edge - drift) / Math.PI)
      const plane = levels[pass] ?? []
      const [r, g, bl] = [plane[0]?.[i] ?? 0, plane[1]?.[i] ?? 0, plane[2]?.[i] ?? 0]
      const value = (r1 - 0.5) * 0.07
      strokes.push(
        x,
        y,
        drift + turn * sure,
        length * mix(0.7, 1.3, r2),
        width * mix(0.75, 1.25, r3),
      )
      strokes.push(
        (r4 - 0.5) * 0.2,
        r5,
        0,
        clamp(r + value),
        clamp(g + value),
        clamp(bl + value),
        x,
        y,
        -100,
      )
    }
  })

  const { canvas, renderer } = (easel ??= setUp(half))
  renderer.setLayer(0, new Float32Array(strokes))
  renderer.paint(0, 0)
  renderer.show(new Float32Array(6), 0, [0, 0, 0])
  return canvas.toDataURL("image/jpeg", 0.92)
}
