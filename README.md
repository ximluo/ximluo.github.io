# ximingluo.com

My portfolio, built with [Astro](https://astro.build) and TypeScript.

The garden on the home page is painted live in WebGL2. Click the dandelion, the grass or the sun. The code is in
`src/scripts/garden`.

## Run it

Needs Node 22.23.4 or newer.

```
npm ci
npm run dev
```

`npm run verify` lints, builds, and checks page sizes and links. Pushing to `main` runs it again and deploys to
GitHub Pages.

## Add a project

1. Put the pictures in `src/assets/work` and `src/assets/projects/<id>`.
2. Add the project to `src/content/work.ts` and its page to `src/content/projects.ts`, with the same id.
3. Start the dev server and use `scripts/repaint.ts` to make the painted thumbnail. Save it as
   `src/assets/painted/<id>.jpg`.

If a page's address changes, add the old one to `src/content/redirects.ts`.

`npm run clips` cuts the thumbnail videos. It needs ffmpeg and the original recordings, which aren't in this
repo.

The typeface is [Redaction](https://www.redaction.us), under the Open Font License.
