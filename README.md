# ximingluo.com

Ximing Luo's portfolio: a live dandelion on Home whose shadow spells the name, a Work page of colour
pictures that play short loops, a page per project, About and Art. It is a static site built with [Astro](https://astro.build),
TypeScript in strict mode and hand-written CSS. Every page is plain HTML that reads with JavaScript off; a
hand-written WebGL2 renderer draws the hero, and a few small scripts add the Work clips, the moving
pictures, Art's large view, the project pages' Back, copying the email address, prefetching and analytics,
and page transitions are CSS. Live at [ximingluo.com](https://ximingluo.com).

## Running it

Node 22.23.4 or later (the `engines` field in `package.json`). CI builds on Node 26, the version in
`.nvmrc`.

| Command           | What it does                                                                    |
| ----------------- | ------------------------------------------------------------------------------- |
| `npm ci`          | Installs the exact dependencies in `package-lock.json`                          |
| `npm run dev`     | Development server with live reload                                             |
| `npm run build`   | `npm run check`, then the static build into `dist/`                             |
| `npm run preview` | Serves `dist/` as the host would                                                |
| `npm run check`   | `astro check` for the site, then `tsc -p scripts` for the build tools           |
| `npm run lint`    | ESLint: TypeScript, Astro and accessibility rules                               |
| `npm run format`  | Prettier over the source; `npm run format:check` only reports                   |
| `npm run budget`  | Size budgets for the built site (see Performance budgets below)                 |
| `npm run links`   | Checks every internal link, picture, fragment and redirect in `dist/`, offline  |
| `npm run verify`  | Lint, format check, check, build, budget and links, in that order; CI runs this |
| `npm run engrave` | Renders the black and white bands behind the Home rows (see Pictures below)     |
| `npm run posters` | Captures the hero's posters from its own renderer (see Pictures below)          |
| `npm run clips`   | Cuts the Work pictures' clips (see Pictures below); needs ffmpeg                |
| `npm run grain`   | Renders the wall's plaster grain (see Pictures below)                           |

Run `npm run verify` before pushing. It stops at the first step that fails.

## How it is put together

```
src/
  content/      Everything the pages say, as typed data: site.ts (name, contact, Home rows), work.ts (the
                Work prints and index lines, whose order the Next links follow), projects.ts (project
                pages), explorations.ts, about.ts, art.ts, redirects.ts (old addresses), types.ts
  pages/        One file per route: index, work, about, art, explorations, 404, and [project].astro, which
                builds a page for each entry in projects.ts
                (see Choosing the Work versions)
  layouts/      Base.astro (head, header, footer, the shared script) and Project.astro (the project column)
  components/   HeroLive, HomeRow, Print, WorkIndex, Figure,
                Facts, Header, Footer, Next and the rest. Media.astro
                writes every <picture>: AVIF and WebP at several widths, with fixed dimensions, and a
                moving picture as its still with the clip held back
  lib/          Build-time helpers: pictures.ts (srcsets through astro:assets), hero-live.ts (the hero's
                posters and the numbers that place them), clips.ts and clip-data.ts (the Work clips),
                paths.ts, youtube.ts
  scripts/      Browser modules, each loaded only by the page that uses it:
                  site.ts        every page: copy-email.ts, prefetch.ts, analytics.ts
                  hero/          Home: the live hero (see Home hero below)
                  work.ts        Work: plays each clip over its still while it is in view
                  art.ts         Art: a piece opened large over the wall
                  back.ts        project pages: Back returns in history when it can
                  motion.ts      pages with a moving picture: lays each clip over its still
                  video.ts       Explorations: swaps a video poster for the player when pressed
                  page.ts        shared: run after load when idle, reduced motion
  styles/       tokens.css (colours, type, spacing, timings), base.css, transitions.css, clip.css (a
                Work clip over its still)
  assets/       Source pictures, optimised at build time. The Home bands' engravings, the hero's
                posters and the Work clips (assets/clips) are committed, so the build does not make them
scripts/        Build tools, run with plain `node` (Node strips the TypeScript types): engrave.ts and
                engrave.config.ts, clips.ts and clips.config.ts, grain.ts, hero-posters.ts, glsl.ts (a
                Vite plugin that strips the comments from the hero's shaders), budget.ts, check-links.ts,
                dist.ts (shared by the last two); and hero-glyphs.py, which cuts the name's outlines from
                the font
public/         Served as they are: CNAME, icons, the web manifest, robots.txt, og.jpg, echoes.pdf
```

`echoes.pdf` stays at the site root on purpose; its address is printed in places.

### Behaviour

Each behaviour is an addition to a page that already works without it.

- **Home hero.** A dandelion clock drawn live with WebGL2, in `src/scripts/hero/`. The name is not drawn:
  it is the clock's shadow. `stipple.ts` sets "Ximing Luo" from the font's own outlines (`glyphs.ts`) and
  stipples it into dots; `solve.ts` grows a seed for each dot with a small bead placed on the line from the
  dot toward the sun, and fills out the rest of the clock. `renderer.ts` and `shaders/` draw the seeds and
  project each one along the sun onto the wall, so a seed that moves takes its shadow with it. The canvas
  is transparent: the wall is the page's own. The clock is still until the visitor moves the air
  (`wind.ts`): the pointer is wind, and `simulation.ts` frees the seeds it is strong enough for, by the
  measured forces of Shields et al. (J. R. Soc. Interface, 2025), windward and upward-bent seeds first.
  A freed seed travels with the air and then falls slowly and upright, as in Cummins et al. (Nature,
  2018); when the air has been calm for a moment the clock grows back and the name is rewritten left to
  right. The head is a button ("Blow the dandelion"): a click, tap or Enter blows it bare. There are
  three layouts (`compositions.ts`): wide, tablet portrait with the name on one line, and phone with the
  name on two. The page loads a still poster of the same frame (`HeroLive.astro`), which is the largest
  paint and all there is without JavaScript or WebGL2; the canvas takes its place once it has drawn.
  Nothing is drawn while nothing moves, while the hero is off screen or while the tab is hidden; quality
  steps down if frames run long, and a lost context falls back to the poster. With reduced motion the
  pointer moves nothing and a blow is a fade out and back.
- **Work.** Three prints and an index, every picture in colour. A picture with a clip plays it by
  itself, muted and looping, over its still, which is the clip's first frame (`work.ts`): only once the
  page has loaded and is idle, so the stills stay the first paint, and only while the picture is in view
  and the tab is visible. A clip is fetched when its picture first comes into view, and several play at
  once when several are in view. Under reduced motion or with Save-Data nothing is fetched and the
  stills stay; the clips are `aria-hidden`, and the alt text stays on the still. Each index line ends in
  a small picture where a contents page has its page number. Under the pointer or keyboard focus, and
  never on touch, a print's title and an index line's title step 6 px to the right.
- **Moving pictures.** A clip (an animated AVIF, on the Biome Simulator, PetSteps and Relight pages and
  Painterly on Explorations) opens as its still, a WebP of its first frame. Once the page has loaded, `motion.ts` fetches each clip as its picture comes within
  half a screen and lays it over the still when its first frame is decoded. Under reduced motion the
  still stays. Without JavaScript the clip is read from a `<noscript>` over the still.
- **Page transitions.** Cross-document view transitions, declared in `transitions.css`: a 160 ms
  crossfade, the header name and nav held in place (the name slides between the 72 px and 40 px
  margins), the section underline sliding to its new item, and a Work picture growing into its project's
  hero. Each project picture carries `view-transition-name: project-<id>`. Only the picture arrived at
  is drawn while it travels, so the two pictures never show at once, and a small script in the head of every page takes
  the name off any other project picture as the page changes, so nothing fades over the moving one.
  Reduced motion turns transitions off.
- **Art.** With JavaScript each piece is a button. Pressed, it grows from where it hangs into a dialog
  over the same wall (a same-document view transition, or a fade where there is none or motion is
  reduced), with its title and medium; a click anywhere, Close or Esc hangs it back and returns focus.
  The dialog shows the file the wall already loaded, then the file the piece's srcset offers at the
  large size (on most screens its whole source) once that is decoded. Without JavaScript the pieces
  simply hang.
- **Back.** A project page opens with Back, a link to Work. Coming from another page of this site in
  the same tab, it goes back in history instead, so the visitor returns where they were and the
  transition plays in reverse.
- **Prefetch.** Speculation rules prefetch same-origin pages on a moderate signal (a short hover).
  Browsers without them get a `<link rel="prefetch">` on the first hover, focus or touch of a link.
  Nothing is prefetched with Save-Data on, and never external links or `mailto:`.
- **Analytics.** Google Analytics (`G-1QHSNH5G8L`) loads after the page is idle, never on localhost and
  never with Do Not Track or Global Privacy Control on. Clicks send `project_card_click` (`project_id`,
  `project_name`, `ui_region`) and `external_link_click` (`link_url`, `ui_region`), as the previous site
  did.
- **Email.** Clicking Email copies the address and shows "Copied" for 1.2 seconds. Without the
  clipboard, or if copying is refused, the `mailto:` link opens the mail app.
- **Videos.** A video poster is a link to the video. Pressed, it becomes a `youtube-nocookie.com`
  player of the same size; nothing from YouTube loads before that.

## Adding a project

1. Put the colour picture in `src/assets/work/<id>.png` (or `.jpg`) and the page's pictures in
   `src/assets/projects/<id>/`.
2. Add the Work entry to `src/content/work.ts`, under `prints` or `index`, with `id: "<id>"`, the title,
   the one-line description, the picture and the alt text. An index thumbnail shows the middle of the
   picture; `thumb` frames it elsewhere when that loses the subject. To make it move, put a recording of
   the project in the clip sources, add a line for it to `scripts/clips.config.ts`, run
   `npm run clips -- <id>`, and add `clip: clip("<id>"),` to its entry.
3. Add the page to `src/content/projects.ts`, with the same `id`; it is the page's address. The Next link
   at the foot of each page leads to the following page in Work's order, the prints and then the index
   lines, and the build stops if Work names an id that has no page.
4. Run `npm run verify`. The link check fails if a page or picture is missing.

An address that no longer has a page goes in `src/content/redirects.ts`, with where it should now lead.

## Pictures

Astro turns every picture in `src/assets` into AVIF and WebP at the widths each component asks for, with a
JPEG fallback, at build time. A component's widest width is the most it serves; a source narrower than
that is served at its own width instead, never scaled up. Only the moving clips, already animated AVIF,
are served as they are, with a WebP of their first frame as the still.

- **Engravings.** `npm run engrave` renders the black and white bands behind the Home rows from colour
  sources, with the engraving filter from the Figma mockup (`scripts/engrave.ts`; the same input gives
  the same bytes). Each output's size and tone are in `scripts/engrave.config.ts`.
  `npm run engrave -- <text>` renders only the entries whose id contains the text.
- **Hero posters.** `npm run posters` bundles the hero's lab tools (`src/scripts/hero/lab.ts`) into a page of
  its own, opens it in headless Chrome, captures each layout's rest frame from the renderer and writes it
  to `src/assets/hero-live/` as AVIF at the widths in `compositions.ts` and once as WebP. The posters are
  transparent wherever the wall is bare, so they do not depend on the wall colour; run it again when the
  scene, the lettering or the look changes. `npm run posters -- --serve` only serves the lab page, whose
  `heroLab.measure` and `heroLab.trace` time the hero and check a seed's shadow. The outlines of the name
  in `src/scripts/hero/glyphs.ts` come from the site's own Imbue file by `python3 scripts/hero-glyphs.py`.
- **Work clips.** `npm run clips` cuts a short silent loop for a Work picture from a recording of the
  project (`scripts/clips.ts`, one entry per clip in `scripts/clips.config.ts`): 3 to 6 seconds, 12 to
  20 frames a second (each source frame once), at the largest size the picture is shown at (a print up
  to 832 px wide, no more than its recording has; an index thumbnail 192 x 128), as AV1 and as H.264 for
  browsers without AV1, each under 400 KB. The sources stay outside the repository, in `CLIP_SOURCES` (by
  default `~/Downloads/portfolio-site-reference/assets-build/sources/motion/<project>/`, where a
  `NOTES.txt` says where each came from); the outputs in `src/assets/clips/` are committed, so the build
  needs no ffmpeg. A loop either returns to its first frame by itself or plays forwards and back
  (`loop: "pingpong"`). When the Work picture is not a frame of the recording, `firstFrame: true` writes
  the first frame as `src/assets/clips/<id>.jpg` to be the Work picture, so the still and the clip begin
  as the same picture. Biome loops a year of seasons from the mockup's hover, Relight three lights
  travelling around a statue in the Relight app, Paperworld a fold captured from the live demo,
  Explorations the start of the orbit around the cherry tree.
- **Wall grain.** `npm run grain` renders `src/assets/grain.png`, a 192 px tile of translucent light and
  dark specks: the relief of a fine plaster lit from the upper right, like the wall in the hero. It lies
  over the wall colour on every page as `--grain` (`src/styles/tokens.css`), works on all three wall
  colours without a blend mode, and the same seed gives the same bytes.

## Performance budgets

`npm run budget` reads `dist/` after a build and fails if any page is over:

| What                                        | Budget             |
| ------------------------------------------- | ------------------ |
| Own JavaScript per page, gzipped            | 10 KB; Home 20 KB  |
| CSS per page, gzipped                       | 20 KB              |
| Home first load, 1440 by 900 px at 2x       | 350 KB transferred |
| Home first load, 390 by 844 px at 3x        | 200 KB transferred |
| Pictures per page, at each of those screens | 2 MB               |
| Any single picture file                     | 700 KB             |
| Any single clip file                        | 400 KB             |

Own JavaScript counts inline scripts and every module a page loads, following its imports; Google's
analytics script is not counted, the code that loads it is. Home is allowed more because it alone runs
the live hero. Home's first load is the gzipped HTML (CSS is inline), the preloaded fonts, the page's
modules, the hero's poster, the three row bands, which are on
the first screen at both sizes, and the pictures the CSS names (the wall grain). Each picture is the file the browser picks: the first source (for the
hero, preload link) whose media query matches the screen, its `sizes` slot width times the pixel ratio,
then the smallest candidate at least that wide, or the widest. A page's pictures are every distinct file
it can fetch at that screen, picked the same way: every `<picture>` and lone `<img>`, those inside
`<noscript>` and `<template>` included, the moving clips, the first file (AV1) of each Work clip and the
pictures its CSS names.
Art's large view, which fetches a larger file of a piece's srcset only once it is opened, is held to the
per-file cap alone. Pictures that CSS hides at
that width count too, so the figure is an upper bound. Work's clips load after the page is idle, so they
count toward no first load; each file is capped on its own. The script prints every measurement, so a change
in size shows up even when it stays within budget. The targets behind these numbers are Lighthouse 95 or
more on a throttled phone, accessibility 100 and no layout shift.

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`. It installs with `npm ci` on the Node version in
`.nvmrc`, runs `npm run verify`, checks that the key files exist in `dist/`, and publishes `dist/` to
GitHub Pages, which serves it at ximingluo.com. The custom domain is set in the repository's
Pages settings, and `public/CNAME` repeats it. Nothing is deployed if any step fails. `gh run watch`
follows a deploy, and the workflow can also be started by hand from the Actions tab.

Pages are built as one HTML file each (`about.html`), so GitHub Pages answers `/about` without a trailing
slash. Old addresses are small redirect pages from `src/content/redirects.ts`; the 404 page forwards
addresses from earlier versions of the site (`/portfolio/<id>`, `/creative`, trailing slashes), only ever
to a path on this site, and Home forwards the old `/?open=<id>`, `/?art` and `/?about` links.
