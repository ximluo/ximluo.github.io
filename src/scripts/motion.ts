import { afterLoadIdle } from "./page"

/* Moving pictures open on their stills (src/components/Media.astro); a clip weighs many times more and
   would hold up the page's largest paint. Once the page has loaded, each clip downloads as its picture
   comes within half a screen, and shows only when its first frame is decoded, so the still never blinks
   out. Under reduced motion the clip's source does not apply and its picture is the still again, which
   is already downloaded. */

const NEAR = "50% 0px"

/** Lays a picture's clip over its still, from the markup its noscript holds. */
function play(figure: Element): void {
  const holder = figure.querySelector("noscript")
  const template = document.createElement("template")
  template.innerHTML = holder?.textContent ?? ""
  const clip = template.content.querySelector("picture")
  const img = clip?.querySelector("img")
  if (!holder || !clip || !img) return
  img.loading = "eager"
  clip.style.opacity = "0"
  holder.replaceWith(clip)
  img.decode().then(
    () => clip.style.removeProperty("opacity"),
    () => clip.remove(),
  )
}

const figures = document.querySelectorAll("[data-motion]")
if (figures.length > 0)
  afterLoadIdle(() => {
    const near = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue
          near.unobserve(target)
          play(target)
        }
      },
      { rootMargin: NEAR },
    )
    for (const figure of figures) near.observe(figure)
  })
