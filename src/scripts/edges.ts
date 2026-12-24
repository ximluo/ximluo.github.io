/** Past either end of a page the browser shows the root's colour, and an iPhone's Safari shows the body's behind
    its buttons. That is the page's own, or the sky's at the top of Home, and at the bottom the grass the page
    ends in, so that the picture carries on past the page. */
export function edgeColours(): void {
  const { documentElement: root, body } = document
  const top = document.querySelector("[data-garden='']") ? "#0a2f5c" : ""
  const set = () => {
    const left = root.scrollHeight - innerHeight - scrollY
    /* It is the grass's before the end is reached, or a strip of the page's would show under the meadow. */
    const colour = left < 40 || (left < 300 && scrollY > 40) ? "#0b3058" : scrollY < 40 ? top : ""
    root.style.backgroundColor = body.style.backgroundColor = colour
  }
  set()
  addEventListener("scroll", set, { passive: true })
  addEventListener("resize", set, { passive: true })
}
