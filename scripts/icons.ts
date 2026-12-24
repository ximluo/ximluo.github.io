// Renders the site's icons, an X whose thin arm is the stem of a flower, drawn on a grid of sixteen pixels
// so that it lands exactly on a browser tab:
//
//   npm run icons

import { writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

const SIZE = 16
const SKY = "#0f3f72"
// w is the letter and the flower's eye, p its petals.
const PAINTS: Record<string, string> = { w: "#ffffff", p: "#7fb2d6" }
const MONOGRAM = `
................
.........pp.pp..
........ppppppp.
........ppwwwpp.
.........pwwwp..
.wwww...ppwwwpp.
..www...ppppppp.
...www..wpp.pp..
...wwwwww.......
....wwww........
.....www........
....wwwww.......
...ww.www.......
..ww...www......
.www..wwwww.....
................`

const squares = MONOGRAM.trim()
  .split("\n")
  .flatMap((row, y) =>
    [...row].map((paint, x) =>
      PAINTS[paint] ? `<path fill="${PAINTS[paint]}" d="M${x} ${y}h1v1h-1z"/>` : "",
    ),
  )
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" shape-rendering="crispEdges"><path fill="${SKY}" d="M0 0h${SIZE}v${SIZE}h-${SIZE}z"/>${squares.join("")}</svg>\n`

const out = (name: string) =>
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public", name)

const icon = (size: number): Promise<Buffer> =>
  sharp(Buffer.from(SVG), { density: 72 * 64 })
    .resize(size, size)
    .png()
    .toBuffer()

/** An .ico that holds PNGs, which every browser that asks for one reads. */
function ico(images: readonly { size: number; png: Buffer }[]): Buffer {
  const head = Buffer.alloc(6 + images.length * 16)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(images.length, 4)
  let offset = head.length
  images.forEach(({ size, png }, index) => {
    const at = 6 + index * 16
    head.writeUInt8(size, at)
    head.writeUInt8(size, at + 1)
    head.writeUInt16LE(1, at + 4)
    head.writeUInt16LE(32, at + 6)
    head.writeUInt32LE(png.length, at + 8)
    head.writeUInt32LE(offset, at + 12)
    offset += png.length
  })
  return Buffer.concat([head, ...images.map(({ png }) => png)])
}

await writeFile(out("favicon.svg"), SVG)
await writeFile(out("favicon-32.png"), await icon(32))
await writeFile(
  out("favicon.ico"),
  ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, png: await icon(size) })))),
)
await writeFile(out("apple-touch-icon.png"), await icon(180))
await writeFile(out("logo192.png"), await icon(192))
await writeFile(out("logo512.png"), await icon(512))
