/* Shared by the page scripts: when deferred work may start, and whether the visitor wants motion. */

/** Runs `task` once the page has loaded and the main thread is idle, so deferred downloads never
    compete with the first paint. Browsers without requestIdleCallback wait a short moment instead. */
export function afterLoadIdle(task: () => void, timeout = 2000): void {
  const schedule = () => {
    if (typeof requestIdleCallback === "function") requestIdleCallback(() => task(), { timeout })
    else window.setTimeout(task, 200)
  }
  if (document.readyState === "complete") schedule()
  else addEventListener("load", schedule, { once: true })
}

/** Whether the visitor asked for less motion. Read it live: the setting can change while a page is open. */
export const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)")
