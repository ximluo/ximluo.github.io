import type { ImageMetadata } from "astro"
import type { Line } from "./types"
import biomeInk from "../assets/work/biome-simulator.ink.png"
import biome from "../assets/work/biome-simulator.png"
import petstepsInk from "../assets/work/petsteps.ink.png"
import petsteps from "../assets/work/petsteps.png"
import relightInk from "../assets/work/relight.ink.png"
import rewindInk from "../assets/work/rewind.ink.png"
import rewind from "../assets/work/rewind.jpg"
import splatInk from "../assets/work/gaussian-splat-viewer.ink.png"
import splat from "../assets/work/gaussian-splat-viewer.jpg"
import cudaInk from "../assets/work/cuda-path-tracer.ink.png"
import cuda from "../assets/work/cuda-path-tracer.jpg"
import neuroscentInk from "../assets/work/neuroscent.ink.png"
import neuroscent from "../assets/work/neuroscent.jpg"
import pennMobileInk from "../assets/work/penn-mobile.ink.png"
import pennMobile from "../assets/work/penn-mobile.jpg"
import paperworldInk from "../assets/work/paperworld.ink.png"
import paperworld from "../assets/work/paperworld.jpg"
import explorationsInk from "../assets/work/explorations.ink.png"
import explorations from "../assets/work/explorations.jpg"

/** A project on the Work page: its engraving at rest, its colour picture on hover or focus. */
export interface WorkItem {
  /** The page it opens, at /<id>. */
  id: string
  title: string
  line: Line
  ink: ImageMetadata
  /** Without one, the print stays an engraving on hover and focus, and no colour picture is sent. */
  color?: ImageMetadata
  /** Describes the colour picture; the engraving shows the same scene, or a detail of it. */
  alt: string
}

/** An index line always has its colour picture: the desktop slot and the phone list show it. */
export type IndexItem = WorkItem & { color: ImageMetadata }

/* Work shows the prints, then the index lines; the Next link at the foot of each page follows this
   order. */
export const prints: readonly WorkItem[] = [
  {
    id: "biome-simulator",
    title: "WebGPU Biome Simulator",
    line: {
      text: "A flower ecosystem simulated live on the GPU.",
      link: {
        label: "Live demo",
        href: "https://webgpu-eco.github.io/webgpu-biome-sim/",
        accent: true,
      },
    },
    ink: biomeInk,
    color: biome,
    alt: "Rocky peaks above a lake and meadows of yellow, pink and purple flowers.",
  },
  {
    id: "petsteps",
    title: "Adobe Digital Edge Awards",
    line: { text: "Standout Prize for PetSteps, shown at Adobe MAX." },
    ink: petstepsInk,
    color: petsteps,
    alt: "PetSteps on the Digital Edge Awards screen at Adobe MAX.",
  },
  {
    id: "relight",
    title: "Relight",
    line: { text: "Relights one photo live with machine learning." },
    ink: relightInk,
    alt: "A koala on a branch, half in daylight and half relit against a dark night.",
  },
]

export const index: readonly IndexItem[] = [
  {
    id: "rewind",
    title: "Rewind",
    line: { text: "Walkable Gaussian splat memories, HackMIT winner" },
    ink: rewindInk,
    color: rewind,
    alt: "A memory gallery floating in a living room in mixed reality.",
  },
  {
    id: "gaussian-splat-viewer",
    title: "Gaussian Splat Viewer",
    line: { text: "A million splats in real time, in the browser" },
    ink: splatInk,
    color: splat,
    alt: "A flowering plant on a draped table, rendered from Gaussian splats.",
  },
  {
    id: "cuda-path-tracer",
    title: "CUDA Path Tracer",
    line: { text: "Path-traced glass and subsurface light on the GPU" },
    ink: cudaInk,
    color: cuda,
    alt: "A rainy street at night lit by lanterns and warm windows.",
  },
  {
    id: "neuroscent",
    title: "NeuroScent",
    line: { text: "Brain-driven scent in XR, MIT Reality Hack winner" },
    ink: neuroscentInk,
    color: neuroscent,
    alt: "A headset wearer with a scent device in front of a virtual orchard.",
  },
  {
    id: "penn-mobile",
    title: "Penn Mobile",
    line: { text: "The official student app, 20,000+ users" },
    ink: pennMobileInk,
    color: pennMobile,
    alt: "Two phones showing the Penn Mobile icon and its home screen.",
  },
  {
    id: "paperworld",
    title: "Paperworld",
    line: {
      text: "Origami that folds itself from crease patterns,",
      link: { label: "live demo", href: "https://ximingluo.com/final-project/", accent: true },
    },
    ink: paperworldInk,
    color: paperworld,
    alt: "A paper flower floating on a blue origami pond.",
  },
  {
    id: "explorations",
    title: "Explorations",
    line: { text: "Cherry tree, Mini Minecraft, Portals, Painterly, Undertone" },
    ink: explorationsInk,
    color: explorations,
    alt: "A watercolor cherry tree beside a shrine gate and a stone lantern.",
  },
]
