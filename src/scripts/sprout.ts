import { flowerPixels, GRID, KINDS, type Pixel } from "../lib/flower-mark"
import { reducedMotion } from "./page"

/* Pixel flowers, the mark's own, that come up where an empty part of the page is clicked, stand a while and
   crumble. The same flower answers a copied address, and the mark on Home bursts and grows back. */

const SIZE = 3
const STEM = 6
const MOST = 14
const STANDS = 4200
let count = 0

const STALK: readonly Pixel[] = [
  ...Array.from({ length: STEM }, (_, i) => ({ x: 5, y: GRID + i, colour: "#1b5288" })),
  { x: 6, y: GRID + 2, colour: "#5b98c4" },
  { x: 7, y: GRID + 1, colour: "#5b98c4" },
  { x: 4, y: GRID + 4, colour: "#2f74ae" },
  { x: 3, y: GRID + 3, colour: "#2f74ae" },
]

/** Lets every pixel of a drawing drop and fade by itself; resolves when the last has gone. */
async function crumble(paths: Iterable<SVGPathElement>, burst: number): Promise<void> {
  await Promise.all(
    [...paths].map((path) => {
      const x = (Math.random() - 0.5) * 2 * burst
      const y = burst > 6 ? (Math.random() - 0.5) * 2 * burst : 3 + Math.random() * 7
      return path.animate(
        [
          { transform: "none", opacity: 1 },
          { transform: `translate(${x}px, ${y}px)`, opacity: 0 },
        ],
        {
          duration: 420 + Math.random() * 420,
          delay: Math.random() * 260,
          easing: "steps(7)",
          fill: "both",
        },
      ).finished
    }),
  )
}

/** Grows a flower whose foot stands at a point of the page. */
export function sprout(pageX: number, pageY: number): void {
  if (reducedMotion.matches || count >= MOST) return
  count++
  const drawing = document.createElementNS("http://www.w3.org/2000/svg", "svg")
  const height = GRID + STEM
  drawing.setAttribute("viewBox", `0 0 ${GRID} ${height}`)
  drawing.setAttribute("shape-rendering", "crispEdges")
  drawing.setAttribute("aria-hidden", "true")
  drawing.classList.add("sprout")
  for (const { x, y, colour } of [...STALK, ...flowerPixels(Math.floor(Math.random() * KINDS))]) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
    path.setAttribute("d", `M${x} ${y}h1v1h-1z`)
    path.setAttribute("fill", colour)
    drawing.append(path)
  }
  const half = (GRID * SIZE) / 2
  const edge = document.documentElement.clientWidth - half
  Object.assign(drawing.style, {
    left: `${Math.min(Math.max(pageX, half), edge) - half}px`,
    top: `${pageY - height * SIZE}px`,
    width: `${GRID * SIZE}px`,
    height: `${height * SIZE}px`,
  })
  document.body.append(drawing)
  drawing.animate(
    [
      { transform: "scale(0.3, 0)" },
      { transform: "scale(0.8, 1.15)", offset: 0.7 },
      { transform: "none" },
    ],
    { duration: 420, easing: "steps(8)" },
  )
  setTimeout(() => {
    void crumble(drawing.querySelectorAll("path"), 3).then(() => {
      drawing.remove()
      count--
    })
  }, STANDS)
}

/** Clicks that land on nothing plant a flower. */
export function plantOnClick(): void {
  document.addEventListener("click", ({ target, pageX, pageY, detail }) => {
    if (detail === 0 || !(target instanceof Element)) return
    if (
      target.closest("a, button, dialog, [data-garden], [data-mark], p, h1, h2, h3, li, img, video")
    )
      return
    if (getSelection()?.isCollapsed === false) return
    sprout(pageX, pageY)
  })
}

/** Bursts a drawing into its pixels and grows it back. */
export async function burst(drawing: SVGSVGElement): Promise<void> {
  if (reducedMotion.matches || drawing.dataset["burst"] === "") return
  drawing.dataset["burst"] = ""
  const paths = drawing.querySelectorAll("path")
  await crumble(paths, 12)
  for (const path of paths) for (const animation of path.getAnimations()) animation.cancel()
  await drawing.animate([{ transform: "scale(0)" }, { transform: "none" }], {
    duration: 320,
    easing: "steps(6)",
  }).finished
  delete drawing.dataset["burst"]
}
