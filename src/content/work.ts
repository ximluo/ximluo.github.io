import type { ImageMetadata } from "astro"
import type { Line } from "./types"
import { clip, type Clip } from "../lib/clips"
import biome from "../assets/work/biome-simulator.png"
import petsteps from "../assets/work/petsteps.png"
import relight from "../assets/work/relight.png"
import rewind from "../assets/work/rewind.jpg"
import splat from "../assets/work/gaussian-splat-viewer.jpg"
import cuda from "../assets/work/cuda-path-tracer.jpg"
import neuroscent from "../assets/work/neuroscent.jpg"
import pennMobile from "../assets/work/penn-mobile.jpg"
import paperworld from "../assets/clips/paperworld.jpg"
import explorations from "../assets/clips/explorations.jpg"

/** A project on the Work page: a picture in colour, which plays its clip when it has one. */
export interface WorkItem {
  /** The page it opens, at /<id>. */
  id: string
  title: string
  line: Line
  image: ImageMetadata
  /** A short loop made by scripts/clips.ts, whose first frame is `image`. */
  clip?: Clip
  /** Frames an index thumbnail whose subject the middle of the picture loses at that size: the point
      kept in view, in percent across and down, and how much closer. Not with a clip, which is cut from
      the middle. */
  thumb?: { x: number; y: number; zoom: number }
  alt: string
}

/* Work shows the prints, then the index lines; the Next link at the foot of each page follows this
   order. */
export const prints: readonly WorkItem[] = [
  {
    id: "biome-simulator",
    title: "WebGPU Biome Simulator",
    line: {
      text: "A flower ecosystem simulated live on the GPU.",
      link: { label: "Live demo", href: "https://webgpu-eco.github.io/webgpu-biome-sim/" },
    },
    image: biome,
    clip: clip("biome-simulator"),
    alt: "Rocky peaks above a lake and meadows of yellow, pink and purple flowers.",
  },
  {
    id: "petsteps",
    title: "Adobe Digital Edge Awards",
    line: { text: "Standout Prize for PetSteps, shown at Adobe MAX." },
    image: petsteps,
    alt: "PetSteps on the Digital Edge Awards screen at Adobe MAX.",
  },
  {
    id: "relight",
    title: "Relight",
    line: { text: "Relights one photo live with machine learning." },
    image: relight,
    clip: clip("relight"),
    alt: "A marble statue in heavy drapery shown three times, each under a different light.",
  },
]

export const index: readonly WorkItem[] = [
  {
    id: "rewind",
    title: "Rewind",
    line: { text: "Walkable Gaussian splat memories, HackMIT winner" },
    image: rewind,
    alt: "A memory gallery floating in a living room in mixed reality.",
  },
  {
    id: "gaussian-splat-viewer",
    title: "Gaussian Splat Viewer",
    line: { text: "A million splats in real time, in the browser" },
    image: splat,
    thumb: { x: 50, y: 35, zoom: 1.5 },
    alt: "A flowering plant on a draped table, rendered from Gaussian splats.",
  },
  {
    id: "cuda-path-tracer",
    title: "CUDA Path Tracer",
    line: { text: "Path-traced glass and subsurface light on the GPU" },
    image: cuda,
    thumb: { x: 70, y: 40, zoom: 1.3 },
    alt: "A rainy street at night lit by lanterns and warm windows.",
  },
  {
    id: "neuroscent",
    title: "NeuroScent",
    line: { text: "Brain-driven scent in XR, MIT Reality Hack hardware winner" },
    image: neuroscent,
    thumb: { x: 0, y: 50, zoom: 1 },
    alt: "A headset wearer with a scent device in front of a virtual orchard.",
  },
  {
    id: "penn-mobile",
    title: "Penn Mobile",
    line: { text: "The official student app, 20,000+ users" },
    image: pennMobile,
    alt: "Two phones showing the Penn Mobile icon and its home screen.",
  },
  {
    id: "paperworld",
    title: "Paperworld",
    line: {
      text: "Origami that folds itself from crease patterns,",
      link: { label: "live demo", href: "https://ximingluo.com/final-project/" },
    },
    image: paperworld,
    clip: clip("paperworld"),
    alt: "A paper flower floating on a blue origami pond.",
  },
  {
    id: "explorations",
    title: "Explorations",
    line: { text: "Cherry tree, Mini Minecraft, Portals, Painterly, Undertone" },
    image: explorations,
    clip: clip("explorations"),
    alt: "A watercolor cherry tree beside a shrine gate and a stone lantern.",
  },
]
