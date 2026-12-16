// One entry per engraving. Print sizes and tone values are the ones the Figma mockup used for each
// picture; the Home bands are engraved at band shape for each layout.
import type { Crop, EngraveConfig, EngraveJob, Lift, Tone } from "./engrave.ts"

const print = (id: string, source: string, tone: Tone, crop?: Crop): EngraveJob => ({
  id,
  source: `work/${source}`,
  out: `work/${id}.ink.png`,
  width: 1200,
  height: 800,
  tone,
  ...(crop ? { crop } : {}),
})

// Work band: the biome meadow, no lift. About and Art: lifted first so the dark stage and charcoal read.
// Each band is twice the size of its slot in that layout's Home row (src/components/HomeRow.astro):
// the lines are engraved a fixed number of pixels apart, so a band at any other scale would show them
// closer together or further apart.
const BANDS = { desktop: [1658, 112], tablet: [966, 104], phone: [420, 88] } as const
const BAND_TONE: Tone = { local: 1.2, global: 0.9 }

const band = (
  name: string,
  source: string,
  layout: keyof typeof BANDS,
  tone: Tone,
  lift?: Lift,
): EngraveJob => {
  const [width, height] = BANDS[layout]
  const suffix = layout === "desktop" ? "" : `.${layout}`
  return {
    id: `band-${name}${suffix}`,
    source,
    out: `home/band-${name}${suffix}.png`,
    width,
    height,
    tone,
    ...(lift ? { lift } : {}),
  }
}

const layouts = ["desktop", "tablet", "phone"] as const

const config: EngraveConfig = {
  sourceDir: "src/assets",
  outDir: "src/assets",
  palette: { ink: [21, 21, 26], paper: [242, 239, 234] },
  jobs: [
    print("biome-simulator", "biome-simulator.png", { local: 1.8, global: 1.1 }),
    print("petsteps", "petsteps.png", { local: 1.4, global: 1.2 }),
    // A detail rather than the koala, so the print reads as light falling across fur: daylight, the
    // seam between the two lights, then night.
    print(
      "relight",
      "relight.png",
      { local: 1.4, global: 1.3 },
      { left: 620, top: 400, width: 330, height: 220 },
    ),
    print("rewind", "rewind.jpg", { local: 1.6, global: 1.1 }),
    print("gaussian-splat-viewer", "gaussian-splat-viewer.jpg", { local: 1.4, global: 1.4 }),
    print("cuda-path-tracer", "cuda-path-tracer.jpg", { local: 1.3, global: 1.6 }),
    print("neuroscent", "neuroscent.jpg", { local: 1.4, global: 1.3 }),
    print("penn-mobile", "penn-mobile.jpg", { local: 1.4, global: 1.3 }),
    print("paperworld", "paperworld.jpg", { local: 1.6, global: 1.1 }),
    print("explorations", "explorations.jpg", { local: 1.6, global: 1.1 }),
    ...layouts.map((l) =>
      band("work", "work/biome-simulator.png", l, { local: 1.5, global: 1.25 }),
    ),
    ...layouts.map((l) =>
      band("about", "home/adobe-max-2024.webp", l, BAND_TONE, { gamma: 0.3, blur: 1.5 }),
    ),
    ...layouts.map((l) => band("art", "art/alive.jpg", l, BAND_TONE, { gamma: 0.6, blur: 1 })),
  ],
}

export default config
