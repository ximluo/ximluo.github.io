/* A video poster is a plain link to the video. Pressed, it gives way to the player at the poster's size,
   so no code from the video host loads before someone asks for the video. */
for (const link of document.querySelectorAll<HTMLAnchorElement>("a[data-video]")) {
  link.addEventListener("click", (event) => {
    const { video, title } = link.dataset
    const poster = link.querySelector("img")
    const column = link.parentElement
    if (!video || !poster || !column) return
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return
    event.preventDefault()
    const size = poster.getBoundingClientRect()
    const player = document.createElement("iframe")
    player.className = "entry__player"
    player.src = video
    player.title = title ?? link.getAttribute("aria-label") ?? ""
    player.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen"
    player.allowFullscreen = true
    player.referrerPolicy = "strict-origin-when-cross-origin"
    player.style.width = `${(size.width / column.getBoundingClientRect().width) * 100}%`
    player.style.aspectRatio = `${size.width} / ${size.height}`
    link.replaceWith(player)
    player.focus()
  })
}
