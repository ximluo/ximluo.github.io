// One entry per moving Work picture. Each source is a recording of the project itself, kept outside the
// repository in CLIP_SOURCES (by default the reference folder in Downloads), where a NOTES.txt beside each
// file says where it came from. Tiles and the
// list's preview are shown up to 636 CSS px wide, so up to 1272 px on 2x screens.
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
    // One simulated year from the live demo, meadow to meadow.
    {
      id: "biome-simulator",
      source: "biome-simulator/year-1440x960.mp4",
      size: [1280, 854],
      fps: 24,
      crf: 55,
      loop: "seamless",
      firstFrame: true,
    },
    // Each of the three lights travels once around its statue, slowed from four seconds to six.
    {
      id: "relight",
      source: "relight/triptych-sweep.mp4",
      size: [1248, 832],
      speed: 2 / 3,
      fps: 16,
      loop: "seamless",
    },
    // The solver's poses: a flower folds shut, opens flat into its crease pattern and folds again.
    {
      id: "paperworld",
      source: "paperworld/poses-1344x896.mp4",
      size: [1200, 800],
      fps: 24,
      loop: "seamless",
      firstFrame: true,
    },
    // A photo becoming a painting.
    {
      id: "painterly",
      source: "explorations/painterly-swan-a.webp",
      size: [720, 480],
      fps: 12,
      loop: "seamless",
    },
    // Undertone moving to a song, from its own recording.
    {
      id: "undertone",
      source: "undertone/birds.mp4",
      size: [1200, 800],
      fps: 20,
      loop: "pingpong",
      firstFrame: true,
    },
    // The same five, repainted frame by frame with the garden's brush (scripts/repaint.ts), for the pictures
    // at rest: as large as their strips stand closed.
    ...(
      [
        ["biome-simulator", [800, 534]],
        ["relight", [800, 534]],
        ["paperworld", [600, 400]],
        ["painterly", [600, 400]],
        ["undertone", [600, 400]],
      ] as const
    ).map(([id, size]) => ({
      id: `painted-${id}`,
      source: `painted/${id}.mp4`,
      size,
      fps: 10,
      crf: 56,
      loop: id === "undertone" ? ("pingpong" as const) : ("seamless" as const),
    })),
  ],
}

export default config
