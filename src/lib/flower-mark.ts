/* The site's mark: one of the garden's flowers, drawn by hand on a grid of eleven by eleven pixels. It is
   the small flower beside the name (components/Mark.astro) and the ones a click grows (scripts/sprout.ts).
   Letters are paints: a, b and c the petals from light to shade, d the seam round the eye, e and h the eye
   and its heart. */

export const GRID = 11

const DAISY = `
....aaa....
.aa.aab.bb.
.aaaaabbbb.
..aaabbbb..
aaaaeeebbbb
aaabehebbbc
aabbeeebbcc
..bbbbbbc..
.bbbbbbccc.
.bb.bbc.cc.
....bcc....`

const POPPY = `
..aaa.aab..
.aaaaaaabb.
aaaaaaabbbb
aaaadddbbbb
aaadeeedbbb
.bbdehedbb.
bbbdeeedccc
bbbbdddcccc
bbbbbbccccc
.bbbbccccc.
..bbb.ccc..`

const SPECIES: readonly { shape: string; paints: Record<string, string> }[] = [
  {
    shape: DAISY,
    paints: { a: "#7fb2d6", b: "#3f83bb", c: "#235c93", e: "#eef6fa", h: "#235c93" },
  },
  {
    shape: POPPY,
    paints: { a: "#4f94c8", b: "#246aa6", c: "#154a7e", d: "#0d3460", e: "#f2f8fb", h: "#7fb2d6" },
  },
  {
    shape: DAISY,
    paints: { a: "#ffffff", b: "#dcebf4", c: "#a9cbe0", e: "#246aa6", h: "#0d3460" },
  },
  {
    shape: DAISY,
    paints: { a: "#cfe3ef", b: "#94bfda", c: "#5f97c0", e: "#0f3f72", h: "#cfe3ef" },
  },
]
export const KINDS = SPECIES.length

export interface Pixel {
  x: number
  y: number
  colour: string
}

export function flowerPixels(kind: number): Pixel[] {
  const { shape, paints } = SPECIES[kind % KINDS] as (typeof SPECIES)[number]
  return shape
    .trim()
    .split("\n")
    .flatMap((row, y) =>
      [...row].flatMap((paint, x) => {
        const colour = paints[paint]
        return colour ? [{ x, y, colour }] : []
      }),
    )
}
