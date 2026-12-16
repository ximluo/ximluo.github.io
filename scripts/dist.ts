// Reading the built site in dist/, for the budget and link checks. Pages are built with Astro's
// `format: "file"`, so the address /about is the file about.html and / is index.html.

import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"

export const DIST = path.resolve(import.meta.dirname, "../dist")

/** Every file under dist/, as paths relative to it with forward slashes. */
export function distFiles(dir = DIST): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    return entry.isDirectory()
      ? distFiles(full)
      : [path.relative(DIST, full).split(path.sep).join("/")]
  })
}

export const readDist = (file: string): string => readFileSync(path.join(DIST, file), "utf8")

/** The address a built HTML file answers: about.html is /about, index.html is /. */
export function addressOf(file: string): string {
  const address = "/" + file.replace(/\.html$/, "").replace(/(^|\/)index$/, "$1")
  return address.length > 1 ? address.replace(/\/$/, "") : "/"
}

/** The file under dist/ that answers an address, by the same rule. */
export function fileFor(address: string): string {
  const clean = decodeURIComponent(address).replace(/^\//, "")
  if (clean === "") return "index.html"
  if (clean.endsWith("/")) return clean + "index.html"
  return path.posix.extname(clean) ? clean : clean + ".html"
}

export const existsInDist = (file: string): boolean => existsSync(path.join(DIST, file))

/** A page Astro wrote for an entry in `redirects`: a meta refresh to the new address, or undefined. */
export function redirectTarget(html: string): string | undefined {
  return /<meta http-equiv="refresh" content="\d+;\s*url=([^"]+)"/i.exec(html)?.[1]
}

const ENTITIES: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" }

export const decodeEntities = (text: string): string =>
  text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? match
    return String.fromCodePoint(
      code[1] === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1)),
    )
  })

export interface Tag {
  name: string
  attributes: Map<string, string>
}

/** Every start tag in a page with its attributes, including those inside noscript and template.
    Script bodies are skipped so code is never read as markup. */
export function tags(html: string): Tag[] {
  const markup = html.replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi, "$1</script>")
  return [
    ...markup.matchAll(
      /<([a-z][\w-]*)((?:\s+[^\s=>/]+(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>/gi,
    ),
  ].map(([, name = "", body = ""]) => ({
    name: name.toLowerCase(),
    attributes: new Map(
      [...body.matchAll(/([^\s=>/]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].map(
        ([, key = "", double, single, bare]) => [
          key.toLowerCase(),
          decodeEntities(double ?? single ?? bare ?? ""),
        ],
      ),
    ),
  }))
}

/** The URLs in a srcset: each candidate is a URL and a descriptor, separated by commas. */
export const srcsetUrls = (srcset: string): string[] =>
  srcset
    .split(",")
    .map((candidate) => candidate.trim().split(/\s+/)[0] ?? "")
    .filter(Boolean)

/** The bodies of the page's inline style elements. */
export const inlineStyles = (html: string): string[] =>
  [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(([, css = ""]) => css)

/** Inline scripts with their type attribute ("" when there is none). */
export const inlineScripts = (html: string): { type: string; code: string }[] =>
  [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(([, attributes = ""]) => !/\ssrc=/.test(attributes))
    .map(([, attributes = "", code = ""]) => ({
      type: /\stype="([^"]*)"/.exec(attributes)?.[1] ?? "",
      code,
    }))
