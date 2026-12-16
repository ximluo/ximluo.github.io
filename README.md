# ximingluo.com

Ximing Luo's portfolio: a dandelion hero on Home, a Work page of engraved prints that turn to colour on
hover, a page per project, About and Art. It is a static site built with [Astro](https://astro.build),
TypeScript in strict mode and hand-written CSS. Every page is plain HTML that reads with JavaScript off; a
few small scripts add the hero's motion, the Work index, the moving pictures, copying the email address,
prefetching and analytics, and page transitions are CSS. Live at [ximingluo.com](https://ximingluo.com).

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
| `npm run engrave` | Renders the black and white engravings (see Pictures below)                     |
| `npm run grade`   | Grades a hero render to the mockup's colour (see Pictures below)                |

Run `npm run verify` before pushing. It stops at the first step that fails.

## How it is put together

```
src/
  content/      Everything the pages say, as typed data: site.ts (name, contact, Home rows), work.ts (the
                Work prints and index lines, whose order the Next links follow), projects.ts (project
                pages), explorations.ts, about.ts, art.ts, redirects.ts (old addresses), types.ts
  pages/        One file per route: index, work, about, art, explorations, 404, and [project].astro, which
                builds a page for each entry in projects.ts
  layouts/      Base.astro (head, header, footer, the shared script) and Project.astro (the project column)
  components/   Hero, HomeRow, Print, WorkIndex, Figure, Facts, Header, Footer, Next and the rest. Media.astro
                writes every <picture>: AVIF and WebP at several widths, with fixed dimensions, and a
                moving picture as its still with the clip held back
  lib/          Build-time helpers: pictures.ts (srcsets through astro:assets), hero.ts (the hero renders
                and head geometry), seeds.ts (seed sprites), paths.ts, youtube.ts
  scripts/      Browser modules, each loaded only by the page that uses it:
                  site.ts        every page: copy-email.ts, prefetch.ts, analytics.ts
                  hero.ts        Home: the blow, loading the blown render
                  seeds.ts       Home: the loose seeds and their animation loop
                  work.ts        Work: colour pictures fetched when idle, the iPad index cycle
                  motion.ts      pages with a moving picture: lays each clip over its still
                  video.ts       Explorations: swaps a video poster for the player when pressed
                  page.ts        shared: run after load when idle, reduced motion
  styles/       tokens.css (colours, type, spacing, timings), base.css, transitions.css
  assets/       Source pictures, optimised at build time. Engravings and graded hero renders are
                committed, so the build does not make them
scripts/        Build tools, run with plain `node` (Node strips the TypeScript types): engrave.ts and
                engrave.config.ts, grade.ts, budget.ts, check-links.ts, dist.ts (shared by the last two)
public/         Served as they are: CNAME, icons, the web manifest, robots.txt, og.jpg, echoes.pdf
```

`echoes.pdf` stays at the site root on purpose; its address is printed in places.

### Behaviour

Each behaviour is an addition to a page that already works without it.

- **Home hero.** The name render loads with the page. The blown render sits in a `<template>` element
  and the seed sprites in a data attribute; `hero.ts` fetches them only after the page has loaded and is
  idle. A mouse moving through the hero pushes the loose seeds and shakes a few off the head. The head is
  a button ("Blow the dandelion"): a click, tap or Enter blows it bare and it grows back in about 5.5
  seconds. `seeds.ts` runs one `requestAnimationFrame` loop that changes only `transform` and `opacity`,
  and stops when no seed is in the air, when the hero is scrolled away and when the tab is hidden. A blow
  that is scrolled away or hidden ends at once: its seeds leave the air and the head is whole again. With
  reduced motion nothing moves by itself, the button only fades to the blown render and back, and only
  the blown render is fetched; the sprites follow if motion is allowed again.
- **Work.** The colour pictures are written inside `<noscript>`, so without JavaScript the browser shows
  them as before. With JavaScript, `work.ts` puts them in the page once it is idle on a screen that can
  hover (or sooner, at the first pointer movement there), so they are ready before anyone hovers. A touch
  never shows them, so on a touch screen only keyboard focus fetches them. A print without a colour
  picture in `work.ts` (Relight) stays an engraving and fetches nothing. Between 600 and 1023 px the
  index moves to the next line every 3 seconds, and pauses off screen, in a hidden tab, under reduced
  motion and while a line has the pointer or focus.
- **Moving pictures.** A clip (an animated AVIF, on the Biome Simulator page) opens as its still, a WebP
  of its first frame. Once the page has loaded, `motion.ts` fetches each clip as its picture comes within
  half a screen and lays it over the still when its first frame is decoded. Under reduced motion the
  still stays. Without JavaScript the clip is read from a `<noscript>` over the still.
- **Page transitions.** Cross-document view transitions, declared in `transitions.css`: a 160 ms
  crossfade, the header name and nav held in place (the name slides between the 72 px and 40 px
  margins), the section underline sliding to its new item, and a Work picture growing into its project's
  hero. Each project picture carries `view-transition-name: project-<id>`; on Work an index line's
  picture only carries it while it shows. Reduced motion turns transitions off.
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
2. Add a `print("<id>", "<file>", { local, global })` line to `scripts/engrave.config.ts` and run
   `npm run engrave -- <id>`. It writes `src/assets/work/<id>.ink.png`; commit it. Higher `local` brings
   out fine detail, higher `global` follows the picture's overall light and dark.
3. Add the Work entry to `src/content/work.ts`, under `prints` or `index`, with `id: "<id>"`, the title,
   the one-line description, both pictures and the alt text.
4. Add the page to `src/content/projects.ts`, with the same `id`; it is the page's address. The Next link
   at the foot of each page leads to the following page in Work's order, the prints and then the index
   lines, and the build stops if Work names an id that has no page.
5. Run `npm run verify`. The link check fails if a page or picture is missing.

An address that no longer has a page goes in `src/content/redirects.ts`, with where it should now lead.

## Pictures

Astro turns every picture in `src/assets` into AVIF and WebP at the widths each component asks for, with a
JPEG fallback, at build time. A component's widest width is the most it serves; a source narrower than
that is served at its own width instead, never scaled up. Only the moving clips, already animated AVIF,
are served as they are, with a WebP of their first frame as the still.

- **Engravings.** `npm run engrave` renders the black and white prints of Work and the bands behind the
  Home rows from the colour sources, with the engraving filter from the Figma mockup (`scripts/engrave.ts`;
  the same input gives the same bytes). Each output's size and tone are in `scripts/engrave.config.ts`,
  and a `crop`, a rectangle of the source in its pixels, when a print shows only part of its picture.
  `npm run engrave -- <text>` renders only the entries whose id contains the text.
- **Hero grade.** The hero renders come from a Blender scene that is not in this repository.
  `npm run grade -- <wide|tablet|phone> <raw render> src/assets/hero/<layout>-<state>.jpg` gives a raw
  render the mockup's colour grade and reports whether its edges match the page background of that
  layout; it fails if they are more than 2 levels apart. There are three layouts (wide 3200 x 2000,
  tablet 1668 x 2223, phone 780 x 1688) and two states (`name`, `blown`).
- **Hero geometry and seeds.** `src/assets/hero/geometry.json` gives the head's centre and radius in each
  render, which place the button and the seeds. `src/assets/seeds/` holds the twelve loose seed sprites and
  `seeds.json` their sizes, pivots and scale. Both come from the same Blender scene; regenerate them
  whenever the hero is re-rendered.

## Performance budgets

`npm run budget` reads `dist/` after a build and fails if any page is over:

| What                                        | Budget             |
| ------------------------------------------- | ------------------ |
| Own JavaScript per page, gzipped            | 10 KB              |
| CSS per page, gzipped                       | 20 KB              |
| Home first load, 1440 px wide at 2x         | 450 KB transferred |
| Home first load, 390 px wide at 3x          | 450 KB transferred |
| Pictures per page, at each of those screens | 2 MB               |
| Any single picture file                     | 700 KB             |

Own JavaScript counts inline scripts and every module a page loads, following its imports; Google's
analytics script is not counted, the code that loads it is. Home's first load is the gzipped HTML (CSS is
inline), the preloaded fonts, the page's modules, the hero picture and the three row bands, which are on
the first screen at both sizes. Each picture is the file the browser picks: the first source (for the
hero, preload link) whose media query matches the width, its `sizes` slot width times the pixel ratio,
then the smallest candidate at least that wide, or the widest. A page's pictures are every distinct file
it can fetch at that screen, picked the same way: every `<picture>` and lone `<img>`, those inside
`<noscript>` and `<template>` included, the moving clips and the seed sprites. Pictures that CSS hides at
that width count too, so the figure is an upper bound. The script prints every measurement, so a change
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
