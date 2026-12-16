import type { ClipData } from "./clip-data"

/** A Work picture's clip, made by scripts/clips.ts: its files, AV1 first, then H.264, each with its MIME
    type, as src/scripts/work.ts reads them from the picture's data-clip attribute. */
export type Clip = readonly [readonly [string, string], readonly [string, string]]

const data = import.meta.glob<ClipData>("../assets/clips/*.json", {
  eager: true,
  import: "default",
})
const urls = import.meta.glob<string>("../assets/clips/*.mp4", {
  eager: true,
  query: "?url",
  import: "default",
})

/** The clip rendered for a Work item; the build stops if `npm run clips` has not made it. */
export function clip(id: string): Clip {
  const base = `../assets/clips/${id}`
  const spec = data[`${base}.json`]
  const av1 = urls[`${base}.av1.mp4`]
  const h264 = urls[`${base}.h264.mp4`]
  if (!spec || !av1 || !h264) throw new Error(`No clip for "${id}": run npm run clips -- ${id}`)
  return [
    [av1, `video/mp4; codecs="${spec.codecs.av1}"`],
    [h264, `video/mp4; codecs="${spec.codecs.h264}"`],
  ]
}
