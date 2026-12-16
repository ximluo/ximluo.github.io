import sitemap from "@astrojs/sitemap"
import { defineConfig, fontProviders } from "astro/config"
import { glsl } from "./scripts/glsl"
import { redirects } from "./src/content/redirects"

export default defineConfig({
  site: "https://ximingluo.com",
  /* One HTML file per page (about.html), so GitHub Pages serves /about without a trailing slash. Each
     page's few kilobytes of CSS go inline, so nothing blocks the first paint. */
  build: { format: "file", inlineStylesheets: "always" },
  trailingSlash: "never",
  redirects,
  integrations: [sitemap()],
  /* The live hero's shaders are imported as strings, minus their comments. */
  vite: { plugins: [glsl()] },
  /* Imbue Light and Piazzolla Regular, cut from the variable fonts in github.com/google/fonts (OFL, no
     Reserved Font Name) to Latin plus arrows at one weight. Piazzolla keeps its optical size axis, so
     each size gets its own cut. Imbue is fixed at optical size 30, the cut the hero's shadow lettering
     was drawn with, so a heading reads as the same face at every size; a fixed instance rather than
     font-variation-settings, which Safari ignores in @font-face. Made with
     `fonttools varLib.instancer <variable cut> opsz=30`. Piazzolla Medium, cut the same way at wght 500 with
     the Regular's characters and features, sets the names on About and loads only there. */
  fonts: [
    {
      provider: fontProviders.local(),
      name: "Imbue",
      cssVariable: "--font-imbue",
      fallbacks: ["serif"],
      display: "swap",
      options: {
        variants: [
          {
            src: ["./src/assets/fonts/imbue-light-opsz30-latin.woff2"],
            weight: 300,
            style: "normal",
          },
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: "Piazzolla",
      cssVariable: "--font-piazzolla",
      fallbacks: ["serif"],
      display: "swap",
      options: {
        variants: [
          {
            src: ["./src/assets/fonts/piazzolla-regular-latin.woff2"],
            weight: 400,
            style: "normal",
          },
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: "Piazzolla Medium",
      cssVariable: "--font-piazzolla-medium",
      fallbacks: ["serif"],
      display: "swap",
      options: {
        variants: [
          {
            src: ["./src/assets/fonts/piazzolla-medium-latin.woff2"],
            weight: 500,
            style: "normal",
          },
        ],
      },
    },
  ],
})
