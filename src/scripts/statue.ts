import albedo from "../assets/projects/relight/statue-albedo.webp?url"
import mask from "../assets/projects/relight/statue-mask.webp?url"
import normals from "../assets/projects/relight/statue-normals.webp?url"
import { reducedMotion } from "./page"

/* The statue on Relight's page, lit live from the maps the app made of the photograph. The light goes round by
   itself until a pointer or a finger takes it, and goes on from there when it is let go. */

const VERTEX = `#version 300 es
out vec2 uv;
void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;uv=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0,1);}`

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D albedo,normals,mask;
uniform vec2 lamp;
uniform float tall;
out vec4 result;
void main(){
  vec3 n=texture(normals,uv).rgb*2.-1.;
  n=normalize(vec3(-n.x,n.y,max(n.z,.05)));
  vec2 way=vec2(lamp.x-uv.x,(uv.y-lamp.y)*tall);
  float far=length(way);
  vec3 light=normalize(vec3(way*1.5,.62));
  float lit=max((dot(n,light)+.06)/1.06,0.)*1.28/(1.+far*far*.36);
  float shine=pow(max(dot(n,normalize(light+vec3(0,0,1))),0.),32.)*.14*lit;
  vec3 base=texture(albedo,uv).rgb;
  base=mix(vec3(dot(base,vec3(.3,.59,.11))),base,.72);
  base*=base;
  vec3 c=base*(vec3(1.,.97,.93)*lit*1.15+vec3(.05,.07,.13)*.5)+shine*.5;
  c=pow(c/(1.+c*.42),vec3(.5));
  result=vec4(mix(vec3(23.,24.,28.)/255.,c,texture(mask,uv).r),1);
}`

/** Draws the statue on a canvas with its light at a point, as a share of the picture. */
async function statue(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true })
  if (!gl) return
  const maps = Object.entries({ albedo, normals, mask })
  const images = await Promise.all(
    maps.map(async ([, url]) => {
      const image = new Image()
      image.src = url
      await image.decode()
      return image
    }),
  )
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type) as WebGLShader
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
  gl.useProgram(program)
  images.forEach((image, unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.uniform1i(gl.getUniformLocation(program, maps[unit]?.[0] ?? ""), unit)
  })
  const lamp = gl.getUniformLocation(program, "lamp")
  const tall = gl.getUniformLocation(program, "tall")
  return (x: number, y: number): void => {
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(lamp, x, y)
    gl.uniform1f(tall, canvas.height / canvas.width)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}

/** The middle of the light's way round, and how far it swings. */
const ROUND = { x: 0.5, y: 0.36, wide: 0.62, high: 0.34 }

export async function light(picture: HTMLElement): Promise<void> {
  const canvas = document.createElement("canvas")
  canvas.setAttribute("aria-hidden", "true")
  const draw = await statue(canvas)
  if (!draw) return
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;touch-action:pan-y"
  picture.style.position = "relative"
  picture.append(canvas)

  const lamp = { x: 0.2, y: 0.2 }
  let held: { x: number; y: number } | undefined
  let turn = 3.6
  let last = 0
  let seen = false
  let request = 0
  const tick = (time: number) => {
    const dt = last ? Math.min((time - last) / 1000, 0.05) : 0
    last = time
    const density = Math.min(devicePixelRatio, 2)
    const width = Math.round(picture.offsetWidth * density)
    const height = Math.round(picture.offsetHeight * density)
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height })
    if (!held) turn += dt * 0.7
    const goal = held ?? {
      x: ROUND.x + Math.cos(turn) * ROUND.wide,
      y: ROUND.y + Math.sin(turn) * ROUND.high,
    }
    const ease = Math.min(1, dt * (held ? 14 : 3))
    lamp.x += (goal.x - lamp.x) * ease
    lamp.y += (goal.y - lamp.y) * ease
    draw(lamp.x, lamp.y)
    /* With less motion asked for, it moves only while it is held. */
    request = seen && (held || !reducedMotion.matches) ? requestAnimationFrame(tick) : 0
  }
  const wake = () => {
    if (request) return
    last = 0
    request = requestAnimationFrame(tick)
  }
  for (const start of ["pointerdown", "pointermove"] as const)
    canvas.addEventListener(start, ({ clientX, clientY }) => {
      const box = canvas.getBoundingClientRect()
      held = { x: (clientX - box.left) / box.width, y: (clientY - box.top) / box.height }
      wake()
    })
  for (const end of ["pointerleave", "pointercancel"] as const)
    canvas.addEventListener(end, () => {
      if (held) turn = Math.atan2((held.y - ROUND.y) / ROUND.high, (held.x - ROUND.x) / ROUND.wide)
      held = undefined
    })
  new IntersectionObserver(([entry]) => {
    seen = entry?.isIntersecting ?? false
    if (seen) wake()
  }).observe(canvas)
}
