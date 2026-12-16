import { CAP_HEIGHT, GLYPHS, GRID, KERNING, UNITS_PER_EM } from "./glyphs"

/* From lettering to dots: the name is set from the font's own outlines, filled on a fine raster, and
   stippled with a Poisson-disc pattern. Everything is integer or exact floating-point arithmetic on a
   seeded generator, so every browser produces the same dots, and so the same dandelion as the poster. */

/** A closed outline as x0, y0, x1, y1, …: x to the right and y up. */
export type Ring = readonly number[]

/** Straight pieces per quadratic curve: at the name's size a piece is well under a tenth of a millimetre off. */
const CURVE_STEPS = 4

/** One glyph contour, TrueType style (quadratic, with the on-curve point between two control points left
    implied), as a closed polygon moved by (x, y). */
function flatten(points: readonly number[], x: number, y: number): number[] {
  const count = points.length / 3
  const at = (i: number) => {
    const p = (((i % count) + count) % count) * 3
    return [points[p] as number, points[p + 1] as number, points[p + 2] as number] as const
  }
  const ring: number[] = []
  for (let i = 0; i < count; i++) {
    const [px, py, on] = at(i)
    if (on) {
      ring.push(x + px, y + py)
      continue
    }
    /* A control point: the curve runs between the on-curve points either side of it, real or implied. */
    const [ax, ay, aOn] = at(i - 1)
    const [bx, by, bOn] = at(i + 1)
    const x0 = aOn ? ax : (ax + px) / 2
    const y0 = aOn ? ay : (ay + py) / 2
    const x1 = bOn ? bx : (bx + px) / 2
    const y1 = bOn ? by : (by + py) / 2
    for (let step = aOn ? 1 : 0; step < CURVE_STEPS; step++) {
      const t = step / CURVE_STEPS
      const u = 1 - t
      ring.push(
        x + u * u * x0 + 2 * u * t * px + t * t * x1,
        y + u * u * y0 + 2 * u * t * py + t * t * y1,
      )
    }
  }
  return ring
}

/** The contours of one letter in font units, decoded from the steps glyphs.ts stores. */
function contours(letter: string, x: number, y: number): number[][] {
  const data = GLYPHS[letter] ?? []
  const rings: number[][] = []
  let px = 0
  let py = 0
  for (let i = 1; i < data.length;) {
    const count = data[i++] as number
    const points: number[] = []
    for (let k = 0; k < count; k++) {
      const step = data[i++] as number
      px += step >> 1
      py += data[i++] as number
      points.push(px * GRID, py * GRID, step & 1)
    }
    rings.push(flatten(points, x, y))
  }
  return rings
}

/** How the name is set: its lines, the line spacing in ems, and where it sits on the wall relative to the
    centre of the head's shadow. `hub: "gap"` puts the middle of a line's word space on that centre, so the
    hub of the clock's shadow falls between the words; `"above"` centres the lines and moves them down the
    light by `drop` ems, so the hub clears the tops of the letters. */
export interface Lettering {
  readonly lines: readonly string[]
  readonly leading: number
  readonly hub: "gap" | "above"
  readonly drop?: number
}

/** Sets the name in font units about the centre of the head's shadow. `light` is the unit direction of the
    sunlight along the wall. The block of lines is centred on y = 0 by its cap height before any drop. */
export function setLines(lettering: Lettering, light: readonly [number, number]): Ring[] {
  const { lines, leading, hub, drop = 0 } = lettering
  const lineHeight = leading * UNITS_PER_EM
  const top = (lineHeight * (lines.length - 1) + CAP_HEIGHT) / 2
  return lines.flatMap((line, row) => {
    const pens: number[] = []
    let pen = 0
    let gap: number | undefined
    for (let i = 0; i < line.length; i++) {
      const letter = line[i] as string
      const advance = GLYPHS[letter]?.[0] ?? 0
      if (letter === " ") gap ??= pen + advance / 2
      pens.push(pen)
      pen += advance + (KERNING[letter + (line[i + 1] ?? "")] ?? 0)
    }
    const origin = (hub === "gap" && gap) || pen / 2
    const x = drop * UNITS_PER_EM * light[0] - origin
    const baseline = drop * UNITS_PER_EM * light[1] + top - row * lineHeight - CAP_HEIGHT
    return [...line].flatMap((letter, i) => contours(letter, x + (pens[i] as number), baseline))
  })
}

export interface Stipple {
  /** Metres per font unit. */
  readonly unit: number
  /** Closest two dots may sit, in metres, across `axis`. */
  readonly spacing: number
  /** Dots keep this far from the edge of a stroke, in metres, wherever the stroke is thick enough. */
  readonly inset: number
  /** Along this unit direction dots sit `stretch` times farther apart: a dot's shadow is drawn out along
      the light, so fewer are needed that way. */
  readonly axis: readonly [number, number]
  readonly stretch: number
  readonly random: () => number
}

/** Raster cells per `spacing`: fine enough that the pattern does not show the grid. */
const CELLS_PER_SPACING = 9

/** Stipples the lettering: dots in metres (x0, y0, x1, y1, …), x to the right and y up, about the same
    origin as the rings. Deep parts of a stroke are filled first, then the centre lines of strokes too thin
    to hold an inset dot, so hairlines and serifs keep a single file of dots instead of vanishing. */
export function stipple(rings: readonly Ring[], options: Stipple): Float32Array {
  const { unit, spacing, inset, axis, stretch, random } = options
  const cell = spacing / CELLS_PER_SPACING
  const toCell = unit / cell

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const ring of rings)
    for (let i = 0; i < ring.length; i += 2) {
      minX = Math.min(minX, ring[i] as number)
      maxX = Math.max(maxX, ring[i] as number)
      minY = Math.min(minY, ring[i + 1] as number)
      maxY = Math.max(maxY, ring[i + 1] as number)
    }
  /* One empty cell all round, so every stroke has an outside to measure its depth from. */
  const left = Math.floor(minX * toCell) - 1
  const bottom = Math.floor(minY * toCell) - 1
  const width = Math.ceil(maxX * toCell) - left + 2
  const height = Math.ceil(maxY * toCell) - bottom + 2

  /* Fill by the non-zero winding rule, a row at a time: every edge that crosses the row's centre line
     adds its direction at the crossing, and the cells whose running sum is not zero are inside. */
  const depth = new Float32Array(width * height)
  const crossings: number[] = []
  for (let row = 0; row < height; row++) {
    const y = (row + bottom + 0.5) / toCell
    crossings.length = 0
    for (const ring of rings)
      for (let i = 0; i < ring.length; i += 2) {
        const j = (i + 2) % ring.length
        const y0 = ring[i + 1] as number
        const y1 = ring[j + 1] as number
        if (y0 <= y === y1 <= y) continue
        const x0 = ring[i] as number
        const x = x0 + ((y - y0) / (y1 - y0)) * ((ring[j] as number) - x0)
        /* The crossing as a cell boundary, with the edge's direction in the lowest bit. */
        crossings.push(Math.ceil(x * toCell - left - 0.5) * 2 + (y1 > y0 ? 1 : 0))
      }
    crossings.sort((a, b) => a - b)
    let winding = 0
    for (let k = 0; k < crossings.length - 1; k++) {
      winding += (crossings[k] as number) & 1 ? 1 : -1
      if (winding !== 0)
        depth.fill(
          Infinity,
          row * width + ((crossings[k] as number) >> 1),
          row * width + ((crossings[k + 1] as number) >> 1),
        )
    }
  }

  /* Depth inside the stroke: a two-pass chamfer distance to the nearest empty cell, in cells. */
  const DIAGONAL = Math.SQRT2
  for (let pass = 0; pass < 2; pass++) {
    const step = pass ? -1 : 1
    for (let n = 0, i = pass ? depth.length - 1 : 0; n < depth.length; n++, i += step) {
      if (!depth[i]) continue
      const x = i % width
      const side = x - step >= 0 && x - step < width
      const other = x + step >= 0 && x + step < width
      const row = i - step * width
      depth[i] = Math.min(
        depth[i] as number,
        (side ? (depth[i - step] as number) : 0) + 1,
        (depth[row] ?? 0) + 1,
        (side ? (depth[row - step] ?? 0) : 0) + DIAGONAL,
        (other ? (depth[row + step] ?? 0) : 0) + DIAGONAL,
      )
    }
  }

  /* Candidates: cells at least `inset` deep, and the ridge of any shallower stroke (a cell no shallower
     than both neighbours across some direction). They are tried deepest first, in bands a third of the
     spacing thick and in random order within a band. */
  const insetCells = inset / cell
  const band = CELLS_PER_SPACING / 3
  const order: number[] = []
  const keys = new Float32Array(depth.length)
  for (let i = 0; i < depth.length; i++) {
    const d = depth[i] as number
    if (!d) continue
    const ridge =
      d < insetCells &&
      [1, width, width + 1, width - 1].some(
        (o) => (depth[i - o] ?? 0) <= d && (depth[i + o] ?? 0) <= d,
      )
    if (d < insetCells && !ridge) continue
    keys[i] = -Math.floor(Math.min(d, insetCells + band * 2) / band) + random()
    order.push(i)
  }
  order.sort((a, b) => (keys[a] as number) - (keys[b] as number))

  /* Poisson-disc by dart throwing against a hash grid, in a frame where the long axis is squeezed by
     `stretch`: there the exclusion zone is a circle of radius `spacing`. */
  const [ax, ay] = axis
  const grid = new Map<number, number[]>()
  const dots: number[] = []
  for (const i of order) {
    const x = ((i % width) + left + 0.5) * cell
    const y = (Math.floor(i / width) + bottom + 0.5) * cell
    const u = (x * ax + y * ay) / stretch
    const v = y * ax - x * ay
    const gu = Math.floor(u / spacing)
    const gv = Math.floor(v / spacing)
    let free = true
    for (let a = gu - 1; free && a <= gu + 1; a++)
      for (let b = gv - 1; free && b <= gv + 1; b++) {
        const taken = grid.get(a * 4096 + b)
        if (taken)
          for (let k = 0; k < taken.length; k += 2)
            if (
              ((taken[k] as number) - u) ** 2 + ((taken[k + 1] as number) - v) ** 2 <
              spacing * spacing
            ) {
              free = false
              break
            }
      }
    if (!free) continue
    const key = gu * 4096 + gv
    const bucket = grid.get(key)
    if (bucket) bucket.push(u, v)
    else grid.set(key, [u, v])
    dots.push(x, y)
  }
  return Float32Array.from(dots)
}
