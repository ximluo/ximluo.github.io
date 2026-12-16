/* Pages of this site start downloading when a visit to them looks likely, so they open at once. Only
   documents are fetched, never prerendered. External links and mail links are left alone. */
type Connection = { saveData?: boolean }

export function prefetchPages(): void {
  const connection = (navigator as Navigator & { connection?: Connection }).connection
  if (connection?.saveData) return
  if (HTMLScriptElement.supports?.("speculationrules")) addSpeculationRules()
  else prefetchOnIntent()
}

/** The browser reads the rules and decides when to fetch: "moderate" is a short hover, or a press. */
function addSpeculationRules(): void {
  const rules = document.createElement("script")
  rules.type = "speculationrules"
  rules.textContent = JSON.stringify({
    prefetch: [
      {
        source: "document",
        where: { href_matches: "/*" },
        eagerness: "moderate",
      },
    ],
  })
  document.head.append(rules)
}

/** Elsewhere a prefetch link is added the first time the pointer, focus or a finger reaches a link. */
function prefetchOnIntent(): void {
  if (!document.createElement("link").relList.supports("prefetch")) return
  const done = new Set<string>([location.pathname])
  const onIntent = (event: Event) => {
    const link = event.target instanceof Element ? event.target.closest("a[href]") : null
    if (!(link instanceof HTMLAnchorElement)) return
    const url = new URL(link.href)
    if (url.origin !== location.origin || done.has(url.pathname)) return
    done.add(url.pathname)
    const prefetch = document.createElement("link")
    prefetch.rel = "prefetch"
    prefetch.href = url.pathname
    document.head.append(prefetch)
  }
  for (const type of ["pointerover", "focusin", "touchstart"])
    document.addEventListener(type, onIntent, { passive: true })
}
