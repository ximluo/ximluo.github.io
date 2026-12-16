import type { ImageMetadata } from "astro"
import type { Link } from "./types"
import bandWork from "../assets/home/band-work.png"
import bandWorkTablet from "../assets/home/band-work.tablet.png"
import bandWorkPhone from "../assets/home/band-work.phone.png"
import bandAbout from "../assets/home/band-about.png"
import bandAboutTablet from "../assets/home/band-about.tablet.png"
import bandAboutPhone from "../assets/home/band-about.phone.png"
import bandArt from "../assets/home/band-art.png"
import bandArtTablet from "../assets/home/band-art.tablet.png"
import bandArtPhone from "../assets/home/band-art.phone.png"

export const site = {
  name: "Ximing Luo",
  url: "https://ximingluo.com",
  statement: "Graphics, machine learning, and software.",
  description:
    "Ximing Luo builds GPU rendering and machine learning systems, and is a trained artist working in ink, scratchboard, woodburn engraving and charcoal.",
  email: "ximluo@upenn.edu",
  /* The wall colour of each layout, repeated from tokens.css for the theme-color meta tags. */
  wall: { phone: "#e8e6e4", tablet: "#e9e6e4", desktop: "#e6e3e2" },
} as const

export const contact: readonly Link[] = [
  { label: "Email", href: `mailto:${site.email}` },
  { label: "GitHub", href: "https://github.com/ximluo" },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/ximingluo/" },
]

export type Section = "work" | "about" | "art"

export const sections: readonly { id: Section; label: string; href: string }[] = [
  { id: "work", label: "Work", href: "/work" },
  { id: "about", label: "About", href: "/about" },
  { id: "art", label: "Art", href: "/art" },
]

/** The engraved band behind each Home row, cut separately for each layout. */
export interface Band {
  desktop: ImageMetadata
  tablet: ImageMetadata
  phone: ImageMetadata
}

export const bands: Record<Section, Band> = {
  work: { desktop: bandWork, tablet: bandWorkTablet, phone: bandWorkPhone },
  about: { desktop: bandAbout, tablet: bandAboutTablet, phone: bandAboutPhone },
  art: { desktop: bandArt, tablet: bandArtTablet, phone: bandArtPhone },
}
