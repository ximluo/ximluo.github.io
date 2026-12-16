// A Vite plugin for the hero's shaders: importing a .glsl, .vert or .frag file gives its source as a
// string, without comments, indentation or blank lines, so none of that is sent to the browser.
// Registered in astro.config.ts.

import { readFile } from "node:fs/promises"
import type { Plugin } from "vite"

const SHADER = /\.(glsl|vert|frag)$/

/** Strips what only a reader needs. Line breaks stay, since preprocessor lines depend on them. */
export function minifyGlsl(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "")
    .split("\n")
    .map((line) => line.trim().replace(/\s+/g, " "))
    .filter(Boolean)
    .join("\n")
}

export function glsl(): Plugin {
  return {
    name: "hero-glsl",
    async load(id) {
      const [file = ""] = id.split("?")
      if (!SHADER.test(file)) return null
      return `export default ${JSON.stringify(minifyGlsl(await readFile(file, "utf8")))}`
    },
  }
}
