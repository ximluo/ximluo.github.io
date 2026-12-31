import type { ImageMetadata } from "astro"
import type { Line } from "./types"
import { clip, type Clip } from "../lib/clips"
import biome from "../assets/clips/biome-simulator.jpg"
import petsteps from "../assets/work/petsteps.jpg"
import relight from "../assets/work/relight.png"
import rewind from "../assets/work/rewind.jpg"
import splat from "../assets/projects/gaussian-splat-viewer/bicycle.jpg"
import cuda from "../assets/work/cuda-dragon.jpg"
import neuroscent from "../assets/work/neuroscent.jpg"
import paperworld from "../assets/clips/paperworld.jpg"
import cherryTree from "../assets/clips/cherry-tree.jpg"
import portals from "../assets/work/portals.jpg"
import painterly from "../assets/projects/explorations/painterly-painting.png"
import undertone from "../assets/clips/undertone.jpg"
import miniMinecraft from "../assets/projects/explorations/mini-minecraft.png"

/** A project on the Work page: a picture in colour, which plays its clip when it has one. */
export interface WorkItem {
  /** The page it opens, at /<id>. */
  id: string
  title: string
  line: Line
  image: ImageMetadata
  /** A short loop made by scripts/clips.ts, whose first frame is `image`. */
  clip?: Clip
  /** The point kept in view, in percent across, when the picture is cropped narrow. */
  focus?: number
  /** Turns a loud photograph down so it sits with the others. */
  quiet?: boolean
  alt: string
}

/* Work shows the selected four in a row, then the rest as a list; the Next link at the foot of each page
   follows this order. */
export const selected: readonly WorkItem[] = [
  {
    id: "biome-simulator",
    title: "WebGPU Biome Simulator",
    line: {
      text: "A flower ecosystem and eroding terrain, simulated live on the GPU.",
      link: { label: "Live demo", href: "https://webgpu-eco.github.io/webgpu-biome-sim/" },
    },
    image: biome,
    clip: clip("biome-simulator"),
    alt: "A green mountain island covered in yellow, pink and purple flowers.",
  },
  {
    id: "neuroscent",
    title: "NeuroScent",
    line: { text: "Brain-driven scent in XR. MIT Reality Hack hardware winner." },
    image: neuroscent,
    focus: 26,
    alt: "A headset wearer with a scent device in front of a virtual orchard.",
  },
  {
    id: "relight",
    title: "Relight",
    line: {
      text: "Turns photos into live, relightable surfaces with neural nets and WebGL.",
    },
    image: relight,
    clip: clip("relight"),
    alt: "A marble statue in heavy drapery shown three times, each under a different light.",
  },
  {
    id: "petsteps",
    title: "Adobe Digital Edge Awards",
    line: { text: "Standout Prize for PetSteps, shown at Adobe MAX." },
    image: petsteps,
    quiet: true,
    alt: "The Digital Edge Awards on stage at Adobe MAX.",
  },
]

export const more: readonly WorkItem[] = [
  {
    id: "rewind",
    title: "Rewind",
    line: { text: "Walkable 3D memories, HackMIT winner" },
    image: rewind,
    alt: "A memory gallery floating in a living room in mixed reality.",
  },
  {
    id: "paperworld",
    title: "Paperworld",
    line: { text: "An origami solver for paper flowers" },
    image: paperworld,
    clip: clip("paperworld"),
    alt: "A paper flower folding itself on a blue origami pond.",
  },
  {
    id: "cuda-path-tracer",
    title: "CUDA Path Tracer",
    line: { text: "3D scenes, path-traced on the GPU" },
    image: cuda,
    alt: "A glass dragon on a checkered cloth, rendered by the path tracer.",
  },
  {
    id: "cherry-tree",
    title: "Sakuya’s Cherry Tree",
    line: { text: "A watercolor shrine in Unity" },
    image: cherryTree,
    clip: clip("cherry-tree"),
    alt: "A watercolor cherry tree beside a shrine gate and a stone lantern.",
  },
  {
    id: "painterly",
    title: "Painterly",
    line: { text: "A brush-stroke renderer for photos" },
    image: painterly,
    clip: clip("painterly"),
    alt: "A swan spreading its wings on dark water, painted in brush strokes.",
  },
  {
    id: "portals",
    title: "Portals Through the Seasons",
    line: { text: "A VR walk from winter into spring" },
    image: portals,
    alt: "A glowing portal in a snowy forest under the northern lights.",
  },
  {
    id: "gaussian-splat-viewer",
    title: "Gaussian Splat Viewer",
    line: { text: "A million splats, live in the browser" },
    image: splat,
    alt: "A bicycle on a patch of grass, rendered from Gaussian splats.",
  },
  {
    id: "mini-minecraft",
    title: "Mini Minecraft",
    line: { text: "A voxel engine in C++ and OpenGL" },
    image: miniMinecraft,
    alt: "Voxel hills and trees under a red sunset sky.",
  },
  {
    id: "undertone",
    title: "Undertone",
    line: { text: "A Mac wallpaper that moves with the music" },
    image: undertone,
    clip: clip("undertone"),
    alt: "An album cover on a Mac desktop whose wallpaper flows in the cover’s dark blues.",
  },
]
