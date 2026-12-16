// Size budgets for the built site. Run after `astro build`:
//
//   npm run budget
//
// Sizes are what a visitor transfers: HTML, CSS and JavaScript gzipped (zlib's default level, as static
// hosts serve them), fonts and pictures as stored, since they are compressed already. 1 KB is 1024 bytes.
//
// - Own JavaScript per page, at most 10 KB, and 20 KB on Home, which also runs the live hero: inline
//   scripts and every module the page loads, following imports. Google's analytics script is not
//   counted; the code that loads it is.
// - CSS per page, at most 20 KB: inline style elements and linked stylesheets.
// - Home's first load, at most 350 KB for a 1440 by 900 px screen at 2x and 200 KB for a 390 by 844 px
//   phone at 3x: the HTML, its CSS, the preloaded fonts, its own JavaScript, the hero's poster, the three row bands,
//   which are on the first screen at both sizes, and the pictures its CSS names (the wall grain). Each picture is chosen as a browser does: the
//   first source (or, for the hero, preload link) whose media query matches, its `sizes` slot width at
//   that viewport times the pixel ratio, then the smallest srcset candidate at least that wide, or the
//   widest one.
// - Pictures per page, at most 2 MB at each of the same two screens: every distinct picture file the
//   page can fetch, chosen the same way for every <picture> and lone <img>, including those inside
//   noscript and template elements, the moving clips, picture files named in data attributes and in
//   the CSS, and Work's clips: the first file of each, AV1, which a browser that reads AVIF takes. They
//   load after the page is idle, so they count toward no first load. Pictures hidden by CSS at that
//   width count too, so it is an upper bound.
// - No single picture file over 700 KB.
// - No single clip (src/assets/clips) over 400 KB.
//
// Prints every measurement, and a failing exit code when anything is over its budget.

import { statSync } from "node:fs"
import path from "node:path"
import { gzipSync } from "node:zlib"
import {
  DIST,
  distFiles,
  inlineScripts,
  inlineStyles,
  readDist,
  redirectTarget,
  tags,
  type Tag,
} from "./dist.ts"

const KB = 1024
const MB = 1024 * KB
const BUDGET = {
  script: 10 * KB,
  style: 20 * KB,
  pagePictures: 2 * MB,
  picture: 700 * KB,
  clip: 400 * KB,
}
/* Home alone runs the live hero, a renderer and a simulation, so it alone is allowed more JavaScript. */
const SCRIPT_ALLOWANCE: Record<string, number> = { "index.html": 20 * KB }
const SCREENS = [
  { name: "1440 px at 2x", width: 1440, height: 900, density: 2, homeFirstLoad: 350 * KB },
  { name: "390 px at 3x", width: 390, height: 844, density: 3, homeFirstLoad: 200 * KB },
]
const PICTURE = /\.(avif|webp|jpe?g|png|gif|svg)$/i
const SCRIPT_TYPES = new Set(["", "module", "text/javascript"])

const gzipped = (text: string | Buffer): number => gzipSync(text).length
const fileSize = (file: string): number => statSync(path.join(DIST, file)).size
const kb = (bytes: number): string => `${(bytes / KB).toFixed(1)} KB`
const sum = (files: Iterable<string>): number =>
  [...files].reduce((total, file) => total + fileSize(file), 0)
const distPath = (url: string, from = "/"): string =>
  decodeURIComponent(new URL(url, `https://site${from}`).pathname).replace(/^\//, "")

/** A module and every module it imports, statically or dynamically, as dist/ paths. */
function moduleGraph(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen
  seen.add(file)
  const code = readDist(file)
  const imports = code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+\.js)["']/g)
  for (const [, specifier = ""] of imports) moduleGraph(distPath(specifier, "/" + file), seen)
  return seen
}

/** Own JavaScript of a page, gzipped one file at a time: what is inline in the HTML, and the modules it
    loads with every module they import. */
function scriptBytes(html: string): { inline: number; modules: number } {
  const inline = inlineScripts(html)
    .filter(({ type }) => SCRIPT_TYPES.has(type))
    .reduce((sum, { code }) => sum + gzipped(code), 0)
  const modules = new Set<string>()
  for (const tag of tags(html)) {
    const src = tag.name === "script" ? tag.attributes.get("src") : undefined
    if (src?.startsWith("/")) moduleGraph(distPath(src), modules)
  }
  return { inline, modules: [...modules].reduce((sum, file) => sum + gzipped(readDist(file)), 0) }
}

/** A page's CSS, gzipped: inline style elements, and linked stylesheets. */
function styleBytes(html: string): { inline: number; linked: number } {
  const inline = inlineStyles(html).reduce((sum, css) => sum + gzipped(css), 0)
  const linked = tags(html)
    .filter((tag) => tag.name === "link" && tag.attributes.get("rel") === "stylesheet")
    .reduce((sum, tag) => sum + gzipped(readDist(distPath(tag.attributes.get("href") ?? ""))), 0)
  return { inline, linked }
}

/** Whether a media query of min-width and max-width features joined by "and" matches a width. A
    reduced-motion query counts as a visitor who allows motion, who fetches the most. */
function matchesWidth(query: string | undefined, width: number): boolean {
  if (!query) return true
  return query.split(/\s+and\s+/).every((feature) => {
    if (feature.trim() === "(prefers-reduced-motion: no-preference)") return true
    const match = /^\((min|max)-width:\s*(\d+(?:\.\d+)?)px\)$/.exec(feature.trim())
    if (!match) throw new Error(`budget.ts cannot evaluate the media feature ${feature}`)
    const limit = Number(match[2])
    return match[1] === "min" ? width >= limit : width <= limit
  })
}

/** A length in CSS pixels at a viewport width: px, vw, or calc() of them with + - * / and brackets. */
function lengthAt(text: string, width: number): number {
  const source = text.replace(/calc\(/g, "(").replace(/\s+/g, "")
  const tokens = source.match(/\d+(?:\.\d+)?(?:px|vw)?|[-+*/()]/g) ?? []
  if (tokens.join("") !== source) throw new Error(`budget.ts cannot evaluate the length ${text}`)
  let position = 0
  const next = (): string => tokens[position++] ?? ""
  const term = (): number => {
    const token = next()
    if (token !== "(") return parseFloat(token) * (token.endsWith("vw") ? width / 100 : 1)
    const value = sumOf()
    next()
    return value
  }
  const productOf = (): number => {
    let value = term()
    while (tokens[position] === "*" || tokens[position] === "/")
      value = next() === "*" ? value * term() : value / term()
    return value
  }
  const sumOf = (): number => {
    let value = productOf()
    while (tokens[position] === "+" || tokens[position] === "-")
      value = next() === "+" ? value + productOf() : value - productOf()
    return value
  }
  const value = sumOf()
  if (position !== tokens.length || !Number.isFinite(value))
    throw new Error(`budget.ts cannot evaluate the length ${text}`)
  return value
}

/** The slot width a `sizes` list gives at a viewport width: the first entry whose condition matches. */
function slotWidth(sizes: string, width: number): number {
  for (const entry of sizes.split(",").map((part) => part.trim())) {
    const [, condition, length = entry] = /^((?:\([^()]*\)\s*(?:and\s+)?)+)(.+)$/.exec(entry) ?? []
    if (condition && !matchesWidth(condition.trim(), width)) continue
    return lengthAt(length, width)
  }
  return width
}

interface Screen {
  width: number
  height: number
  density: number
}

/** Whether a media query matches a screen. The hero's layouts also ask for the viewport's shape. */
function matchesScreen(query: string | undefined, { width, height }: Screen): boolean {
  if (!query) return true
  return query.split(/\s+and\s+/).every((feature) => {
    const shape = /^\((min|max)-aspect-ratio:\s*(\d+)\s*\/\s*(\d+)\)$/.exec(feature.trim())
    if (!shape) return matchesWidth(feature, width)
    const ratio = Number(shape[2]) / Number(shape[3])
    return shape[1] === "min" ? width / height >= ratio : width / height <= ratio
  })
}

/** The candidate a browser takes from a srcset for a slot: the smallest at least slot x density wide,
    or the widest. A srcset of one file without a width is that file. As a dist/ path. */
function pickCandidate(srcset: string, sizes: string, { width, density }: Screen): string {
  const target = slotWidth(sizes, width) * density
  const candidates = srcset
    .split(",")
    .map((candidate) => {
      const [url = "", descriptor = ""] = candidate.trim().split(/\s+/)
      return { url, width: parseInt(descriptor) || 0 }
    })
    .sort((a, b) => a.width - b.width)
  const pick = candidates.find((candidate) => candidate.width >= target) ?? candidates.at(-1)
  if (!pick?.url) throw new Error(`budget.ts found an empty srcset`)
  return distPath(pick.url)
}

/** The file a <picture>, given as its tags, shows at a screen: the first source whose media matches,
    else its img. Every source is AVIF or WebP, which every browser this site supports reads. */
function picturePick(elements: Tag[], screen: Screen): string {
  const chosen =
    elements.find(
      (tag) => tag.name === "source" && matchesScreen(tag.attributes.get("media"), screen),
    ) ?? elements.find((tag) => tag.name === "img")
  const srcset = chosen?.attributes.get("srcset") ?? chosen?.attributes.get("src")
  if (!chosen || !srcset) throw new Error("budget.ts found a picture with nothing to show")
  return pickCandidate(srcset, chosen.attributes.get("sizes") ?? "100vw", screen)
}

/** The hero file a browser picks at a screen, from the page's image preload links. */
function heroPick(html: string, screen: Screen): string {
  const preload = tags(html).find(
    (tag) =>
      tag.name === "link" &&
      tag.attributes.get("rel") === "preload" &&
      tag.attributes.get("as") === "image" &&
      matchesScreen(tag.attributes.get("media"), screen),
  )
  const srcset = preload?.attributes.get("imagesrcset")
  if (!preload || !srcset)
    throw new Error(`Home has no hero preload for a ${screen.width} px screen`)
  return pickCandidate(srcset, preload.attributes.get("imagesizes") ?? "100vw", screen)
}

/** Every <picture> in a page, including those inside noscript and template elements, as its tags. */
const pictures = (html: string): Tag[][] =>
  [...html.matchAll(/<picture\b[\s\S]*?<\/picture>/gi)].map(([markup]) => tags(markup))

/** Every distinct picture file a page can fetch at a screen: what each <picture> and each lone <img>
    shows, the picture files its data attributes name, and the first file of each clip. */
function pagePictures(html: string, screen: Screen): Set<string> {
  const files = new Set([
    ...pictures(html).map((elements) => picturePick(elements, screen)),
    ...cssPictures(html),
  ])
  const outside = html.replace(/<picture\b[\s\S]*?<\/picture>/gi, "")
  for (const tag of tags(outside)) {
    const src = tag.attributes.get("srcset") ?? tag.attributes.get("src")
    if (tag.name === "img" && src)
      files.add(pickCandidate(src, tag.attributes.get("sizes") ?? "100vw", screen))
    for (const [name, value] of tag.attributes)
      if (name.startsWith("data-"))
        for (const [url] of value.matchAll(/\/_astro\/[^"',\s]+/g))
          if (PICTURE.test(url)) files.add(distPath(url))
    const clip = tag.attributes.get("data-clip")?.match(/\/_astro\/[^"',\s]+\.mp4/)?.[0]
    if (clip) files.add(distPath(clip))
  }
  return files
}

/** Pictures the page's CSS names, inline or linked, such as the wall grain. */
function cssPictures(html: string): Set<string> {
  const linked = tags(html)
    .filter((tag) => tag.name === "link" && tag.attributes.get("rel") === "stylesheet")
    .map((tag) => readDist(distPath(tag.attributes.get("href") ?? "")))
  const urls = [...inlineStyles(html), ...linked].flatMap((css) =>
    [...css.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(([, url = ""]) => url),
  )
  return new Set(urls.filter((url) => PICTURE.test(url)).map((url) => distPath(url)))
}

/** Fonts the page preloads or names in its inline @font-face rules. */
function fontFiles(html: string): Set<string> {
  const preloaded = tags(html)
    .filter((tag) => tag.name === "link" && tag.attributes.get("as") === "font")
    .map((tag) => tag.attributes.get("href") ?? "")
  const faces = inlineStyles(html).flatMap((css) =>
    [...css.matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)].map(([, url = ""]) => url),
  )
  return new Set([...preloaded, ...faces].map((url) => distPath(url)))
}

const table = (rows: string[][]): string => {
  const widths =
    rows[0]?.map((_, column) => Math.max(...rows.map((row) => row[column]?.length ?? 0))) ?? []
  return rows
    .map((row) => row.map((cell, column) => cell.padEnd(widths[column] ?? 0)).join("  "))
    .join("\n")
}

const failures: string[] = []
const verdict = (bytes: number, limit: number, what: string): string => {
  if (bytes <= limit) return "ok"
  failures.push(`${what}: ${kb(bytes)} is over ${kb(limit)}`)
  return "OVER"
}

const files = distFiles()
const pages = files.filter((file) => file.endsWith(".html") && !redirectTarget(readDist(file)))

const pageRows = pages.map((file) => {
  const html = readDist(file)
  const scripts = scriptBytes(html)
  const styles = styleBytes(html)
  const script = scripts.inline + scripts.modules
  const style = styles.inline + styles.linked
  return [
    file,
    kb(script),
    verdict(script, SCRIPT_ALLOWANCE[file] ?? BUDGET.script, `${file} JavaScript`),
    kb(style),
    verdict(style, BUDGET.style, `${file} CSS`),
  ]
})
console.log(
  `Per page (JavaScript at most ${kb(BUDGET.script)}, on Home ${kb(SCRIPT_ALLOWANCE["index.html"] ?? 0)}; CSS at most ${kb(BUDGET.style)}; gzipped)\n`,
)
console.log(table([["page", "own JS", "", "CSS", ""], ...pageRows]) + "\n")

const home = readDist("index.html")
const bands = pictures(home).filter((elements) =>
  elements[0]?.attributes.get("class")?.split(/\s+/).includes("row__picture"),
)
if (bands.length !== 3) throw new Error(`Home has ${bands.length} row bands, not 3`)
const homeRows = SCREENS.map((screen) => {
  const html = gzipped(home)
  const { linked } = styleBytes(home)
  const fonts = sum(fontFiles(home))
  const { modules } = scriptBytes(home)
  const hero = heroPick(home, screen)
  const bandBytes = sum(new Set(bands.map((elements) => picturePick(elements, screen))))
  const cssBytes = sum(cssPictures(home))
  const total = html + linked + fonts + modules + fileSize(hero) + bandBytes + cssBytes
  return [
    screen.name,
    kb(html),
    kb(linked),
    kb(fonts),
    kb(modules),
    `${kb(fileSize(hero))} (${path.basename(hero)})`,
    kb(bandBytes),
    kb(cssBytes),
    kb(total),
    kb(screen.homeFirstLoad),
    verdict(total, screen.homeFirstLoad, `Home first load on ${screen.name}`),
  ]
})
console.log("Home first load (inline CSS and scripts are in the HTML)\n")
console.log(
  table([
    [
      "screen",
      "HTML",
      "linked CSS",
      "fonts",
      "modules",
      "hero poster",
      "bands",
      "CSS pictures",
      "total",
      "at most",
      "",
    ],
    ...homeRows,
  ]) + "\n",
)

const pictureRows = pages.map((file) => {
  const html = readDist(file)
  return [
    file,
    ...SCREENS.flatMap((screen) => {
      const bytes = sum(pagePictures(html, screen))
      return [kb(bytes), verdict(bytes, BUDGET.pagePictures, `${file} pictures on ${screen.name}`)]
    }),
  ]
})
console.log(
  `Pictures per page (every file the page can fetch, at most ${kb(BUDGET.pagePictures)} per screen)\n`,
)
console.log(table([["page", ...SCREENS.flatMap(({ name }) => [name, ""])], ...pictureRows]) + "\n")

const pictureFiles = files
  .filter((file) => PICTURE.test(file))
  .map((file) => ({ file, bytes: fileSize(file) }))
const largest = pictureFiles.reduce((max, picture) => (picture.bytes > max.bytes ? picture : max))
for (const { file, bytes } of pictureFiles) verdict(bytes, BUDGET.picture, file)
console.log(
  `Pictures: ${pictureFiles.length} files, the largest ${largest.file} at ${kb(largest.bytes)} (at most ${kb(BUDGET.picture)} each)\n`,
)

const clipFiles = files
  .filter((file) => file.endsWith(".mp4"))
  .map((file) => ({ file, bytes: fileSize(file) }))
for (const { file, bytes } of clipFiles) verdict(bytes, BUDGET.clip, file)
console.log(
  `Clips (at most ${kb(BUDGET.clip)} each)\n\n${table(clipFiles.map(({ file, bytes }) => [file, kb(bytes)]))}\n`,
)

if (failures.length) {
  console.error(`Over budget:\n${failures.map((failure) => `  ${failure}`).join("\n")}`)
  process.exitCode = 1
} else console.log("Every page is within its budget.")
