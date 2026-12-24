/** A page's address without the .html the static build gives it: /work.html is /work, /index.html is /. */
export const pagePath = (url: URL): string =>
  url.pathname.replace(/\.html$/, "").replace(/\/index$/, "/") || "/"
