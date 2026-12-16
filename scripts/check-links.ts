// Checks that the built site has no broken internal links, without any network request. Run after
// `astro build`:
//
//   npm run links
//
// - Every href, src, srcset and imagesrcset in dist/**/*.html, and every /_astro/ file named anywhere in
//   a page (such as the seed sprites in a data attribute), resolves to a file in dist/. Addresses follow
//   the build's `format: "file"` rule: /about is about.html, / is index.html.
// - Absolute links to the site's own origin count as internal, except for the paths other repositories
//   publish on the same domain.
// - A #fragment names an id on its page.
// - Every redirect page points to a page that exists, and is not itself a redirect.
// - No page links to an address that redirects: least of all one that redirects back to the page itself.
//
// Prints each problem with the page it is on, and a failing exit code when there is any.

import {
  addressOf,
  distFiles,
  existsInDist,
  fileFor,
  readDist,
  redirectTarget,
  srcsetUrls,
  tags,
} from "./dist.ts"

/* Published on the same domain by other repositories (the Paperworld demo), so not in dist/. */
const OTHER_SITES = ["/final-project/"]
const URL_ATTRIBUTES = ["href", "src"]
const SRCSET_ATTRIBUTES = ["srcset", "imagesrcset"]

const files = distFiles()
const html = new Map(
  files.filter((file) => file.endsWith(".html")).map((file) => [file, readDist(file)]),
)
const home = html.get("index.html") ?? ""
const canonical = tags(home).find(
  (tag) => tag.name === "link" && tag.attributes.get("rel") === "canonical",
)
const origin = new URL(canonical?.attributes.get("href") ?? "https://invalid.example").origin

const ids = new Map<string, Set<string>>()
const idsOf = (file: string): Set<string> => {
  const known = ids.get(file)
  if (known) return known
  const found = new Set(
    tags(html.get(file) ?? "").flatMap((tag) => {
      const id = tag.attributes.get("id")
      return id ? [id] : []
    }),
  )
  ids.set(file, found)
  return found
}

const problems: string[] = []
let checked = 0

/** Checks one URL found on `page`; `kind` says where it was found, for the report. */
function check(page: string, value: string, kind: string): void {
  if (/^(mailto|tel|javascript|data|blob):/i.test(value) || value.startsWith("//")) return
  const address = addressOf(page)
  const url = new URL(value, origin + address)
  if (url.origin !== origin || OTHER_SITES.some((site) => url.pathname.startsWith(site))) return
  checked++
  const file = fileFor(url.pathname)
  if (!existsInDist(file)) {
    problems.push(`${page}: ${kind} ${value} has no file (looked for dist/${file})`)
    return
  }
  const target = html.get(file)
  if (target === undefined) return
  const fragment = decodeURIComponent(url.hash.slice(1))
  if (fragment && !idsOf(file).has(fragment))
    problems.push(`${page}: ${kind} ${value} names #${fragment}, which ${file} does not have`)
  const redirect = redirectTarget(target)
  if (redirect && kind !== "redirect" && file !== page) {
    const lands = new URL(redirect, origin + addressOf(file)).pathname
    problems.push(
      lands === address
        ? `${page}: ${kind} ${value} redirects back to this same page`
        : `${page}: ${kind} ${value} goes through a redirect to ${redirect}; link to it directly`,
    )
  }
}

for (const [page, markup] of html) {
  const inAttributes = new Set<string>()
  const redirect = redirectTarget(markup)
  if (redirect) {
    check(page, redirect, "redirect")
    const target = fileFor(new URL(redirect, origin + addressOf(page)).pathname)
    if (html.has(target) && redirectTarget(html.get(target) ?? ""))
      problems.push(`${page}: redirects to ${redirect}, which redirects again`)
  }
  for (const tag of tags(markup)) {
    for (const name of URL_ATTRIBUTES) {
      const value = tag.attributes.get(name)
      if (value === undefined) continue
      inAttributes.add(value)
      check(page, value, `<${tag.name} ${name}>`)
    }
    for (const name of SRCSET_ATTRIBUTES) {
      const value = tag.attributes.get(name)
      for (const url of srcsetUrls(value ?? "")) {
        inAttributes.add(url)
        check(page, url, `<${tag.name} ${name}>`)
      }
    }
    const content = tag.attributes.get("content")
    if (tag.name === "meta" && content?.startsWith(origin)) check(page, content, "<meta content>")
  }
  for (const [asset] of markup.matchAll(/\/_astro\/[\w.-]+\.\w+/g))
    if (!inAttributes.has(asset)) check(page, asset, "asset")
}

const pages = html.size
if (problems.length) {
  console.error(
    `${problems.length} broken links in ${pages} pages:\n${problems.map((p) => `  ${p}`).join("\n")}`,
  )
  process.exitCode = 1
} else {
  const redirects = [...html.values()].filter((markup) => redirectTarget(markup)).length
  console.log(
    `${checked} internal links in ${pages} pages (${redirects} of them redirects) all resolve in dist/.`,
  )
}
