import { reducedMotion } from "./page"
import { burst } from "./sprout"

/* The flower by the name becomes the next one when it, or the name, is pointed at, with a quarter turn in
   four steps, as a sprite would. */
for (const mark of document.querySelectorAll<HTMLElement>("[data-mark]")) {
  const flowers = [...mark.querySelectorAll("svg")]
  let shown = 0
  const target = mark.closest("a") ?? mark
  /* On Home it is no link, and a click bursts it. */
  if (target === mark)
    mark.addEventListener("click", () => {
      const flower = flowers[shown]
      if (flower) void burst(flower)
    })
  target.addEventListener("pointerenter", () => {
    if (flowers[shown]?.dataset["burst"] === "") return
    shown = (shown + 1) % flowers.length
    flowers.forEach((flower, index) => flower.toggleAttribute("data-shown", index === shown))
    if (reducedMotion.matches) return
    mark.animate(
      [
        { rotate: "-90deg", scale: 0.6 },
        { rotate: "0deg", scale: 1 },
      ],
      {
        duration: 280,
        easing: "steps(4)",
      },
    )
  })
}
