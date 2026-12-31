import { MIST } from "./sky"
import { FORM, type Finish, type Root, type Strokes } from "./strokes"
import { clamp, mix, type Random } from "./random"

/* The plants. Every flower is built in depth first, petal by petal, about a face that may look any way, and
   only then drawn, so no two are the same disc: some look up, some away, some are seen from the side. */

type Vector = readonly [number, number, number]

/** How a plant stands to the paper it is printed on. */
export interface Look {
  /** The tone its white parts reach. */
  light: number
  /** How blurred its edges are: 0 where it touches the paper. */
  soft: number
  /** How far it has sunk into the mist. */
  haze: number
}

/** Where the light comes from: high on the left and a little in front. x runs right, y down, z toward us. */
const LIGHT: Vector = [-0.62, -0.62, 0.48]

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const unit = (v: Vector): Vector => {
  const length = Math.hypot(...v) || 1
  return [v[0] / length, v[1] / length, v[2] / length]
}
const sum = (a: Vector, s: number, b: Vector, t: number): Vector => [
  a[0] * s + b[0] * t,
  a[1] * s + b[1] * t,
  a[2] * s + b[2] * t,
]

export const KINDS = ["cosmos", "poppy", "lace", "spike", "bell", "grass", "fern"] as const
export type Kind = (typeof KINDS)[number]
/** The ones a visitor's seed may grow into. */
export const SOWN: readonly Kind[] = ["cosmos", "poppy", "lace", "spike", "bell"]

export interface Plan {
  kind: Kind
  /** The radius of its head. */
  size: number
  height: number
  look: Look
  /** How far the head leans from over the root, as a share of the height. */
  lean?: number
  /** Leaves on the stem. */
  leaves?: number
}

export function growPlant(
  strokes: Strokes,
  root: Root,
  { kind, size, height, look, lean = 0, leaves = 2 }: Plan,
  random: Random,
): Root {
  strokes.root = root
  const { soft } = look
  const tone = (paper: number) => mix(paper * look.light, MIST, look.haze)
  const put = (
    x: number,
    y: number,
    angle: number,
    length: number,
    width: number,
    from: number,
    to: number,
    finish: Finish = {},
  ) =>
    strokes.add(x, y, angle, length, width, tone(from), {
      tip: tone(to),
      sway: height,
      soft,
      veins: 0.2,
      ...finish,
    })
  const pull = (
    a: Root,
    b: Root,
    width: number,
    from: number,
    to: number,
    finish: Finish = {},
  ): void =>
    put(
      (a.x + b.x) / 2,
      (a.y + b.y) / 2,
      Math.atan2(b.y - a.y, b.x - a.x),
      Math.hypot(b.x - a.x, b.y - a.y),
      width,
      from,
      to,
      finish,
    )

  const top = { x: root.x + lean * height, y: root.y - height }
  const curve = (random() - 0.5) * 0.16 - lean * 0.12
  /** A point of the stem, 0 at the root and 1 at the head, and the way the stem runs there. */
  const along = Math.atan2(top.y - root.y, top.x - root.x)
  const run = Math.hypot(top.x - root.x, top.y - root.y)
  const stem = (t: number): Root & { angle: number } => {
    const s = t * 2 - 1
    const off = curve * run * (1 - s * s)
    return {
      x: mix(root.x, top.x, t) - Math.sin(along) * off,
      y: mix(root.y, top.y, t) + Math.cos(along) * off,
      angle: along + Math.atan(-4 * curve * s),
    }
  }
  const thick = Math.max(
    size * (kind === "lace" || kind === "grass" ? 0.045 : 0.075),
    height * 0.008,
  )
  put(root.x / 2 + top.x / 2, root.y / 2 + top.y / 2, along, run, thick, 0.4, 0.74, {
    form: FORM.stem,
    bend: curve,
  })

  /* Leaves climb the stem on alternate sides, smaller as they go. */
  for (let i = 0; i < leaves; i++) {
    const at = stem(mix(0.12, 0.62, (i + random() * 0.6) / Math.max(leaves, 1)))
    const side = i % 2 ? 1 : -1
    const reach = size * mix(1.7, 0.8, i / Math.max(leaves, 1)) * mix(0.8, 1.2, random())
    const angle = at.angle + side * mix(0.45, 0.85, random())
    if (kind === "cosmos" || kind === "lace") {
      /* Feathered, as thin as thread. */
      const tip = { x: at.x + Math.cos(angle) * reach, y: at.y + Math.sin(angle) * reach }
      pull(at, tip, thick * 0.42, 0.5, 0.62, { form: FORM.stem })
      for (let k = 2; k < 15; k++) {
        const t = k / 15
        const from = { x: mix(at.x, tip.x, t), y: mix(at.y, tip.y, t) }
        const turn = angle + (k % 2 ? 0.7 : -0.7) * mix(1, 0.7, t)
        const length = reach * 0.34 * Math.sin(Math.PI * Math.pow(t, 0.7)) + reach * 0.05
        const end = { x: from.x + Math.cos(turn) * length, y: from.y + Math.sin(turn) * length }
        pull(from, end, thick * 0.3, 0.48, 0.62, { form: FORM.stem })
        const mid = { x: mix(from.x, end.x, 0.5), y: mix(from.y, end.y, 0.5) }
        const fork = turn + (k % 2 ? -0.6 : 0.6)
        pull(
          mid,
          { x: mid.x + Math.cos(fork) * length * 0.4, y: mid.y + Math.sin(fork) * length * 0.4 },
          thick * 0.26,
          0.5,
          0.62,
          { form: FORM.stem },
        )
      }
    } else
      put(
        at.x + Math.cos(angle) * reach * 0.5,
        at.y + Math.sin(angle) * reach * 0.5,
        angle,
        reach,
        reach * mix(0.16, 0.26, random()),
        0.3,
        side < 0 ? 0.62 : 0.44,
        { form: FORM.leaf, bend: side * 0.12, opacity: 0.86, veins: 0.4 },
      )
  }

  /* The way the head faces: mostly up and toward us, never quite the same. */
  const pitch = mix(0.35, 1.25, random())
  const yaw = -Math.PI / 2 + (random() - 0.5) * 2.1
  const face: Vector = [
    Math.sin(pitch) * Math.cos(yaw),
    Math.sin(pitch) * Math.sin(yaw),
    Math.cos(pitch),
  ]
  const right = unit(cross(face, [0.2, 0.1, 1]))
  const down = cross(face, right)

  interface Petal {
    depth: number
    lay: () => void
  }
  const petal = (
    turn: number,
    cup: number,
    from: number,
    to: number,
    width: number,
    base: number,
    white: number,
    finish: Finish = {},
  ): Petal => {
    const out = sum(right, Math.cos(turn), down, Math.sin(turn))
    const way = sum(out, Math.cos(cup), face, Math.sin(cup))
    const side = cross(way, sum(face, Math.cos(cup), out, -Math.sin(cup)))
    const front = sum(face, Math.cos(cup), out, -Math.sin(cup))
    const length = Math.hypot(way[0], way[1]) || 0.001
    /* Its width as we see it: a petal edge on is a sliver, though never thinner than its curl. */
    const across = Math.abs((side[1] * way[0] - side[0] * way[1]) / length)
    const lit = clamp(dot(front[2] < 0 ? sum(front, -1, front, 0) : front, LIGHT) * 0.55 + 0.5)
    const shade = mix(0.58, 1, lit) * (front[2] < 0 ? 0.82 : 1)
    const middle = ((from + to) / 2) * size
    const reach = Math.max((to - from) * size * length, size * 0.16)
    return {
      depth: way[2],
      lay: () =>
        put(
          top.x + way[0] * middle,
          top.y + way[1] * middle,
          Math.atan2(way[1], way[0]),
          reach,
          width * size * Math.max(across, 0.24),
          base * shade,
          white * shade,
          { form: FORM.petal, veins: 0.42, opacity: 0.88, body: 0.22 * (1 - soft), ...finish },
        ),
    }
  }
  /** Lays petals from the farthest to the nearest, and the heart of the flower between them. */
  const assemble = (petals: Petal[], heart: () => void): void => {
    petals.sort((a, b) => a.depth - b.depth)
    const split = petals.findIndex(({ depth }) => depth > 0.45)
    const behind = split < 0 ? petals.length : split
    petals.slice(0, behind).forEach(({ lay }) => lay())
    heart()
    petals.slice(behind).forEach(({ lay }) => lay())
  }
  /** Points scattered over a small dome in the middle of the flower. */
  const dome = (count: number, radius: number, width: number, low: number, high: number) => {
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt((i + 0.5) / count) * radius * size
      const a = i * 2.4
      const at = sum(
        sum(right, Math.cos(a) * r, down, Math.sin(a) * r),
        1,
        face,
        radius * size * 0.35 - r * 0.3,
      )
      put(
        top.x + at[0],
        top.y + at[1],
        a,
        width * size,
        width * size * 0.8,
        mix(low, high, random()),
        high,
        { form: FORM.dab },
      )
    }
  }

  if (kind === "cosmos") {
    const count = random() < 0.4 ? 7 : 8
    const turn = random() * 7
    const cup = mix(-0.1, 0.42, random())
    const petals = Array.from({ length: count }, (_, i) =>
      petal(
        turn + ((i + (random() - 0.5) * 0.34) / count) * Math.PI * 2,
        cup + (random() - 0.5) * 0.3,
        0.08,
        mix(0.84, 1.08, random()),
        mix(0.5, 0.68, random()),
        0.62,
        mix(0.88, 1, random()),
      ),
    )
    assemble(petals, () => {
      put(top.x, top.y, 0, size * 0.42, size * 0.36 * Math.max(face[2], 0.5), 0.3, 0.3, {
        form: FORM.dab,
        soft: Math.max(soft, 0.25),
      })
      dome(17, 0.19, 0.075, 0.5, 1)
    })
  } else if (kind === "poppy") {
    const turn = random() * 7
    const cup = mix(0.2, 0.95, random())
    const petals = Array.from({ length: 6 }, (_, i) =>
      petal(
        turn + (Math.floor(i / 2) / 3 + (i % 2) / 6 + (random() - 0.5) * 0.07) * Math.PI * 2,
        cup + (i % 2) * 0.16,
        0.02,
        mix(0.9, 1.08, random()) * (i % 2 ? 0.94 : 1.04),
        mix(1.05, 1.3, random()),
        0.36,
        mix(0.74, 0.96, random()),
        { opacity: 0.74, veins: 0.6 },
      ),
    )
    assemble(petals, () => {
      const pale = 0.94
      for (let i = 0; i < 20; i++) {
        const a = i * 2.4
        const r = mix(0.2, 0.34, random()) * size
        const at = sum(sum(right, Math.cos(a) * r, down, Math.sin(a) * r), 1, face, size * 0.12)
        const end = { x: top.x + at[0], y: top.y + at[1] }
        pull(top, end, size * 0.014, 0.3, 0.6, { form: FORM.stem })
        put(end.x, end.y, a, size * 0.06, size * 0.042, 0.3, pale, { form: FORM.dab })
      }
      put(top.x, top.y - size * 0.03, 0, size * 0.21, size * 0.18, 0.7, pale, { form: FORM.dab })
    })
  } else if (kind === "lace") {
    /* An umbel: rays from one point, each ending in a small umbel of its own. */
    const count = Math.round(mix(17, 25, random()))
    const rays = Array.from({ length: count }, (_, i) => {
      const spread = Math.sqrt((i + 0.4) / count) * 1.18
      const a = i * 2.4 + random() * 0.5
      const length = mix(0.86, 1.04, random())
      const x = Math.sin(spread) * Math.cos(a)
      return {
        x: top.x + (x * length + lean * 0.3) * size,
        y:
          top.y -
          Math.cos(spread) * length * size * 0.72 -
          Math.sin(spread) * Math.sin(a) * size * 0.16,
        z: Math.sin(spread) * Math.sin(a),
        bow: x * 0.14,
      }
    }).sort((a, b) => a.z - b.z)
    for (const { x, y, z, bow } of rays) {
      const near = mix(0.62, 1, z * 0.5 + 0.5)
      pull(top, { x, y }, size * 0.017, 0.62 * near, 0.72 * near, { form: FORM.stem, bend: -bow })
      const florets = Math.round(mix(8, 13, random()))
      for (let k = 0; k < florets; k++) {
        const a = k * 2.4
        const r = Math.sqrt((k + 0.4) / florets) * size * 0.185
        const at = { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.45 - size * 0.05 }
        if (size > 0.03)
          pull({ x, y }, at, size * 0.008, 0.5 * near, 0.6 * near, { form: FORM.stem })
        const dab = size * mix(0.05, 0.085, random())
        put(at.x, at.y, random() * 3, dab, dab * 0.74, mix(0.72, 0.9, random()) * near, near, {
          form: FORM.dab,
        })
      }
    }
    for (let i = 0; i < 7; i++) {
      const a = mix(0.25, Math.PI - 0.25, i / 6)
      const end = { x: top.x + Math.cos(a) * size * 0.3, y: top.y + Math.sin(a) * size * 0.16 }
      pull(top, end, size * 0.02, 0.5, 0.66, { form: FORM.blade })
    }
  } else if (kind === "spike") {
    /* Small lipped flowers in a spiral up the stem, open at the foot and still in bud at the tip. */
    const count = 26
    const tall = Math.min(size * mix(4.4, 7, random()), height * 0.66)
    const florets = Array.from({ length: count }, (_, i) => {
      const t = i / (count - 1)
      const a = i * 2.4
      return { t, a, z: Math.sin(a), at: stem(1 - (tall * (1 - t)) / run) }
    }).sort((p, q) => p.z - q.z)
    for (const { t, a, z, at } of florets) {
      const out = Math.cos(a)
      const large = size * mix(0.62, 0.12, Math.pow(t, 0.8)) * mix(0.85, 1.1, random())
      const near = mix(0.6, 1, z * 0.5 + 0.5)
      const x = at.x + out * large * 0.62
      const y = at.y + large * 0.1
      const way =
        out > 0 ? 0.5 + (1 - Math.abs(out)) * 1.1 : Math.PI - 0.5 - (1 - Math.abs(out)) * 1.1
      if (t > 0.8) {
        put(x, y, -Math.PI / 2 + out * 0.6, large * 1.5, large, 0.5 * near, 0.8 * near, {
          form: FORM.dab,
        })
        continue
      }
      for (const [turn, length, width] of [
        [-0.95, 0.85, 0.55],
        [0.75, 0.8, 0.5],
        [-0.1, 1.1, 0.72],
      ] as const)
        put(
          x + Math.cos(way + turn) * large * length * 0.4,
          y + Math.sin(way + turn) * large * length * 0.4,
          way + turn,
          large * length,
          large * width,
          0.5 * near,
          mix(0.82, 1, random()) * near,
          { form: FORM.petal, opacity: 0.9, body: 0.2 * (1 - soft), veins: 0.35 },
        )
    }
  } else if (kind === "bell") {
    /* Harebells hang from threads that leave the bent end of the stem. */
    const count = 3 + Math.floor(random() * 3)
    for (let i = 0; i < count; i++) {
      const at = stem(1 - i * 0.12)
      const side = i % 2 ? 1 : -1
      const large = size * mix(1, 0.62, i / count)
      const neck = { x: at.x + side * large * mix(0.7, 1.1, random()), y: at.y - large * 0.12 }
      pull(at, neck, size * 0.03, 0.6, 0.7, { form: FORM.stem, bend: -side * 0.3 })
      const hang = Math.PI / 2 - side * mix(0.05, 0.5, random())
      const deep = large * 0.82
      const mouth = { x: neck.x + Math.cos(hang) * deep, y: neck.y + Math.sin(hang) * deep }
      /* The far lobes of its mouth, the cup, then the near lobes turned out over it. */
      const lobe = (turn: number, reach: number, shade: number) =>
        put(
          mouth.x - Math.sin(hang) * turn * large * 0.42 + Math.cos(hang + turn) * reach * 0.3,
          mouth.y + Math.cos(hang) * turn * large * 0.42 + Math.sin(hang + turn) * reach * 0.3,
          hang + turn * 1.3,
          reach,
          reach * 0.62,
          0.7 * shade,
          shade,
          { form: FORM.leaf, opacity: 0.9, veins: 0.3 },
        )
      lobe(-0.34, large * 0.4, 0.5)
      lobe(0.34, large * 0.4, 0.46)
      put(
        (neck.x + mouth.x) / 2,
        (neck.y + mouth.y) / 2,
        hang,
        deep * 1.16,
        large * 0.72,
        0.42,
        0.86,
        { form: FORM.petal, opacity: 0.88, veins: 0.5, body: 0.15 * (1 - soft) },
      )
      lobe(-0.62, large * 0.46, 0.94)
      lobe(0.62, large * 0.46, 0.72)
      lobe(0, large * 0.42, 1)
      for (let k = -1; k < 2; k++)
        pull(
          neck,
          { x: neck.x + k * large * 0.16, y: neck.y - large * 0.12 + Math.abs(k) * large * 0.16 },
          large * 0.05,
          0.6,
          0.7,
          { form: FORM.blade },
        )
    }
  } else if (kind === "grass") {
    /* An oat: spikelets on short threads, each with a hair at its tip. */
    for (let i = 0; i < 17; i++) {
      const t = i / 16
      const at = stem(mix(0.58, 1, t))
      const side = i % 2 ? 1 : -1
      const angle = at.angle + side * mix(0.62, 0.12, t)
      const large = size * mix(0.62, 0.34, t)
      const from = {
        x: at.x + Math.cos(angle) * large * 0.5,
        y: at.y + Math.sin(angle) * large * 0.5,
      }
      pull(at, from, thick * 0.4, 0.5, 0.6, { form: FORM.stem })
      put(
        from.x + Math.cos(angle) * large * 0.45,
        from.y + Math.sin(angle) * large * 0.45,
        angle,
        large,
        large * 0.24,
        0.62,
        0.88,
        { form: FORM.leaf },
      )
      const end = {
        x: from.x + Math.cos(angle) * large * 2,
        y: from.y + Math.sin(angle) * large * 2,
      }
      pull(from, end, thick * 0.22, 0.6, 0.6, { form: FORM.stem, bend: side * 0.05 })
    }
  } else {
    /* A fern's frond. */
    const pairs = 27
    for (let i = 1; i < pairs; i++) {
      const t = i / pairs
      const at = stem(mix(0.14, 1, t))
      const reach = size * 1.5 * Math.pow(Math.sin(Math.PI * Math.pow(mix(0.12, 1, t), 0.75)), 0.8)
      for (const side of [-1, 1]) {
        const angle = at.angle + side * mix(1.35, 0.75, t)
        put(
          at.x + Math.cos(angle) * reach * 0.5,
          at.y + Math.sin(angle) * reach * 0.5,
          angle,
          reach,
          (height * 0.8) / pairs,
          0.5,
          side < 0 ? 0.72 : 0.54,
          { form: FORM.leaf, bend: side * 0.09, opacity: 0.86, veins: 0.4 },
        )
      }
    }
  }
  return top
}
