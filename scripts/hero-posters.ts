// Captures the Home hero's posters from its own renderer:
//
//   npm run posters            write the posters
//   npm run posters -- --serve only serve the lab page, to measure the hero by hand
//
// Bundles the hero's lab tools (src/scripts/hero/lab.ts) into a page of its own, serves it on a local
// port, opens it in headless Chrome over the DevTools protocol, and asks it for each layout's poster at
// the widest size it is served at. Each is then written to src/assets/hero-live/ at every width in the
// layout's `posterWidths` as AVIF, and once as WebP for browsers without AVIF. The build serves those
// files as they are.
//
// The posters are transparent wherever the wall is bare, so they do not depend on the wall colour. Run
// this again when the scene, the lettering or the look changes. It needs a Chrome or Chromium (set
// CHROME to its path if it is not found).

import { spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import path from "node:path"
import sharp from "sharp"
import { build } from "vite"
import { compositions } from "../src/scripts/hero/compositions.ts"
import { glsl } from "./glsl.ts"

const ROOT = path.resolve(import.meta.dirname, "..")
const OUT = path.join(ROOT, "src/assets/hero-live")
const LAB = path.join(ROOT, "src/scripts/hero/lab.ts")
const TOKENS = path.join(ROOT, "src/styles/tokens.css")
/* A poster is on screen only until the canvas has drawn the same frame, so it is encoded for weight:
   fine threads survive AVIF at this quality, and WebP (which stores transparency without loss, at many
   times the bytes) is written once, at the smallest width. */
const AVIF_QUALITY = 40
const WEBP_QUALITY = 60
const BROWSERS = [
  process.env["CHROME"],
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
]

/** The lab page: the lab tools as one script, on a page whose text colour is the site's ink. */
async function labPage(): Promise<string> {
  const ink = /--ink:\s*([^;]+);/.exec(await readFile(TOKENS, "utf8"))?.[1]
  if (!ink) throw new Error("No --ink in src/styles/tokens.css")
  const bundled = await build({
    configFile: false,
    logLevel: "silent",
    plugins: [glsl()],
    build: { write: false, lib: { entry: LAB, formats: ["iife"], name: "lab" } },
  })
  const [chunk] = (Array.isArray(bundled) ? bundled : [bundled]).flatMap((result) =>
    "output" in result ? result.output : [],
  )
  if (chunk?.type !== "chunk") throw new Error("The lab tools did not bundle")
  return `<!doctype html><meta charset="utf-8"><title>Hero lab</title><body style="margin:0;color:${ink}"><script>${chunk.code}</script>`
}

/** One page over HTTP. */
function serve(page: string): Promise<{ origin: string; close: () => void }> {
  const server = createServer((_, response) => {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" })
    response.end(page)
  })
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () =>
      resolve({
        origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
        close: () => server.close(),
      }),
    ),
  )
}

/** What the browser sends back: the answer to a command (it carries the command's id), or an event. */
interface Reply {
  id?: number
  method?: string
  result?: unknown
  error?: { message: string }
}

/** A DevTools protocol connection: `send` resolves with a command's result. */
async function connect(url: string) {
  const socket = new WebSocket(url)
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true })
    socket.addEventListener("error", reject, { once: true })
  })
  let lastId = 0
  const waiting = new Map<number, (reply: Reply) => void>()
  const listeners = new Set<(method: string) => void>()
  socket.addEventListener("message", (event) => {
    const reply = JSON.parse(String(event.data)) as Reply
    if (reply.id !== undefined) waiting.get(reply.id)?.(reply)
    else if (reply.method) for (const listener of listeners) listener(reply.method)
  })
  return {
    send<T>(method: string, params: object = {}, sessionId?: string): Promise<T> {
      const id = ++lastId
      socket.send(JSON.stringify({ id, method, params, sessionId }))
      return new Promise<T>((resolve, reject) =>
        waiting.set(id, ({ result, error }) => {
          waiting.delete(id)
          if (error) reject(new Error(`${method}: ${error.message}`))
          else resolve(result as T)
        }),
      )
    },
    /** Resolves the next time the browser reports `method`. */
    once(method: string): Promise<void> {
      return new Promise((resolve) => {
        const listener = (seen: string) => {
          if (seen !== method) return
          listeners.delete(listener)
          resolve()
        }
        listeners.add(listener)
      })
    },
    close: () => socket.close(),
  }
}

/** Each layout's poster as a PNG, captured in headless Chrome from the lab page at `origin`. */
async function capture(origin: string): Promise<Map<string, Buffer>> {
  const browserPath = BROWSERS.find((candidate) => candidate && existsSync(candidate))
  if (!browserPath) throw new Error("No Chrome or Chromium found; set CHROME to its path")
  const profile = await mkdtemp(path.join(tmpdir(), "hero-posters-"))
  const browser = spawn(
    browserPath,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  )
  try {
    /* Chrome prints the address of its DevTools socket when it is ready. */
    const endpoint = await new Promise<string>((resolve, reject) => {
      let log = ""
      browser.stderr.on("data", (chunk: Buffer) => {
        log += chunk.toString()
        const match = /DevTools listening on (ws:\S+)/.exec(log)
        if (match?.[1]) resolve(match[1])
      })
      browser.once("exit", () => reject(new Error(`Chrome exited before it was ready:\n${log}`)))
    })
    const devtools = await connect(endpoint)
    const { targetId } = await devtools.send<{ targetId: string }>("Target.createTarget", {
      url: "about:blank",
    })
    const { sessionId } = await devtools.send<{ sessionId: string }>("Target.attachToTarget", {
      targetId,
      flatten: true,
    })
    await devtools.send("Page.enable", {}, sessionId)
    const loaded = devtools.once("Page.loadEventFired")
    await devtools.send("Page.navigate", { url: origin }, sessionId)
    await loaded

    const posters = new Map<string, Buffer>()
    for (const { name, posterWidths } of compositions) {
      const { result, exceptionDetails } = await devtools.send<{
        result: { value?: string }
        exceptionDetails?: { exception?: { description?: string } }
      }>(
        "Runtime.evaluate",
        {
          expression: `heroLab.capture("${name}", ${Math.max(...posterWidths)})`,
          returnByValue: true,
        },
        sessionId,
      )
      const [, base64] = result.value?.split(",") ?? []
      if (!base64)
        throw new Error(
          `No poster for ${name}: ${exceptionDetails?.exception?.description ?? "no data"}`,
        )
      posters.set(name, Buffer.from(base64, "base64"))
    }
    devtools.close()
    return posters
  } finally {
    browser.kill()
    /* Chrome's helper processes go on writing to the profile for a moment after it is told to stop. */
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
  }
}

const site = await serve(await labPage())
if (process.argv.includes("--serve")) {
  console.log(`Lab page at ${site.origin} (heroLab.capture, .measure, .trace). Stop with Ctrl-C.`)
} else {
  try {
    const posters = await capture(site.origin)
    for (const stale of await readdir(OUT)) await rm(path.join(OUT, stale))
    for (const { name, posterWidths } of compositions) {
      const poster = posters.get(name)
      if (!poster) continue
      const write = async (width: number, format: "avif" | "webp") => {
        const sized = sharp(poster).resize({ width })
        const bytes = await (
          format === "avif"
            ? sized.avif({ quality: AVIF_QUALITY })
            : sized.webp({ quality: WEBP_QUALITY })
        ).toBuffer()
        await writeFile(path.join(OUT, `${name}-${width}.${format}`), bytes)
        console.log(`${name}-${width}.${format}  ${(bytes.length / 1024).toFixed(0)} KB`)
      }
      for (const width of posterWidths) await write(width, "avif")
      await write(Math.min(...posterWidths), "webp")
    }
  } finally {
    site.close()
  }
}
