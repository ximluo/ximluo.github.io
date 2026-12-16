/* Shader sources are imported as strings; scripts/glsl.ts strips their comments at build time. */
declare module "*.glsl" {
  const source: string
  export default source
}

declare module "*.vert" {
  const source: string
  export default source
}

declare module "*.frag" {
  const source: string
  export default source
}
