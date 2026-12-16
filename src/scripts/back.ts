/* Back on a project page is a link to Work. A visitor who came from another page of this site in this tab
   goes back in history instead: to where they were, scrolled as they left it, with the page transition
   played in reverse. */
for (const link of document.querySelectorAll<HTMLAnchorElement>("a[data-back]")) {
  link.addEventListener("click", (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return
    if (!cameFromThisSite()) return
    event.preventDefault()
    history.back()
  })
}

/** Whether the previous entry in this tab's history is a page of this site. The Navigation API lists only
    this site's entries; without it, the referrer stands in. */
function cameFromThisSite(): boolean {
  if ("navigation" in window) return navigation.canGoBack
  return history.length > 1 && document.referrer.startsWith(`${location.origin}/`)
}
