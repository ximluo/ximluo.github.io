import type { Fact, Figure, Link } from "./types"
import { explorations } from "./explorations"
import { more, selected } from "./work"
import biomeHero from "../assets/projects/biome-simulator/hero.png"
import biomeHeroMotion from "../assets/projects/biome-simulator/hero.avif"
import biomeRain from "../assets/projects/biome-simulator/rain.png"
import biomeRainMotion from "../assets/projects/biome-simulator/rain.avif"
import biomeSnowmelt from "../assets/projects/biome-simulator/snowmelt.png"
import biomeSnowmeltMotion from "../assets/projects/biome-simulator/snowmelt.avif"
import biomeDrought from "../assets/projects/biome-simulator/drought.png"
import biomeDroughtMotion from "../assets/projects/biome-simulator/drought.avif"
import biomeMeadow from "../assets/projects/biome-simulator/meadow.png"
import biomeMeadowMotion from "../assets/projects/biome-simulator/meadow.avif"
import adobeMax from "../assets/projects/petsteps/adobe-max.png"
import eirenePhoto from "../assets/projects/relight/eirene-photo.png"
import eireneRelit from "../assets/projects/relight/eirene-relit.png"
import eireneRelitMotion from "../assets/projects/relight/eirene-relit.avif"
import drapery from "../assets/projects/relight/drapery.png"
import draperyMotion from "../assets/projects/relight/drapery.avif"
import rewind from "../assets/work/rewind.jpg"
import bicycle from "../assets/projects/gaussian-splat-viewer/bicycle.jpg"
import cuda from "../assets/work/cuda-path-tracer.jpg"
import cudaDragon from "../assets/work/cuda-dragon.jpg"
import samples16 from "../assets/projects/cuda-path-tracer/samples-16.jpg"
import denoised from "../assets/projects/cuda-path-tracer/denoised.jpg"
import neuroscent from "../assets/work/neuroscent.jpg"
import pennMobile from "../assets/work/penn-mobile.jpg"
import paperworld from "../assets/work/paperworld.jpg"
import folds from "../assets/projects/paperworld/folds.jpg"
import solver from "../assets/projects/paperworld/solver.png"
import solverMotion from "../assets/projects/paperworld/solver.avif"
import day from "../assets/projects/paperworld/day.jpg"

export interface Project {
  /** Also the page's address: /<id>. */
  id: string
  title: string
  award?: string
  lead: string
  stack: readonly string[]
  links: readonly Link[]
  hero: Figure
  /** Term and sentence rows under a small label such as "How it works". */
  rows?: { label: string; facts: readonly Fact[] }
  figures: readonly Figure[]
  references: readonly string[]
  credits?: string
  /** A YouTube video, which the hero picture is the poster of and opens. */
  video?: string
}

const codeOnGitHub = (href: string): Link => ({ label: "Code on GitHub", href })

/** The project pages. The Next links follow the Work page's order (work.ts), not the order here. */
const main: readonly Project[] = [
  {
    id: "biome-simulator",
    title: "WebGPU Biome Simulator",
    lead: "A terrain that erodes under rain and snowmelt while four flower species compete for it through a full year of seasons. Everything is simulated and drawn on the GPU in a browser tab, with no 3D assets.",
    stack: ["WebGPU", "TypeScript", "WGSL"],
    links: [
      { label: "Live demo", href: "https://webgpu-eco.github.io/webgpu-biome-sim/" },
      codeOnGitHub("https://github.com/webgpu-eco/webgpu-biome-sim"),
    ],
    hero: {
      pictures: [
        {
          image: biomeHero,
          motion: biomeHeroMotion,
          alt: "Snowy low-poly mountains around a lake, simulated through the seasons.",
        },
      ],
    },
    rows: {
      label: "How it works",
      facts: [
        {
          term: "Erosion",
          text: "Hydraulic erosion on a virtual pipe water grid, plus thermal erosion. Rain and meltwater carve the valleys and write height and moisture maps for the rest of the scene.",
        },
        {
          term: "Seasons and snow",
          text: "A season clock sets each cell’s temperature from its altitude and the sun on its slope. Freezing cells hold the rain as snow and release it when they melt.",
        },
        {
          term: "Ecosystem",
          text: "Every cell of a 512 or 1024 square grid picks and ages its plant from height, slope, moisture and temperature. Seeding is a gather, so no two threads ever write the same cell.",
        },
        {
          term: "Flowers",
          text: "Each flower is built in the vertex shader from its species parameters, drawn at two detail levels with GPU driven indirect draws, and shaded with X-Toon.",
        },
      ],
    },
    figures: [
      {
        pictures: [
          {
            image: biomeRain,
            motion: biomeRainMotion,
            alt: "Green terrain seen from above as rain cuts channels into it.",
          },
          {
            image: biomeSnowmelt,
            motion: biomeSnowmeltMotion,
            alt: "Snow on the peaks melting into lakes as spring comes.",
          },
        ],
        caption: "Rain carving the valleys. Snow melting into spring.",
      },
      {
        pictures: [
          {
            image: biomeDrought,
            motion: biomeDroughtMotion,
            alt: "Pink and yellow flowers by a lake, thinning and returning through a drought.",
          },
          {
            image: biomeMeadow,
            motion: biomeMeadowMotion,
            alt: "A low walk through tall yellow flowers in a meadow.",
          },
        ],
        caption: "Flowers through a drought. A walk through the meadow.",
      },
    ],
    references: [
      "Mei et al., Fast Hydraulic Erosion Simulation and Visualization on GPU, 2007",
      "Jakó and Tóth, Fast Hydraulic and Thermal Erosion on the GPU, 2011",
      "Cordonnier et al., Authoring Landscapes by Combining Ecosystem and Terrain Erosion Simulation, ACM TOG 2017",
      "Cordonnier et al., Interactive Generation of Time-evolving, Snow-Covered Landscapes with Avalanches, CGF 2018",
      "Barla et al., X-Toon: An Extended Toon Shader, 2006",
      "Kuth et al., Real-Time GPU Tree Generation, 2025",
    ],
    credits: "With Anna Dai and Lilian Xiao.",
  },
  {
    id: "petsteps",
    title: "PetSteps",
    award: "Standout Prize, Adobe Digital Edge Awards",
    lead: "An iOS app that turns your daily steps into caring for a virtual pet. You walk, your pet eats, levels up and gets new outfits. It won the Standout Prize out of 2,400+ entries and was shown on stage at Adobe MAX.",
    stack: ["Swift", "SwiftUI", "SwiftData", "HealthKit", "Apple Foundation Models"],
    links: [],
    hero: {
      pictures: [
        {
          image: adobeMax,
          alt: "PetSteps on the Digital Edge Awards screens on stage at Adobe MAX.",
        },
      ],
      caption: "On stage at Adobe MAX.",
    },
    rows: {
      label: "How it works",
      facts: [
        {
          term: "Steps",
          text: "HealthKit step counts drive the pet’s food, level and outfits through the day.",
        },
        {
          term: "Art",
          text: "The pet, the icons and the outfits are illustrated by hand, then turned into the app’s assets.",
        },
        {
          term: "On device",
          text: "A later revamp adds Apple Foundation Models running on the phone.",
        },
      ],
    },
    figures: [],
    references: [],
  },
  {
    id: "relight",
    title: "Relight",
    lead: "A local web app that turns one photo into a relightable art reference. You drag lights around the subject in real time, and a diffusion pass makes the result photoreal.",
    stack: ["Python", "PyTorch", "TypeScript", "WebGL"],
    links: [],
    hero: {
      pictures: [
        {
          image: eirenePhoto,
          alt: "A headless marble statue in heavy drapery, photographed against a grey backdrop.",
        },
        {
          image: eireneRelit,
          motion: eireneRelitMotion,
          alt: "The same statue as one hard light travels around it.",
        },
      ],
    },
    rows: {
      label: "How it works",
      facts: [
        {
          term: "Read the photo",
          text: "BiRefNet cuts out the subject, Depth Anything V2 estimates depth, DSINE estimates normals, and an intrinsic decomposition splits albedo from shading.",
        },
        {
          term: "Light it live",
          text: "One WebGL fragment shader relights at 60 fps with up to four lights, HDRI ambient and a posterized value study mode.",
        },
        {
          term: "Make it real",
          text: "IC-Light relights from the cutout. It starts from the exact preview and is biased toward the key light, so the light lands where it was placed.",
        },
      ],
    },
    figures: [
      {
        pictures: [
          {
            image: drapery,
            motion: draperyMotion,
            alt: "The statue’s drapery as one light travels around it.",
          },
        ],
      },
    ],
    references: [
      "Zheng et al., Bilateral Reference for High-Resolution Dichotomous Image Segmentation (BiRefNet), 2024",
      "Yang et al., Depth Anything V2, 2024",
      "Bae and Davison, Rethinking Inductive Biases for Surface Normal Estimation (DSINE), 2024",
      "Zhang, Rao and Agrawala, Scaling In-the-Wild Training for Diffusion-based Illumination Harmonization and Editing (IC-Light), 2025",
    ],
  },
  {
    id: "rewind",
    title: "Rewind",
    award: "InterSystems Challenge winner, HackMIT",
    lead: "An AR memory recall app for the Apple Vision Pro. Video clips become Gaussian splat scenes you can walk through, and you find a moment by asking for it in plain language.",
    stack: ["WebXR", "Three.js", "LangChain", "IRIS Vector Search"],
    links: [],
    hero: {
      pictures: [
        {
          image: rewind,
          alt: "A gallery of saved memories floating in a living room in mixed reality.",
        },
      ],
    },
    rows: {
      label: "How it works",
      facts: [
        {
          term: "Scenes",
          text: "A Python pipeline turns clips into splat scenes, rendered in real time with Three.js and WebXR.",
        },
        {
          term: "Search",
          text: "Notes and metadata are embedded with LangChain and indexed in InterSystems IRIS Vector Search. A question retrieves the closest memories and the app jumps to that moment.",
        },
        {
          term: "Backend",
          text: "A Flask API stores memory metadata and coordinates the scene jobs.",
        },
      ],
    },
    figures: [],
    references: [
      "Kerbl et al., 3D Gaussian Splatting for Real-Time Radiance Field Rendering, 2023",
      "Lewis et al., Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks, 2020",
    ],
  },
  {
    id: "gaussian-splat-viewer",
    title: "Gaussian Splat Viewer",
    lead: "Real-time rendering of 3D Gaussian splat scenes in WebGPU. About a million splats are projected, sorted and blended on the GPU every frame.",
    stack: ["WebGPU", "WGSL"],
    links: [codeOnGitHub("https://github.com/ximluo/Project5-WebGPU-Gaussian-Splat-Viewer")],
    hero: {
      pictures: [
        {
          image: bicycle,
          alt: "A bicycle on a patch of grass, rendered from Gaussian splats against black.",
        },
      ],
    },
    rows: {
      label: "How it works",
      facts: [
        {
          term: "Project",
          text: "One compute thread per Gaussian projects its 3D covariance to a 2D conic and culls what is off screen.",
        },
        {
          term: "Sort",
          text: "A GPU radix sort orders the visible splats far to near, and the visible count goes straight into an indirect draw, so the CPU never touches it.",
        },
        {
          term: "Blend",
          text: "One instanced quad per splat evaluates the Gaussian and blends back to front. A tile based compute compositor and a half precision path are also built in.",
        },
      ],
    },
    figures: [],
    references: [
      "Kerbl et al., 3D Gaussian Splatting for Real-Time Radiance Field Rendering, 2023",
    ],
  },
  {
    id: "cuda-path-tracer",
    title: "CUDA Path Tracer",
    lead: "A path tracer that runs entirely on the GPU. Each iteration shoots one path per pixel and bounces every path through the scene in parallel.",
    stack: ["CUDA", "C++", "Thrust", "Open Image Denoise"],
    links: [codeOnGitHub("https://github.com/ximluo/Project3-CUDA-Path-Tracer")],
    hero: {
      pictures: [
        {
          image: cuda,
          alt: "A path-traced street at night in the rain, lit by lanterns and warm windows.",
        },
      ],
    },
    rows: {
      label: "How it works",
      facts: [
        {
          term: "Wavefront",
          text: "One kernel handles one bounce for every live path, and stream compaction drops finished paths so later bounces only launch live ones.",
        },
        {
          term: "Materials",
          text: "Glass with Snell’s law and Schlick’s Fresnel, subsurface scattering, textures and procedural shapes.",
        },
        { term: "Geometry", text: "glTF meshes on a BVH." },
        {
          term: "Speed",
          text: "Russian roulette from the fourth bounce is 10% faster in the open scene and 23% in the closed one, and Open Image Denoise cleans up 16 sample renders.",
        },
      ],
    },
    figures: [
      {
        pictures: [
          { image: cudaDragon, alt: "A glass dragon on a checkered cloth over a wooden floor." },
        ],
      },
      {
        pictures: [
          { image: samples16, alt: "A Cornell box with a mirror sphere, noisy after 16 samples." },
          { image: denoised, alt: "The same render after denoising, smooth and clean." },
        ],
        caption: "16 samples, then denoised.",
      },
    ],
    references: [
      "Pharr, Jakob and Humphreys, Physically Based Rendering",
      "Schlick, An Inexpensive BRDF Model for Physically-based Rendering, 1994",
    ],
  },
  {
    id: "neuroscent",
    title: "NeuroScent",
    award: "Best Hardware Hack and Best Use of OpenBCI, MIT Reality Hack",
    lead: "An XR biofeedback system that reads brain activity, muscle tension and heart rate, and responds with scent and light to guide you toward calm or focus.",
    stack: ["Unity", "C#", "Arduino", "Fusion 360"],
    links: [],
    hero: {
      pictures: [
        {
          image: neuroscent,
          alt: "A headset wearer with the scent device in front of a virtual orchard.",
        },
      ],
    },
    rows: {
      label: "How it works",
      facts: [
        {
          term: "Sensing",
          text: "OpenBCI Galea streams EEG, PPG and EMG into Unity over USB serial.",
        },
        {
          term: "Scent",
          text: "Ultrasonic atomizers taken from consumer diffusers, switched by relays on an ESP32 inside an airflow chamber designed in Fusion 360.",
        },
        {
          term: "Light",
          text: "Shader Graph and particle effects in the Varjo headset follow the same thresholds as the scent.",
        },
      ],
    },
    figures: [],
    references: [
      "Nebula: An Affordable Open-Source and Autonomous Olfactory Display for VR Headsets, VRST 2022",
    ],
  },
  {
    id: "penn-mobile",
    title: "Penn Mobile",
    lead: "The University of Pennsylvania’s official student life app, developed by Penn Labs and used by 20,000+ people.",
    stack: ["Swift", "SwiftUI"],
    links: [{ label: "Penn Labs", href: "https://pennlabs.org/products/penn-mobile/" }],
    hero: {
      pictures: [
        { image: pennMobile, alt: "Two phones showing the Penn Mobile icon and its home screen." },
      ],
    },
    rows: {
      label: "What it does",
      facts: [
        {
          term: "Study rooms",
          text: "Reserve group study rooms across campus, with a notification before each reservation.",
        },
        { term: "Dining", text: "Dining hall menus and hours." },
        { term: "Laundry", text: "Live machine availability and daily activity graphs." },
      ],
    },
    figures: [],
    references: [],
  },
  {
    id: "paperworld",
    title: "Paperworld",
    lead: "An origami solver, and the pond it folds. Each flower starts as a flat crease pattern, and a bar and hinge solver finds how the sheet folds up from it.",
    stack: ["Three.js", "GLSL"],
    links: [
      { label: "Live demo", href: "https://ximingluo.com/final-project/" },
      codeOnGitHub("https://github.com/ximluo/final-project"),
    ],
    hero: {
      pictures: [
        {
          image: paperworld,
          alt: "An origami flower floating on a blue paper pond under paper clouds.",
        },
      ],
    },
    rows: {
      label: "How it works",
      facts: [
        {
          term: "Solver",
          text: "Every edge of the crease pattern is a stiff bar and every fold a hinge with a target angle. The solver raises the angles in 24 steps and lets the sheet settle at each one, and the saved poses play back as one fold.",
        },
        {
          term: "Flowers",
          text: "The patterns are Yoshimura blooms, with the number of petals and rings as parameters. They unfold as the camera comes close.",
        },
        {
          term: "Water",
          text: "Ripples are pleated polygon rings with one side per petal, and the koi leave the same rings behind them.",
        },
        {
          term: "Sky",
          text: "A pleated sun and a ridged crescent moon cross the sky on their own, and the flowers close at night.",
        },
        {
          term: "Paper",
          text: "Faces let light through from behind, so petals glow against the sun, with grain, dark fold lines and light cut edges.",
        },
      ],
    },
    figures: [
      {
        pictures: [
          {
            image: solver,
            motion: solverMotion,
            alt: "The solver folding a crease pattern, mountain folds in orange and valley folds in blue.",
          },
        ],
        caption: "The solver at work: mountain folds in orange, valley folds in blue.",
      },
      {
        pictures: [
          { image: folds, alt: "Three paper flowers on the pond: flat, half folded and closed." },
        ],
        caption: "Flat, half folded, closed.",
      },
      {
        pictures: [{ image: day, alt: "The pond in five lights, from dawn to night." }],
        caption: "Dawn to night.",
      },
    ],
    references: [
      "Wang, Lang and Howell, Bloom Patterns, 2025",
      "Ghassaei, Demaine and Gershenfeld, Fast, Interactive Origami Simulation using GPU Computation, 2018",
      "Tachi, Freeform Variations of Origami, 2010",
    ],
  },
]

export interface PageRef {
  href: string
  title: string
}

/** Every project with a page. */
export const projects: readonly Project[] = [...main, ...explorations]

const titles = new Map(projects.map(({ id, title }) => [id, title] as const))

/** Every page Work links to, in the order Work shows them; the foot of each one links to the next. */
const sequence: readonly PageRef[] = [...selected, ...more].map(({ id }) => {
  const title = titles.get(id)
  if (!title) throw new Error(`Work links to /${id}, which has no page`)
  return { href: `/${id}`, title }
})

/** The page after `href`, or undefined for the last one, which links back to Work instead. */
export function nextAfter(href: string): PageRef | undefined {
  const index = sequence.findIndex((page) => page.href === href)
  return index === -1 ? undefined : sequence[index + 1]
}
