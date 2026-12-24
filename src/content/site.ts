import type { Link } from "./types"

export const site = {
  name: "Ximing Luo",
  url: "https://ximingluo.com",
  statement: "Graphics, machine learning, and software.",
  description:
    "Ximing Luo builds GPU rendering and machine learning systems, and is a trained artist working in ink, scratchboard, woodburn engraving and charcoal.",
  email: "ximluo@upenn.edu",
  /** The page colour, repeated from tokens.css for the theme-color meta tag. */
  wall: "#f7fafc",
  /** What the picture shown with shared links (public/og.jpg) shows. */
  cardAlt: "Ximing Luo, over a blue cyanotype of a meadow with a white dandelion clock.",
} as const

export const contact: readonly Link[] = [
  { label: "Email", href: `mailto:${site.email}` },
  { label: "GitHub", href: "https://github.com/ximluo" },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/ximingluo/" },
]

export type Section = "work" | "about"

export const sections: readonly { id: Section; label: string; href: string }[] = [
  { id: "work", label: "Work", href: "/work" },
  { id: "about", label: "About", href: "/about" },
]
