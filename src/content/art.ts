import type { ImageMetadata } from "astro"
import alive from "../assets/art/alive.jpg"
import ashen from "../assets/art/ashen.jpg"
import checkmate from "../assets/art/checkmate.jpg"
import crystalline from "../assets/art/crystalline.jpg"
import pose from "../assets/art/pose.jpg"
import raptor from "../assets/art/raptor.jpg"
import silverSpoon from "../assets/art/silver-spoon.jpg"
import vortex from "../assets/art/vortex.jpg"

export interface Piece {
  title: string
  medium: string
  award?: string
  image: ImageMetadata
  alt: string
  /** How far the piece hangs off true, in degrees; positive turns it clockwise. */
  tilt: number
  /** Width as a share of its column, for a piece that hangs smaller than the rest. */
  scale?: number
}

const pieces = {
  alive: {
    title: "Alive",
    medium: "Ink drawing",
    award: "Scholastic National Gold Medal",
    image: alive,
    alt: "Ink drawing of a sleeping figure among grasses, flowers, lizards and an owl.",
    tilt: 0.36,
  },
  checkmate: {
    title: "Checkmate",
    medium: "Scratchboard engraving",
    image: checkmate,
    alt: "Scratchboard engraving of a crowned king above three skulls, framed like a playing card.",
    tilt: -0.53,
  },
  raptor: {
    title: "Raptor",
    medium: "Woodburn engraving",
    image: raptor,
    alt: "Woodburned bird diving through an arch of roots toward mushrooms with eyes.",
    tilt: 0.53,
    scale: 0.943,
  },
  silverSpoon: {
    title: "Silver Spoon",
    medium: "Charcoal",
    award: "Scholastic Silver Key",
    image: silverSpoon,
    alt: "Charcoal drawing of a porcelain doll with curly hair among silver candlesticks.",
    tilt: -0.39,
  },
  pose: {
    title: "Pose",
    medium: "Charcoal",
    award: "Scholastic Silver Key",
    image: pose,
    alt: "Charcoal drawing of a tattooed figure seated among lilies, a hand reaching in from above.",
    tilt: 0.58,
  },
  vortex: {
    title: "Vortex",
    medium: "Sculpture, parabolas from de Casteljau’s algorithm",
    image: vortex,
    alt: "Four photos of string and wire sculptures whose straight threads trace parabolic curves.",
    tilt: 0,
  },
  crystalline: {
    title: "Crystalline",
    medium: "Still life photography",
    award: "Scholastic Silver Key",
    image: crystalline,
    alt: "Black and white photo of a crystal ball on a lit plinth, a band of light across it.",
    tilt: 0,
  },
  ashen: {
    title: "Ashen",
    medium: "Sculpture, toothpicks",
    image: ashen,
    alt: "A spiky sculpture of joined toothpicks casting a web of shadows on the wall.",
    tilt: 0.63,
  },
} satisfies Record<string, Piece>

/** The wall's columns at each layout, top to bottom, as the frames hang them. */
export const wall: Record<"desktop" | "tablet" | "phone", readonly (readonly Piece[])[]> = {
  desktop: [
    [pieces.alive, pieces.pose],
    [pieces.checkmate, pieces.vortex],
    [pieces.raptor, pieces.crystalline],
    [pieces.silverSpoon, pieces.ashen],
  ],
  tablet: [
    [pieces.alive, pieces.silverSpoon],
    [pieces.checkmate, pieces.pose, pieces.crystalline],
    [pieces.raptor, pieces.vortex, pieces.ashen],
  ],
  phone: [
    [pieces.alive, pieces.silverSpoon, pieces.pose, pieces.crystalline],
    [pieces.checkmate, pieces.raptor, pieces.vortex, pieces.ashen],
  ],
}
