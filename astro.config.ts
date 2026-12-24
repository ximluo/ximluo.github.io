import sitemap from "@astrojs/sitemap"
import { defineConfig, fontProviders } from "astro/config"
import { redirects } from "./src/content/redirects"

export default defineConfig({
  site: "https://ximingluo.com",
  /* One HTML file per page (about.html), so GitHub Pages serves /about without a trailing slash. Each
     page's few kilobytes of CSS go inline, so nothing blocks the first paint. */
  build: { format: "file", inlineStylesheets: "always" },
  devToolbar: { enabled: false },
  trailingSlash: "never",
  redirects,
  integrations: [sitemap()],
  /* Redaction, by Titus Kaphar and Jeremy Mickel (OFL, no Reserved Font Name), Latin only. It sets
     everything; its pixel cuts, used by the name on Home, are declared in src/styles/base.css. */
  fonts: [
    {
      provider: fontProviders.local(),
      name: "Redaction",
      cssVariable: "--font-redaction",
      fallbacks: ["serif"],
      display: "swap",
      options: {
        variants: [
          { src: ["./src/assets/fonts/redaction-regular.woff2"], weight: 400, style: "normal" },
          { src: ["./src/assets/fonts/redaction-italic.woff2"], weight: 400, style: "italic" },
          { src: ["./src/assets/fonts/redaction-bold.woff2"], weight: 700, style: "normal" },
        ],
      },
    },
  ],
})
