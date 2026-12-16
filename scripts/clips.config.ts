// One entry per moving Work picture. Each source is a recording of the project itself, kept outside the
// repository in CLIP_SOURCES (by default the reference folder in Downloads), where a NOTES.txt beside each
// file says where it came from. Prints are shown up to 832 px wide on 2x screens; index thumbnails at
// 192 x 128.
import os from "node:os"
import path from "node:path"
import type { ClipConfig } from "./clips.ts"

const config: ClipConfig = {
  sourceDir:
    process.env["CLIP_SOURCES"] ??
    path.join(os.homedir(), "Downloads/portfolio-site-reference/assets-build/sources/motion"),
  outDir: "src/assets/clips",
  fps: 20,
  jobs: [
    // The year of seasons from the mockup's hover, twice as fast: six seconds, back to the meadow. At the
    // recording's own 720 px.
    {
      id: "biome-simulator",
      source: "biome-simulator/seasons-720x406.gif",
      size: [720, 406],
      speed: 2,
      loop: "seamless",
    },
    // Each of the three lights travels once around its statue, slowed from four seconds to six.
    {
      id: "relight",
      source: "relight/triptych-sweep.mp4",
      size: [832, 554],
      speed: 2 / 3,
      fps: 16,
      loop: "seamless",
    },
    // The flower folds a little closed and open again, captured from the live demo.
    {
      id: "paperworld",
      source: "paperworld/paperworld-fold-loop.mp4",
      size: [192, 128],
      loop: "seamless",
      firstFrame: true,
    },
    // The first three seconds of the orbit around the cherry tree, and back.
    {
      id: "explorations",
      source: "explorations/tree-turnaround.webp",
      size: [192, 128],
      length: 3,
      // The recording's frames are 80 and 90 ms apart.
      fps: 12,
      loop: "pingpong",
      firstFrame: true,
    },
  ],
}

export default config
