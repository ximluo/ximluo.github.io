import beadFrag from "./shaders/bead.frag"
import beadVert from "./shaders/bead.vert"
import sceneBlock from "./shaders/scene.glsl"
import seedFrag from "./shaders/seed.frag"
import seedVert from "./shaders/seed.vert"
import stalkFrag from "./shaders/stalk.frag"
import stalkVert from "./shaders/stalk.vert"
import footFrag from "./shaders/foot.frag"
import wallFrag from "./shaders/wall.frag"
import wallVert from "./shaders/wall.vert"
import { BEAD_RADIUS, RECEPTACLE_RADIUS, WALL_Y } from "./solve"

/* The WebGL2 renderer. A frame is eight draw calls into two targets:

     halo buffer (one channel, coarser than the canvas: nothing in it is sharp)
       1. every seed's beak and filaments, projected along the sun onto the wall as soft strokes, added up
       2. the stalk's shadow, likewise
     canvas
       3. the halo, as shade over the wall
       4. the beads' shadows, the dots of the name, at full resolution
       5. the seeds   6. the stalk and receptacle   7. the beads
       8. the fade at the hero's foot

   The canvas is transparent. It holds only what lies over the wall, premultiplied: shadow as ink at some
   opacity, glass as ink and white. The wall itself, its colour and its grain, is the page's own
   background showing through, so the hero has no edge and follows the page whatever the wall is.

   Seeds are instanced: the simulation uploads sixteen floats per seed and the vertex shaders build each
   filament from them, for the picture and for the shadow alike. Nothing is depth-tested: the scene is
   threads of ink, and they are blended in the order they are stored. */

/** Floats per seed instance: the four vec4 attributes of shaders/seed.vert. */
export const INSTANCE_FLOATS = 16
/** Filaments of a pappus at full quality; fewer are drawn when frames run long. */
export const FILAMENTS = 11

/** Offsets of the Scene uniform block (shaders/scene.glsl) in its array of floats. */
export const SCENE = {
  viewProj: 0,
  sun: 16,
  eye: 20,
  viewport: 24,
  film: 28,
  frame: 32,
  foot: 36,
  ink: 40,
  head: 44,
  stalk: 48,
  floats: 64,
} as const

/** Angular radius of the sun, 0.265 degrees, as a tangent: it sets how soft every shadow is. */
export const SUN_RADIUS = 0.004625
/** The poster's frame fades to bare wall over this much film at its edge. */
const FRAME_FEATHER = 0.035

/* The look, in metres and in opacities. These become constants in the shaders. */
const LOOK = {
  WALL_Y,
  FRAME_FEATHER,
  BEAD_RADIUS,
  RECEPTACLE_RADIUS,
  BEAK_RADIUS: 0.00032,
  FILAMENT_RADIUS: 0.00011,
  STALK_RADIUS: 0.0022,
  /** Length of a pappus filament, in head radii. */
  PAPPUS_LENGTH: 0.13,
  /** Opacity of a beak and of a filament at its root, before the depth cue. */
  BEAK_INK: 0.21,
  FILAMENT_INK: 0.2,
  /** Exponent of the Kajiya-Kay glint: higher lights fewer threads, more sharply. And how much brighter
      than paper white the sun's reflection is: a glinting thread reads as white even when it is thinner
      than a pixel. */
  GLINT_TIGHTNESS: 130,
  GLINT_GAIN: 2.2,
  /** How much sunlight a glass thread stops, and a bead. */
  GLASS_SHADOW: 0.026,
  DOT_INK: 0.92,
  /** A full shadow is ink at this opacity over the wall: the sky still lights it. */
  SHADE: 0.72,
}

const HEADER =
  "#version 300 es\nprecision highp float;\n" +
  Object.entries(LOOK)
    .map(([name, value]) => `#define ${name} ${value.toExponential()}\n`)
    .join("") +
  /* Where the sun glints on a bead, in the bead's disc. */
  "#define GLINT_AT vec2(.38,.42)\n"

/* When the halo buffer cannot be a float texture it is 8 bits, storing occlusion times this gain: finer
   steps for the faint shadows, at the cost of clipping where occlusion passes 1 / gain. */
const BYTE_HALO_GAIN = 5

export interface Renderer {
  /** The Scene uniform block; fill it, then draw. */
  readonly scene: Float32Array
  /** Sizes the halo buffer, in pixels. */
  resize(haloWidth: number, haloHeight: number): void
  /** Draws `seeds` instances from `instances`, with `filaments` filaments to a pappus. */
  draw(instances: Float32Array, seeds: number, filaments: number): void
}

/** Thrown when a shader does not compile or link; the hero then keeps its poster. */
class ShaderError extends Error {}

function program(
  gl: WebGL2RenderingContext,
  vertex: string,
  fragment: string,
  shadow = false,
): WebGLProgram {
  const made = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) throw new ShaderError("no shader")
    gl.shaderSource(
      shader,
      HEADER + (shadow ? "#define SHADOW\n" : "") + sceneBlock + "\n" + source,
    )
    gl.compileShader(shader)
    gl.attachShader(made, shader)
  }
  gl.linkProgram(made)
  return made
}

/** The vertices one seed is drawn from: for the beak and each filament, a strip of quads along it. Each
    vertex is (filament, distance along, side). Filaments come in order, so drawing fewer indices draws
    fewer filaments. */
function seedTemplate(): { vertices: Float32Array; indices: Uint16Array } {
  const vertices: number[] = []
  const indices: number[] = []
  for (let filament = -1; filament < FILAMENTS; filament++) {
    const stops = filament < 0 ? [0, 1] : [0, 0.5, 1]
    stops.forEach((t, i) => {
      const at = vertices.length / 3
      vertices.push(filament, t, -1, filament, t, 1)
      if (i) indices.push(at - 2, at - 1, at, at, at - 1, at + 1)
    })
  }
  return { vertices: Float32Array.from(vertices), indices: Uint16Array.from(indices) }
}

/** Index count of a seed drawn with `filaments` filaments: two triangles for the beak, four for each. */
const seedIndices = (filaments: number) => 6 + 12 * filaments

/** The stalk as a triangle strip of (distance along, side), with most of its steps in the last stretch
    where the tube swells into the receptacle. */
function stalkTemplate(): Float32Array {
  const strip: number[] = []
  const TUBE = 16
  const BALL = 14
  for (let i = 0; i <= TUBE + BALL; i++) {
    const t = i <= TUBE ? (i / TUBE) * 0.985 : 0.985 + ((i - TUBE) / BALL) * 0.015
    strip.push(t, -1, t, 1)
  }
  return Float32Array.from(strip)
}

export function createRenderer(gl: WebGL2RenderingContext): Renderer {
  const scene = new Float32Array(SCENE.floats)

  /* A float halo buffer where the browser can render to one, which is nearly everywhere. */
  const float =
    gl.getExtension("EXT_color_buffer_half_float") ?? gl.getExtension("EXT_color_buffer_float")
  scene[SCENE.ink + 3] = float ? 1 : BYTE_HALO_GAIN

  const programs = {
    seed: program(gl, seedVert, seedFrag),
    seedShadow: program(gl, seedVert, seedFrag, true),
    bead: program(gl, beadVert, beadFrag),
    beadShadow: program(gl, beadVert, beadFrag, true),
    stalk: program(gl, stalkVert, stalkFrag),
    stalkShadow: program(gl, stalkVert, stalkFrag, true),
    wall: program(gl, wallVert, wallFrag),
    foot: program(gl, wallVert, footFrag),
  }
  /* Link status is read only after every program has been submitted, so drivers that compile in
     parallel can. */
  for (const made of Object.values(programs)) {
    if (!gl.getProgramParameter(made, gl.LINK_STATUS))
      throw new ShaderError(
        gl.getProgramInfoLog(made) ||
          (gl.getAttachedShaders(made) ?? []).map((shader) => gl.getShaderInfoLog(shader)).join(""),
      )
    gl.uniformBlockBinding(made, gl.getUniformBlockIndex(made, "Scene"), 0)
  }

  const sceneBuffer = gl.createBuffer()
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, sceneBuffer)
  gl.bufferData(gl.UNIFORM_BUFFER, scene.byteLength, gl.DYNAMIC_DRAW)

  const instanceBuffer = gl.createBuffer()
  let instanceBytes = 0

  /** A vertex array whose attribute 0 is `shape` (`size` floats a vertex) and whose attributes 1 to 4 are
      the instance's four vec4s. */
  const instanced = (shape: Float32Array, size: number): WebGLVertexArrayObject => {
    const array = gl.createVertexArray()
    gl.bindVertexArray(array)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, shape, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, size, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer)
    for (let i = 1; i <= 4; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, INSTANCE_FLOATS * 4, (i - 1) * 16)
      gl.vertexAttribDivisor(i, 1)
    }
    return array
  }

  const template = seedTemplate()
  const seedArray = instanced(template.vertices, 3)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, template.indices, gl.STATIC_DRAW)
  const beadArray = instanced(Float32Array.of(-1, -1, 1, -1, -1, 1, 1, 1), 2)

  const stalk = stalkTemplate()
  const stalkArray = gl.createVertexArray()
  gl.bindVertexArray(stalkArray)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, stalk, gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  /* The wall is one triangle twice the size of the viewport. */
  const wallArray = gl.createVertexArray()
  gl.bindVertexArray(wallArray)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, Float32Array.of(0, 0, 2, 0, 0, 2), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  /* The halo: a texture that is drawn into and then read back, smoothly, by the wall pass. */
  const halo = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, halo)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  const haloTarget = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, haloTarget)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, halo, 0)
  let haloWidth = 1
  let haloHeight = 1

  gl.clearColor(0, 0, 0, 0)

  return {
    scene,

    resize(width, height) {
      haloWidth = width
      haloHeight = height
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        float ? gl.R16F : gl.R8,
        width,
        height,
        0,
        gl.RED,
        float ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
        null,
      )
    },

    draw(instances, seeds, filaments) {
      scene[SCENE.viewport + 2] = haloWidth
      scene[SCENE.viewport + 3] = haloHeight
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, scene)
      gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer)
      if (instanceBytes !== instances.byteLength)
        gl.bufferData(gl.ARRAY_BUFFER, (instanceBytes = instances.byteLength), gl.DYNAMIC_DRAW)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, instances, 0, seeds * INSTANCE_FLOATS)
      const indices = seedIndices(filaments)

      gl.bindFramebuffer(gl.FRAMEBUFFER, haloTarget)
      gl.viewport(0, 0, haloWidth, haloHeight)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.useProgram(programs.seedShadow)
      gl.bindVertexArray(seedArray)
      gl.drawElementsInstanced(gl.TRIANGLES, indices, gl.UNSIGNED_SHORT, 0, seeds)
      gl.useProgram(programs.stalkShadow)
      gl.bindVertexArray(stalkArray)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, stalk.length / 2)

      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.disable(gl.BLEND)
      gl.useProgram(programs.wall)
      gl.bindVertexArray(wallArray)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      /* Everything over the wall is premultiplied ink. */
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.useProgram(programs.beadShadow)
      gl.bindVertexArray(beadArray)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, seeds)
      gl.useProgram(programs.seed)
      gl.bindVertexArray(seedArray)
      gl.drawElementsInstanced(gl.TRIANGLES, indices, gl.UNSIGNED_SHORT, 0, seeds)
      /* The stalk goes over the seeds: its receptacle is the bright hub they are rooted in. */
      gl.useProgram(programs.stalk)
      gl.bindVertexArray(stalkArray)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, stalk.length / 2)
      gl.useProgram(programs.bead)
      gl.bindVertexArray(beadArray)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, seeds)

      /* At the hero's foot everything thins to nothing: the strip is multiplied by a ramp, colour and
         opacity alike, so the stalk and anything drifting past leave gently and the page shows through. */
      const foot = Math.ceil(scene[SCENE.foot] as number)
      if (foot) {
        gl.blendFunc(gl.ZERO, gl.SRC_ALPHA)
        gl.enable(gl.SCISSOR_TEST)
        gl.scissor(0, 0, gl.drawingBufferWidth, foot)
        gl.useProgram(programs.foot)
        gl.bindVertexArray(wallArray)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        gl.disable(gl.SCISSOR_TEST)
      }
    },
  }
}
