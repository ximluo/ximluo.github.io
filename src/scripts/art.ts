import { reducedMotion } from "./page"

/* A piece on the wall opens large over the same wall; a click anywhere, Close or Esc hangs it back. With
   view transitions it grows from where it hangs and shrinks back, otherwise (and under reduced motion) the
   dialog fades. The large view first shows the file the wall already shows, scaled up, then swaps in the
   widest file of the same srcset once it is decoded, so nothing loads before a piece is opened. Without
   scripts the pieces simply hang. */

const viewer = document.querySelector<HTMLDialogElement>("[data-viewer]")
const piece = viewer?.querySelector("figure")
const title = viewer?.querySelector("[data-viewer-title]")
const medium = viewer?.querySelector("[data-viewer-medium]")

if (viewer && piece && title && medium) {
  const image = new Image()
  image.className = "viewer__image"
  piece.prepend(image)
  /** The piece that is open, or was last, as its button on the wall. */
  let opener: HTMLButtonElement | undefined

  /** Runs `change` as a view transition in which the piece moves between `wall`, its picture on the
      wall, and the dialog. The picture is hidden while the dialog shows it, so it is never in two places. */
  const move = (wall: HTMLElement, opening: boolean, change: () => void): void => {
    const morph = "startViewTransition" in document && !reducedMotion.matches
    viewer.toggleAttribute("data-fade", !morph)
    if (!morph) return change()
    if (opening) wall.style.viewTransitionName = "piece"
    const transition = document.startViewTransition(async () => {
      change()
      wall.style.viewTransitionName = opening ? "" : "piece"
      wall.style.visibility = opening ? "hidden" : ""
      if (opening) await image.decode().catch(() => undefined)
    })
    void transition.finished.then(() => wall.style.removeProperty("view-transition-name"))
  }

  /** Swaps in the widest file the piece's srcset offers for the large view's width, once decoded. */
  const sharpen = (wall: HTMLPictureElement, button: HTMLButtonElement): void => {
    const large = wall.cloneNode(true) as HTMLPictureElement
    const img = large.querySelector("img")
    if (!img) return
    img.loading = "eager"
    const sizes = `${Math.ceil(image.getBoundingClientRect().width)}px`
    for (const source of large.querySelectorAll("source")) source.sizes = sizes
    img.decode().then(
      () => {
        if (opener === button && viewer.open) image.src = img.currentSrc
      },
      () => undefined,
    )
  }

  const show = (button: HTMLButtonElement): void => {
    const wall = button.querySelector("picture")
    const thumb = wall?.querySelector("img")
    const caption = button.closest("figure")?.querySelector("figcaption")
    if (!wall || !thumb || !caption) return
    opener = button
    const width = Number(thumb.getAttribute("width"))
    const height = Number(thumb.getAttribute("height"))
    move(wall, true, () => {
      image.src = thumb.currentSrc
      image.alt = thumb.alt
      image.width = width
      image.height = height
      viewer.style.setProperty("--ratio", String(width / height))
      title.textContent = caption.querySelector(".piece__title")?.textContent ?? ""
      medium.textContent = caption.querySelector(".piece__medium")?.textContent ?? ""
      viewer.showModal()
      sharpen(wall, button)
    })
  }

  const hide = (): void => {
    const wall = opener?.querySelector("picture")
    if (wall && viewer.open) move(wall, false, () => viewer.close())
  }

  for (const wall of document.querySelectorAll(".piece__print")) {
    const button = document.createElement("button")
    button.type = "button"
    button.className = "piece__open"
    button.setAttribute("aria-haspopup", "dialog")
    wall.replaceWith(button)
    button.append(wall)
    button.addEventListener("click", () => show(button))
  }

  viewer.addEventListener("click", hide)
  viewer.addEventListener("cancel", (event) => {
    if (!event.cancelable) return
    event.preventDefault()
    hide()
  })
  /* However the dialog closed, the picture hangs on the wall again and has the focus back. */
  viewer.addEventListener("close", () => {
    opener?.querySelector("picture")?.style.removeProperty("visibility")
    opener?.focus({ preventScroll: true })
  })
}
