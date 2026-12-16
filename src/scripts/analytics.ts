import { afterLoadIdle } from "./page"

/* Google Analytics, loaded once the page is idle so it never delays the first paint. The two events keep
   the names and parameters of the previous site, so its reports continue. */
const MEASUREMENT_ID = "G-1QHSNH5G8L"
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"]

type Gtag = (...args: unknown[]) => void
type AnalyticsWindow = Window & { dataLayer?: unknown[]; gtag?: Gtag }
/* Global Privacy Control is not in TypeScript's DOM types yet. */
type PrivacyNavigator = Navigator & { globalPrivacyControl?: boolean }

/** Nothing is counted for a visitor who asks not to be tracked, by Do Not Track or Global Privacy
    Control, nor on a local server. */
export function startAnalytics(): void {
  const optedOut =
    navigator.doNotTrack === "1" || (navigator as PrivacyNavigator).globalPrivacyControl === true
  if (optedOut || LOCAL_HOSTS.includes(location.hostname)) return
  const page = window as AnalyticsWindow
  const dataLayer = (page.dataLayer ??= [])
  /* gtag.js reads only Arguments objects from the data layer, so this cannot take a rest parameter. */
  page.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments)
  }
  page.gtag("js", new Date())
  page.gtag("config", MEASUREMENT_ID)
  document.addEventListener("click", (event) => trackClick(event, page.gtag))
  afterLoadIdle(() => {
    const script = document.createElement("script")
    script.async = true
    script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`
    document.head.append(script)
  })
}

function trackClick(event: MouseEvent, gtag: Gtag | undefined): void {
  const link = event.target instanceof Element ? event.target.closest("a[href]") : null
  if (!gtag || !(link instanceof HTMLAnchorElement)) return
  const project = link.dataset["project"]
  if (project) {
    gtag("event", "project_card_click", {
      project_id: new URL(link.href).pathname.slice(1),
      project_name: project,
      ui_region: link.dataset["region"],
    })
  } else if (/^https?:/.test(link.getAttribute("href") ?? "")) {
    gtag("event", "external_link_click", {
      link_url: link.href,
      ui_region: link.closest("footer") ? "footer" : "page",
    })
  }
}
