/* Addresses from the previous site that no longer have a page of their own, and where each one now leads.
   Astro writes a small redirect page for each, which is what GitHub Pages can serve. /index is handled on
   the Home page instead, because its redirect file would be index.html itself. */

const gone = [
  "ar-mri-point-cloud",
  "cuda-flocking",
  "lost-at-penn",
  "pbr-renderer",
  "penn-capsule",
  "pennos",
  "web-experiments",
]

/** Entries that are now a line on About. */
const onAbout = ["apple", "hci-research-jhu", "recognition", "statistical-learning-returns"]

/** The numbered art pieces the old wall opened at /art/<id>. */
const oldArt = [1, 2, 3, 4, 6, 7, 8, 9, 11, 12, 13, 14].map((n) => `photo-${n}`)

export const redirects: Record<string, string> = {
  "/procedural": "/explorations#cherry-tree",
  "/mini-minecraft": "/explorations#mini-minecraft",
  "/portals": "/explorations#portals",
  "/painterly": "/explorations#painterly",
  "/undertone": "/explorations#undertone",
  ...Object.fromEntries(gone.map((id) => [`/${id}`, "/work"])),
  ...Object.fromEntries(onAbout.map((id) => [`/${id}`, "/about"])),
  ...Object.fromEntries(oldArt.map((id) => [`/art/${id}`, "/art"])),
}
