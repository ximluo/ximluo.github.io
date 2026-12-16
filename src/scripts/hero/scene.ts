import { lookAt, toFilm, viewProjection, type Camera, type Rect } from "./camera"
import type { Composition } from "./compositions"
import { SCENE, SUN_RADIUS } from "./renderer"
import { createSimulation, type Simulation } from "./simulation"
import { solve, type Design } from "./solve"

/* A layout brought to life: its design solved, its camera placed, its seeds given bodies. And the one
   place where a viewport is turned into the renderer's uniforms. */

export interface Scene {
  readonly composition: Composition
  readonly design: Design
  readonly camera: Camera
  readonly simulation: Simulation
  /** Where the head's centre rests on the film, and its distance from the camera. */
  readonly head: readonly [number, number, number]
}

export function createScene(composition: Composition): Scene {
  const design = solve(composition)
  const camera = lookAt(composition.camera.position, composition.camera.target)
  return {
    composition,
    design,
    camera,
    simulation: createSimulation(design, camera, composition.breeze, composition.stalkFoot),
    head: toFilm(camera, design.head),
  }
}

/** How coarse the halo buffer may be for a view at `scale` CSS pixels per film unit: its pixels per CSS
    pixel, at most 1. The softest thing in it is as wide as the sun's penumbra at the head's distance
    from the wall, and a pixel two thirds of that across loses nothing. */
export function haloScale({ composition, design, head }: Scene, scale: number): number {
  const penumbra = (composition.wallDistance / design.sun[1]) * SUN_RADIUS
  return Math.min(1, 1.5 / ((penumbra * scale) / head[2]))
}

export type Colour = readonly [number, number, number]

/** Fills the scene block for a view of the film drawn into `width` by `height` pixels, in ink of the
    given colour, fading out over the lowest `foot` pixels. The halo's size and gain belong to the
    renderer. */
export function frameScene(
  block: Float32Array,
  { composition, design, camera }: Scene,
  film: Rect,
  width: number,
  height: number,
  ink: Colour,
  foot: number,
): void {
  viewProjection(camera, film, block)
  block.set(design.sun, SCENE.sun)
  block[SCENE.sun + 3] = SUN_RADIUS
  block.set(camera.position, SCENE.eye)
  block[SCENE.eye + 3] = width / (film.right - film.left)
  block[SCENE.viewport] = width
  block[SCENE.viewport + 1] = height
  block.set([film.left, film.bottom, film.right - film.left, film.top - film.bottom], SCENE.film)
  const { poster } = composition
  block.set([poster.left, poster.bottom, poster.right, poster.top], SCENE.frame)
  block[SCENE.foot] = foot
  block.set(ink, SCENE.ink)
}
