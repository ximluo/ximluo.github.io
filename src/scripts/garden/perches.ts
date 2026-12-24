/** Where the butterfly may sit in each garden, in CSS pixels from the garden's top left corner. Each garden
    keeps its own list here; src/scripts/butterfly.ts reads them. */
export const gardenPerches = new Map<HTMLElement, readonly { x: number; y: number }[]>()
