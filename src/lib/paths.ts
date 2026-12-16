/** A page's address without the .html the static build gives it: /work.html is /work, /index.html is /. */
export const pagePath = (url: URL): string =>
  url.pathname.replace(/\.html$/, "").replace(/\/index$/, "/") || "/"

/** The view-transition-name of a project's picture, the same on Work and on the project's page, so
    navigating between them morphs one into the other. */
export const pictureTransition = (id: string): string => `project-${id}`
