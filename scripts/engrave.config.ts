// One entry per engraving: the bands behind the Home rows, engraved at band shape for each layout.
import type { EngraveConfig, EngraveJob, Lift, Tone } from "./engrave.ts"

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
