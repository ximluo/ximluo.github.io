import type { ImageMetadata } from "astro"
import alive from "../assets/art/alive.jpg"
import ashen from "../assets/art/ashen.jpg"
import checkmate from "../assets/art/checkmate.jpg"
import crown from "../assets/art/crown.jpg"
import crystalline from "../assets/art/crystalline.jpg"
import pose from "../assets/art/pose.jpg"
import raptor from "../assets/art/raptor.jpg"
import silverSpoon from "../assets/art/silver-spoon.jpg"
import vortex from "../assets/art/vortex.jpg"

export interface Piece {
  title: string
  medium: string
  /** The size of a flat piece, in inches. */
  size?: string
  /** What it won at the Scholastic Art & Writing Awards. */
  award?: string
  image: ImageMetadata
  alt: string
}

/** The wall on Work, in order. To add a piece, put its picture in src/assets/art and add it here; the
    rows arrange themselves. */
export const pieces: readonly Piece[] = [
  {
    title: "Alive",
    medium: "Ink drawing",
    size: "14 × 17 in",
    award: "National Gold Medal",
    image: alive,
    alt: "Ink drawing of a sleeping figure among grasses, flowers, lizards and an owl.",
  },
  {
    title: "The Crowning",
    medium: "Digital painting",
    image: crown,
    alt: "Painting of a pale-haired figure with folded wings, a white bird on one shoulder, as two hands lower a crown.",
  },
  {
    title: "Pose",
    medium: "Charcoal",
    size: "20 × 25 in",
    award: "Silver Key",
    image: pose,
    alt: "Charcoal drawing of a tattooed figure seated among lilies, a hand reaching in from above.",
  },
  {
    title: "Silver Spoon",
    medium: "Charcoal",
    size: "20 × 25 in",
    award: "Silver Key",
    image: silverSpoon,
    alt: "Charcoal drawing of a porcelain doll with curly hair among silver candlesticks.",
  },
  {
    title: "Crystalline",
    medium: "Still life photography",
    award: "Silver Key",
    image: crystalline,
    alt: "Black and white photo of a crystal ball on a lit plinth, a band of light across it.",
  },
  {
    title: "Checkmate",
    medium: "Scratchboard engraving",
    size: "9 × 12 in",
    image: checkmate,
    alt: "Scratchboard engraving of a crowned king above three skulls, framed like a playing card.",
  },
  {
    title: "Raptor",
    medium: "Woodburn engraving",
    size: "16 × 24 in",
    image: raptor,
    alt: "Woodburned bird diving through an arch of roots toward mushrooms with eyes.",
  },
  {
    title: "Vortex",
    medium: "Sculpture, parabolas from de Casteljau’s algorithm",
    image: vortex,
    alt: "Four photos of string and wire sculptures whose straight threads trace parabolic curves.",
  },
  {
    title: "Ashen",
    medium: "Sculpture, toothpicks",
    image: ashen,
    alt: "A spiky sculpture of joined toothpicks casting a web of shadows on the wall.",
  },
]
