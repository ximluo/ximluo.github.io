import { compositions, viewOf, type LayoutName } from "./compositions"
import { createRenderer, FILAMENTS, INSTANCE_FLOATS } from "./renderer"
import { createScene, frameScene, haloScale, type Colour } from "./scene"
import { toFilm } from "./camera"
import { shadowOf, WALL_Y } from "./solve"

/* Tools for scripts/hero-posters.ts, which bundles this file into a page of its own; no page of the site
   loads it.

   capture   the poster of a layout, straight from the renderer
   measure   frame pacing and CPU time of a scene drawn in its own canvas, any number of times a frame:
             the frame time added per extra draw, once vsync no longer hides it, is the GPU's cost
   trace     a seed's bead and its shadow while the wind moves it

   Each builds its own scene and canvas from the same modules the hero uses, so the live hero needs no
   test hooks of its own. */

const BLACK: Colour = [0, 0, 0]

function sceneOf(layout: LayoutName) {
  const composition = compositions.find(({ name }) => name === layout)
  if (!composition) throw new Error(`No layout called ${layout}`)
  return createScene(composition)
}

function contextOf(canvas: HTMLCanvasElement): WebGL2RenderingContext {
  const gl = canvas.getContext("webgl2", { antialias: false, depth: false })
  if (!gl) throw new Error("WebGL2 is not available")
  return gl
}

/** The page's ink: the colour of its text. */
function inkOf(): Colour {
  const [r = 0, g = 0, b = 0] = (getComputedStyle(document.body).color.match(/[\d.]+/g) ?? []).map(
    Number,
  )
  return [r / 255, g / 255, b / 255]
}

/** The poster of a layout, `width` pixels wide, as a PNG data URL: the frame at rest, with nothing faded
    at its foot. The canvas is transparent wherever the wall is bare and holds only what lies over it,
    so the poster carries no wall colour of its own and sits on any. */
function capture(layout: LayoutName, width: number): string {
  const scene = sceneOf(layout)
  const { poster } = scene.composition
  const height = Math.round((width * (poster.top - poster.bottom)) / (poster.right - poster.left))
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const gl = contextOf(canvas)
  const renderer = createRenderer(gl)
  frameScene(renderer.scene, scene, poster, width, height, inkOf(), 0)
  /* A poster is shown at about two of its pixels to a CSS pixel; the halo is sized as the live hero
     would size it for that. */
  const coarse = haloScale(scene, width / 2 / (poster.right - poster.left))
  renderer.resize(Math.round((width / 2) * coarse), Math.round((height / 2) * coarse))
  scene.simulation.step(0)
  scene.simulation.writeScene(renderer.scene)
  renderer.draw(scene.simulation.instances, scene.simulation.count, FILAMENTS)
  /* Read in the same task as the draw, before the browser clears the drawing buffer. */
  const png = canvas.toDataURL("image/png")
  gl.getExtension("WEBGL_lose_context")?.loseContext()
  return png
}

interface Measurement {
  renderer: string
  canvas: readonly [number, number]
  seeds: number
  frames: number
  /** Milliseconds between frames: mean, median, 95th percentile, worst. */
  interval: readonly [number, number, number, number]
  /** Mean CPU milliseconds a frame: stepping the simulation, and issuing the draw (upload included). */
  simulate: number
  submit: number
  drawCalls: number
  triangles: number
}

/** Runs a layout in a canvas over the page for `seconds`, drawing each frame `draws` times, and reports
    how it paced. With `blow`, a breath lands on the head at the start. */
async function measure(options: {
  layout: LayoutName
  width: number
  height: number
  ratio: number
  seconds: number
  draws?: number
  blow?: boolean
}): Promise<Measurement> {
  const { layout, width, height, ratio, seconds, draws = 1, blow = false } = options
  const scene = sceneOf(layout)
  const { simulation } = scene
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(width * ratio)
  canvas.height = Math.round(height * ratio)
  canvas.style.cssText = `position:fixed;z-index:99;left:0;top:0;width:${width}px;height:${height}px`
  document.body.append(canvas)
  const gl = contextOf(canvas)
  const renderer = createRenderer(gl)
  const view = viewOf(scene.composition, width, height)
  simulation.setBounds(view.film)
  frameScene(renderer.scene, scene, view.film, canvas.width, canvas.height, inkOf(), 0)
  const coarse = haloScale(scene, view.scale)
  renderer.resize(Math.round(width * coarse), Math.round(height * coarse))
  if (blow) simulation.blow(scene.head[0], scene.head[1])

  const stamps: number[] = []
  let simulate = 0
  let submit = 0
  let most = 0

  await new Promise<void>((done) => {
    const until = performance.now() + seconds * 1000
    let last = 0
    const tick = (now: number) => {
      stamps.push(now)
      const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60
      last = now
      const t0 = performance.now()
      simulation.step(dt)
      simulation.writeScene(renderer.scene)
      const t1 = performance.now()
      most = Math.max(most, simulation.count)
      for (let k = 0; k < draws; k++)
        renderer.draw(simulation.instances, simulation.count, FILAMENTS)
      simulate += t1 - t0
      submit += performance.now() - t1
      if (now < until) requestAnimationFrame(tick)
      else done()
    }
    requestAnimationFrame(tick)
  })

  const info = gl.getExtension("WEBGL_debug_renderer_info")
  const renderName = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  canvas.remove()
  gl.getExtension("WEBGL_lose_context")?.loseContext()
  const gaps = stamps.slice(1).map((stamp, i) => stamp - (stamps[i] as number))
  const sorted = [...gaps].sort((a, b) => a - b)
  const mean = (values: readonly number[]) => values.reduce((sum, v) => sum + v, 0) / values.length
  /* Per seed: 2 triangles of beak and 4 a filament, drawn for the picture and again for the shadow;
     2 for the bead and 2 for its dot. Plus the wall's one and the stalk's strips. */
  const perSeed = 2 * (2 + 4 * FILAMENTS) + 4
  return {
    renderer: renderName,
    canvas: [canvas.width, canvas.height],
    seeds: most,
    frames: stamps.length,
    interval: [
      mean(gaps),
      sorted[sorted.length >> 1] ?? 0,
      sorted[Math.floor(sorted.length * 0.95)] ?? 0,
      sorted[sorted.length - 1] ?? 0,
    ],
    simulate: simulate / stamps.length,
    submit: submit / stamps.length / draws,
    drawCalls: 8,
    triangles: most * perSeed + 1 + 2 * 60,
  }
}

/** Follows one bead-carrying seed while a wind bends it, drawing that seed alone. Each sample compares
    where the picture shows its dot (the centre of the opaque pixels on the wall) with
    where the geometry says the bead's shadow falls: the bead carried along the sun to the wall, then
    through the camera. Both are in pixels of a 1440 by 900 view; `moved` is the dot's distance from
    where it rests. */
function trace(layout: LayoutName, frames = 90) {
  const scene = sceneOf(layout)
  const { simulation, design, camera } = scene
  const width = 1440
  const height = 900
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const gl = contextOf(canvas)
  const renderer = createRenderer(gl)
  const view = viewOf(scene.composition, width, height)
  simulation.setBounds(view.film)
  frameScene(renderer.scene, scene, view.film, width, height, BLACK, 0)
  const coarse = haloScale(scene, view.scale)
  renderer.resize(Math.round(width * coarse), Math.round(height * coarse))
  simulation.step(0)

  /* The first bead-carrying instance in drawing order, known from then on by its random number. */
  const { instances } = simulation
  let slot = 0
  while (!(instances[slot * INSTANCE_FLOATS + 13] as number)) slot++
  const mark = instances[slot * INSTANCE_FLOATS + 14]
  const one = new Float32Array(INSTANCE_FLOATS)
  const pixels = new Uint8Array(width * height * 4)
  const toPixel = (x: number, z: number) => {
    const [fx, fy] = toFilm(camera, [x, WALL_Y, z])
    return [(fx - view.film.left) * view.scale, (view.film.top - fy) * view.scale] as const
  }

  /** Half the side of the square searched for the dot, in pixels. */
  const REACH = 90
  const samples: { predicted: readonly number[]; measured: number[]; moved: number }[] = []
  let rest: readonly number[] | undefined
  for (let frame = 0; frame < frames; frame++) {
    /* For the first third of the run the pointer sweeps up through the head at a brisk pace, about
       900 px a second; then the seed is left to recover. */
    if (frame && frame < frames / 3) {
      const pace = 0.25
      const y = scene.head[1] + pace * (frame / 60 - frames / 360)
      const wind = pace * scene.head[2]
      simulation.air.push(
        scene.head[0] - 0.02,
        y,
        camera.up[0] * wind,
        camera.up[1] * wind,
        camera.up[2] * wind,
        pace / 60,
      )
    }
    if (frame) simulation.step(1 / 60)
    slot = 0
    while (slot < simulation.count && instances[slot * INSTANCE_FLOATS + 14] !== mark) slot++
    if (slot === simulation.count) break
    one.set(instances.subarray(slot * INSTANCE_FLOATS, (slot + 1) * INSTANCE_FLOATS))
    simulation.writeScene(renderer.scene)
    renderer.draw(one, 1, FILAMENTS)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)

    const back = one[12] as number
    const bead = [0, 1, 2].map((a) => (one[a] as number) - (one[4 + a] as number) * back)
    const predicted = toPixel(...shadowOf(bead as [number, number, number], design.sun))
    rest ??= predicted
    /* Within reach of where the dot rests, well clear of the head and the stalk, the dot is the only
       dark thing on the wall. */
    let sumX = 0
    let sumY = 0
    let weight = 0
    for (let y = Math.round((rest[1] as number) - REACH); y < (rest[1] as number) + REACH; y++)
      for (let x = Math.round((rest[0] as number) - REACH); x < (rest[0] as number) + REACH; x++) {
        const dark = pixels[((height - 1 - y) * width + x) * 4 + 3] as number
        if (dark < 40) continue
        sumX += (x + 0.5) * dark
        sumY += (y + 0.5) * dark
        weight += dark
      }
    samples.push({
      predicted,
      measured: [sumX / weight, sumY / weight],
      moved: Math.hypot(predicted[0] - (rest[0] as number), predicted[1] - (rest[1] as number)),
    })
  }
  gl.getExtension("WEBGL_lose_context")?.loseContext()
  return samples
}

declare global {
  interface Window {
    heroLab: { capture: typeof capture; measure: typeof measure; trace: typeof trace }
  }
}

window.heroLab = { capture, measure, trace }
