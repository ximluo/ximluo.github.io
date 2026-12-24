// Moving pictures for Work: short silent loops cut from the projects' own recordings, which play over
// their stills (src/scripts/work.ts). Each clip is encoded at the largest size its picture is shown at,
// so it is as sharp as the still and no heavier than it needs to be.
//
//   npm run clips              render every clip in scripts/clips.config.ts
//   npm run clips -- paper     render only the clips whose id contains "paper"
//
// Needs ffmpeg and ffprobe (on the PATH, or FFMPEG and FFPROBE). The sources stay outside the repository
// (CLIP_SOURCES, see clips.config.ts); the outputs are committed, so the site build needs neither. For each
// clip it writes, to src/assets/clips/:
//
//   <id>.av1.mp4   AV1, for browsers that decode it
//   <id>.h264.mp4  H.264, for the rest
//   <id>.json      size, length and codecs
//   <id>.jpg       the first frame at the source's resolution, when it is the Work still

import { spawn } from "node:child_process"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import sharp from "sharp"
import type { ClipData } from "../src/lib/clip-data.ts"

/** How the last frame leads back to the first. */
export type Loop =
  /** The source already returns to its first frame. */
  | "seamless"
  /** Forwards, then backwards: for a camera move that has no way back. */
  | "pingpong"

export interface ClipJob {
  /** The Work item's id. */
  readonly id: string
  /** Source recording, relative to the config's sourceDir: a video, GIF or animated WebP. */
  readonly source: string
  /** Width and height in pixels: the most the picture is shown at, and no more than the source has. The
      source covers this shape and is centred, as its still is in the page. */
  readonly size: readonly [number, number]
  /** How much of the source the clip takes, in seconds, from its start. */
  readonly length?: number
  /** 2 plays the source twice as fast. */
  readonly speed?: number
  /** Frames per second, when the source's own rate does not divide the config's. */
  readonly fps?: number
  /** AV1 quality, when the shared setting is heavier than the clip needs; higher is smaller. */
  readonly crf?: number
  readonly loop: Loop
  /** Writes the first frame, to be the Work still, when the Work picture is not a frame of this
      recording. */
  readonly firstFrame?: boolean
}

export interface ClipConfig {
  readonly sourceDir: string
  /** Relative to the project root. */
  readonly outDir: string
  readonly fps: number
  readonly jobs: readonly ClipJob[]
}

// Chosen on the Biome clip, the hardest source (every frame changes, with GIF dithering): the most
// detail that keeps it under 400 KB in both codecs.
const AV1 = ["-c:v", "libsvtav1", "-preset", "4", "-crf", "46"]
const H264 = ["-c:v", "libx264", "-preset", "veryslow", "-crf", "34", "-profile:v", "high"]
// BT.709 colours and matrix with the sRGB transfer of the stills: WebKit shows video tagged with the
// BT.709 transfer about 6 levels brighter than its still.
const COLOUR = "setparams=color_primaries=bt709:color_trc=iec61966-2-1:colorspace=bt709:range=tv"

const FFMPEG = process.env["FFMPEG"] ?? "ffmpeg"
const FFPROBE = process.env["FFPROBE"] ?? "ffprobe"

/** Runs a program, feeding it `input` frames if given, and resolves with its standard output. */
function run(command: string, args: readonly string[], input?: readonly Buffer[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] })
    const out: Buffer[] = []
    const err: Buffer[] = []
    child.stdout.on("data", (chunk: Buffer) => out.push(chunk))
    child.stderr.on("data", (chunk: Buffer) => err.push(chunk))
    child.on("error", (error) =>
      reject(new Error(`${command} could not start (${error.message}); install ffmpeg`)),
    )
    child.on("close", (code) =>
      code === 0
        ? resolve(Buffer.concat(out))
        : reject(new Error(`${command} failed:\n${Buffer.concat(err).toString()}`)),
    )
    for (const frame of input ?? []) child.stdin.write(frame)
    child.stdin.end()
  })
}

async function probe(file: string, entries: string): Promise<Record<string, string>> {
  const out = await run(FFPROBE, [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-show_entries",
    `stream=${entries}`,
    "-of",
    "default=noprint_wrappers=1",
    file,
  ])
  return Object.fromEntries(
    out
      .toString()
      .trim()
      .split("\n")
      .map((line) => line.split("=") as [string, string]),
  )
}

/** The job's frames as packed RGB at the clip's size and frame rate. */
async function decode(job: ClipJob, file: string, fps: number): Promise<Buffer[]> {
  const [width, height] = job.size
  const filters = [
    ...(job.length ? [`trim=duration=${job.length}`] : []),
    `setpts=(PTS-STARTPTS)/${job.speed ?? 1}`,
    `fps=${fps}`,
    `scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos`,
    `crop=${width}:${height}`,
  ]
  const raw = await run(FFMPEG, [
    "-v",
    "error",
    "-i",
    file,
    "-vf",
    filters.join(","),
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgb24",
    "-",
  ])
  const size = width * height * 3
  return Array.from({ length: Math.floor(raw.length / size) }, (_, k) =>
    raw.subarray(k * size, (k + 1) * size),
  )
}

/** The source's first frame at its own resolution, as a JPEG. */
async function firstFrame(file: string, out: string): Promise<void> {
  const { width, height } = await probe(file, "width,height")
  const raw = await run(FFMPEG, [
    "-v",
    "error",
    "-i",
    file,
    "-frames:v",
    "1",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgb24",
    "-",
  ])
  await sharp(raw, { raw: { width: Number(width), height: Number(height), channels: 3 } })
    .jpeg({ quality: 92, chromaSubsampling: "4:4:4" })
    .toFile(out)
}

/** Forwards and back without repeating the two turning frames, so the loop has no pause. */
const pingpong = (frames: readonly Buffer[]): Buffer[] => [
  ...frames,
  ...frames.slice(1, -1).reverse(),
]

async function encode(
  frames: readonly Buffer[],
  codec: readonly string[],
  [width, height]: readonly [number, number],
  fps: number,
  file: string,
) {
  await run(
    FFMPEG,
    [
      "-v",
      "error",
      "-y",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgb24",
      "-s",
      `${width}x${height}`,
      "-r",
      String(fps),
      "-i",
      "-",
      "-vf",
      `scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,${COLOUR}`,
      ...codec,
      // One key frame: the loop always starts at it, and the clip is short.
      "-g",
      String(frames.length),
      "-an",
      "-movflags",
      "+faststart",
      file,
    ],
    frames,
  )
}

/** The codecs parameter of a MIME type for an encoded file, such as av01.0.04M.08 or avc1.640016. */
async function codecString(file: string): Promise<string> {
  const stream = await probe(file, "codec_name,profile,level")
  const level = Number(stream["level"])
  if (stream["codec_name"] === "av1") return `av01.0.${String(level).padStart(2, "0")}M.08`
  return `avc1.6400${level.toString(16).padStart(2, "0")}`
}

async function main(): Promise<void> {
  const scripts = path.dirname(fileURLToPath(import.meta.url))
  const root = path.resolve(scripts, "..")
  const { default: config } = (await import(
    pathToFileURL(path.join(scripts, "clips.config.ts")).href
  )) as { default: ClipConfig }
  const outDir = path.resolve(root, config.outDir)
  await mkdir(outDir, { recursive: true })
  const filter = process.argv[2]
  for (const job of config.jobs.filter((clip) => !filter || clip.id.includes(filter))) {
    const file = path.resolve(config.sourceDir, job.source)
    const out = (suffix: string) => path.join(outDir, `${job.id}${suffix}`)
    const fps = job.fps ?? config.fps
    const decoded = await decode(job, file, fps)
    const frames = job.loop === "pingpong" ? pingpong(decoded) : decoded
    if (job.firstFrame) await firstFrame(file, out(".jpg"))
    const av1 = AV1.map((part, i) => (AV1[i - 1] === "-crf" && job.crf ? String(job.crf) : part))
    await encode(frames, av1, job.size, fps, out(".av1.mp4"))
    await encode(frames, H264, job.size, fps, out(".h264.mp4"))
    const [width, height] = job.size
    const data: ClipData = {
      width,
      height,
      duration: Math.round((frames.length / fps) * 1000) / 1000,
      codecs: {
        av1: await codecString(out(".av1.mp4")),
        h264: await codecString(out(".h264.mp4")),
      },
    }
    await writeFile(out(".json"), JSON.stringify(data, null, 2) + "\n")
    const kb = async (suffix: string) =>
      `${((await readFile(out(suffix))).length / 1024).toFixed(0)} KB`
    console.log(
      `${job.id.padEnd(20)} ${width}x${height}  ${frames.length} frames  ${data.duration} s  AV1 ${await kb(".av1.mp4")}  H.264 ${await kb(".h264.mp4")}`,
    )
  }
}

await main()
