import { sprout } from "./sprout"

const COPIED_FOR = 1200

/** Clicking Email copies the address and says so for a moment. The link keeps its mailto: address,
    so without the clipboard, or when copying is refused, it opens the mail app as it always would. */
export function copyEmailOnClick(): void {
  const link = document.querySelector<HTMLAnchorElement>('footer a[href^="mailto:"]')
  const status = document.querySelector<HTMLElement>("[data-copy-status]")
  if (!link || !status || !navigator.clipboard) return
  const label = link.textContent
  const address = decodeURIComponent(link.href.slice("mailto:".length))
  let restore = 0

  link.addEventListener("click", (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return
    event.preventDefault()
    navigator.clipboard.writeText(address).then(
      () => {
        /* "Copied" is wider than "Email": the link keeps its width and the word runs into the gap,
           so the links beside it stay where they are. */
        if (!restore) link.style.width = `${link.getBoundingClientRect().width}px`
        link.textContent = "Copied"
        status.textContent = "Copied"
        const box = link.getBoundingClientRect()
        sprout(box.left + scrollX + box.width / 2, box.top + scrollY - 2)
        clearTimeout(restore)
        restore = window.setTimeout(() => {
          link.textContent = label
          link.style.width = ""
          status.textContent = ""
          restore = 0
        }, COPIED_FOR)
      },
      () => location.assign(link.href),
    )
  })
}
