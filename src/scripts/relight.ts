import { afterLoadIdle } from "./page"

/* The statue is lit once the page has loaded; until then, and without WebGL, its picture shows. */
const picture = document.querySelector<HTMLElement>("[data-lit]")
if (picture) afterLoadIdle(() => void import("./statue").then(({ light }) => light(picture)))
