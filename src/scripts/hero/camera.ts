import { cross, dot, normalize, sub, type Vec3 } from "./vec"

/* The camera never moves, so it is described once per layout by where it stands and what it looks at.
   What it sees is measured on its film: the plane one unit in front of it, x to the right and y up.
   A layout is composed on the film, and a viewport shows a rectangle of it (see compositions.ts). */

export interface Camera {
  readonly position: Vec3
  readonly right: Vec3
  readonly up: Vec3
  readonly forward: Vec3
}

/** A rectangle on the film. */
export interface Rect {
  readonly left: number
  readonly bottom: number
  readonly right: number
  readonly top: number
}

/** A camera standing at `position` and looking at `target`, with the world's z axis up. */
export function lookAt(position: Vec3, target: Vec3): Camera {
  const forward = normalize(sub(target, position))
  const right = normalize(cross(forward, [0, 0, 1]))
  return { position, right, up: cross(right, forward), forward }
}

/** Where a world point lands on the film (x, y), and its distance along the view (depth). */
export function toFilm(camera: Camera, point: Vec3): readonly [number, number, number] {
  const v = sub(point, camera.position)
  const depth = dot(v, camera.forward)
  return [dot(v, camera.right) / depth, dot(v, camera.up) / depth, depth]
}

const NEAR = 0.1
const FAR = 10

/** The matrix that takes world points to clip space so that `rect` of the film fills the viewport:
    an off-centre perspective frustum times the camera's rigid motion, column-major for WebGL. */
export function viewProjection(camera: Camera, rect: Rect, out: Float32Array): Float32Array {
  const { position, right, up, forward } = camera
  const sx = 2 / (rect.right - rect.left)
  const sy = 2 / (rect.top - rect.bottom)
  const ox = -(rect.right + rect.left) / (rect.right - rect.left)
  const oy = -(rect.top + rect.bottom) / (rect.top - rect.bottom)
  const a = (FAR + NEAR) / (FAR - NEAR)
  const b = (-2 * FAR * NEAR) / (FAR - NEAR)
  /* Rows of the projection applied to (x, y, depth, 1) in camera space: clip.x = sx x + ox depth, and so
     on, with clip.w = depth. Each camera axis contributes one column per world axis. */
  for (let axis = 0; axis < 3; axis++) {
    const r = right[axis] as number
    const u = up[axis] as number
    const f = forward[axis] as number
    out[axis * 4] = sx * r + ox * f
    out[axis * 4 + 1] = sy * u + oy * f
    out[axis * 4 + 2] = a * f
    out[axis * 4 + 3] = f
  }
  const x = -dot(right, position)
  const y = -dot(up, position)
  const depth = -dot(forward, position)
  out[12] = sx * x + ox * depth
  out[13] = sy * y + oy * depth
  out[14] = a * depth + b
  out[15] = depth
  return out
}
