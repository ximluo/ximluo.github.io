import { mulberry, noise } from "./random"
import { STRIDE } from "./strokes"

/* Draws the garden with WebGL2 in three steps. Strokes go into a colour texture and a relief texture, each as
   thick as its own paint; the picture is then printed, and lit across that relief, so only thick paint
   catches the light; and the dandelion's hairs are drawn over it at the screen's own resolution. */

/* What grows turns about its root, whole: with slow gusts that cross from right to left, and with the air the
   pointer moves, which it springs back from. The rest is sky, which the pointer smears a little and which
   slides back. */
const STROKE_VERTEX = `#version 300 es
layout(location=0) in vec2 corner;
layout(location=1) in vec4 place;
layout(location=2) in vec4 shape;
layout(location=3) in vec3 colour;
layout(location=4) in vec3 root;
layout(location=5) in vec4 finish;
uniform float half_, clock, wind;
uniform vec2 lights;
uniform vec2 view;
uniform sampler2D bends;
out vec2 uv;
flat out vec3 paint;
flat out vec4 manner;
flat out float grain, breadth, moonlit;
void main(){
  float age=clamp((clock-root.z)/1.7,0.,1.);
  float grown=1.-pow(1.-age,3.)*cos(age*7.);
  vec2 at=root.xy+(place.xy-root.xy)*grown;
  at.y+=root.z<-250.?lights.y:root.z<-150.?lights.x:0.;
  float angle=place.z;
  float t=clock*wind;
  if(shape.w>0.){
    float gust=sin(root.x*2.6+t*.9)*.6+sin(root.x*6.1+root.y*4.+t*1.7)*.3+sin(root.x*13.+t*2.9)*.1;
    float lean=(gust*.06-.03)*wind+texture(bends,vec2(root.x/half_*.5+.5,(root.y-.08-view.x)/view.y)).r;
    float c=cos(lean),s=sin(lean);
    vec2 arm=at-root.xy;
    at=root.xy+vec2(arm.x*c-arm.y*s,arm.x*s+arm.y*c);
    angle+=lean;
  }else if(root.z>-150.){
    float stir=sin(place.x*2.1+place.y*5.+t*.7)*.6+sin(place.x*5.3-place.y*3.+t*1.3)*.4;
    angle+=stir*.05*wind;
    at+=vec2(cos(angle),sin(angle))*stir*.008*wind;
    vec2 push=texture(bends,vec2(place.x/half_*.5+.5,(place.y-view.x)/view.y)).rg;
    at+=push*.07;
    angle+=dot(push,vec2(-sin(angle),cos(angle)))*1.1;
  }
  vec2 along=vec2(cos(angle),sin(angle)),across=vec2(-along.y,along.x);
  float s=corner.x*2.-1.;
  vec2 p=at+(along*s*.5*place.w+across*(corner.y*.5*shape.x+shape.y*place.w*(1.-s*s)))*max(grown,0.);
  uv=corner;
  paint=colour;
  manner=finish;
  grain=shape.z;
  moonlit=step(root.z,-250.);
  breadth=shape.x*18.;
  gl_Position=vec4(p.x/half_,1.-2.*(p.y-view.x)/view.y,0,1);
}`

/* `outline` is half the width of each FORM (strokes.ts) at a point along the stroke. A petal has a narrow claw,
   is widest past its middle and a little uneven at its end; it is thin in its middle and curls at its rim,
   which holds back more light. A brush runs dry at its end, and the softer it is the less of it is seen.
   Which strokes are the moon's goes along with the relief, so night can leave exactly those alone. */
const STROKE_FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
flat in vec3 paint;
flat in vec4 manner;
flat in float grain, breadth, moonlit;
uniform sampler2D bristles;
layout(location=0) out vec4 colour;
layout(location=1) out vec4 relief;
float outline(int form,float t,float hair){
  if(form==1){
    float end=clamp((t+(hair-.5)*.05-.66)/.34,0.,1.);
    return mix(.16,1.,smoothstep(0.,.66,t))*sqrt(max(1.-end*end,0.))*(.96+hair*.08);
  }
  if(form==2) return pow(1.-t,.75)*smoothstep(0.,.03,t);
  if(form==3) return pow(sin(3.14159*pow(t,.82)),.9);
  return 1.-.35*t;
}
void main(){
  int form=int(manner.x+.5);
  float soft=manner.y;
  float b=texture(bristles,vec2(uv.x*.22+grain*3.7,uv.y*clamp(breadth,.1,.42)+grain*9.1)).r;
  float a,side=abs(uv.y);
  if(form==0){
    a=1.-smoothstep(mix(.62+b*.2,0.,soft),mix(.8+b*.2,1.,soft),side);
    a*=smoothstep(0.,mix(.07,.5,soft),uv.x-(1.-b)*.09*(1.-soft));
    a*=smoothstep(0.,mix(.13,.5,soft),1.-uv.x-(1.-b)*.34*(1.-soft));
  }else{
    float fine=max(fwidth(uv.y),1e-4);
    float room=form==4?1.-length(vec2(uv.x*2.-1.,uv.y)):outline(form,uv.x,b)-side;
    a=smoothstep(-fine*.5,max(fine,soft),room);
    float ends=max(fwidth(uv.x),1e-4);
    if(form==5) a*=clamp(uv.x/ends,0.,1.)*clamp((1.-uv.x)/ends,0.,1.);
  }
  a*=manner.w;
  float tone=mix(paint.r,paint.g,uv.x)*(1.+(b-.5)*paint.b);
  if(form==1) tone*=.93+.12*smoothstep(.45,.95,side);
  colour=vec4(vec3(tone),1.)*a;
  float ridge=smoothstep(.3,.85,side)*.35;
  relief=vec4((b*.75+ridge)*manner.z,moonlit,0,1)*a;
}`

const COVER_VERTEX = `#version 300 es
out vec2 uv;
void main(){
  vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;
  uv=p;
  gl_Position=vec4(p*2.-1.,0,1);
}`

/* How the picture ends where it meets the page: in an ordered screen, square grains dropped in a fixed order as
   it thins. `edge` is the size of a grain and how far it takes to thin out at the top and at the bottom, in the
   buffer's pixels. `density` is how much of the picture is left at a point, 1 inside it and 0 on the page, and
   `cover` whether there is any at a pixel and where to read it. */
const EDGE = `
uniform vec3 edge;
float hash(vec2 p){
  uvec2 q=uvec2(ivec2(p)+4096)*uvec2(1597334677u,3812015801u);
  uint n=(q.x^q.y)*1597334677u;
  n^=n>>15;n*=2246822519u;n^=n>>13;
  return float(n>>8)/16777216.;
}
float density(vec2 at,vec2 size){
  float whole=9.;
  if(edge.y>0.) whole=min(whole,(size.y-at.y)/edge.y);
  if(edge.z>0.) whole=min(whole,at.y/edge.z);
  if(whole>1.6) return 1.;
  float d=clamp(whole/1.12,0.,1.);
  return d*d*(3.-2.*d);
}
float bayer(vec2 cell){
  ivec2 c=ivec2(cell)&7;
  int v=0;
  for(int i=0;i<3;i++){
    int x=(c.x>>i)&1,y=(c.y>>i)&1;
    v|=((x^y)<<(5-2*i))|(y<<(4-2*i));
  }
  return (float(v)+.5)/64.;
}
float cover(vec2 px,vec2 size,out vec2 from){
  from=px;
  float d=density(px,size);
  if(d>=.999) return 1.;
  if(d<=.001) return 0.;
  vec2 cell=floor(px/edge.x);
  from=(cell+.5)*edge.x;
  return step(bayer(cell),density(from,size));
}`

/* `prussian` is paper coated with iron salts and left in the sun, from the deepest blue to bare white. Grain
   shows in its middle tones, and hardly in the darks and the whites. At night it is printed darker, all but
   the moon's own strokes. Around the horizon the mist lies in banks, each no paler than the next ink, and the
   sky is darker behind the dandelion (`head`), whose hairs are white; the sun and what is pale are left alone. */
const LIGHT_FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D colours,reliefs;
uniform vec2 size;
uniform vec3 moon;
uniform float inks;
uniform vec2 view;
uniform vec3 head;
out vec4 result;
${EDGE}
float lump(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
vec3 prussian(float t){
  vec3 c=mix(vec3(.012,.07,.185),vec3(.024,.165,.372),smoothstep(0.,.2,t));
  c=mix(c,vec3(.115,.36,.6),smoothstep(.16,.42,t));
  c=mix(c,vec3(.43,.65,.81),smoothstep(.38,.64,t));
  c=mix(c,vec3(.8,.9,.95),smoothstep(.6,.84,t));
  return mix(c,vec3(.965,.985,.99),smoothstep(.8,1.,t));
}
void main(){
  vec2 from;
  float left=cover(gl_FragCoord.xy,size,from);
  if(left<=0.){result=vec4(0);return;}
  vec2 cell=floor(gl_FragCoord.xy/edge.x);
  if(inks>0.) from=(cell+.5)*edge.x;
  vec2 at=from/size;
  vec2 px=1./vec2(textureSize(reliefs,0));
  float l=texture(reliefs,at-vec2(px.x,0)).r,r=texture(reliefs,at+vec2(px.x,0)).r;
  float d=texture(reliefs,at-vec2(0,px.y)).r,u=texture(reliefs,at+vec2(0,px.y)).r;
  float light=dot(vec2(r-l,u-d),normalize(vec2(-.7,.72)));
  vec4 painted=texture(colours,at);
  vec3 c=painted.rgb;
  if(painted.a>0.){
    float tone=c.r/painted.a;
    tone=tone*(1.-light*.5)+max(-light,0.)*.1;
    float grain=hash(gl_FragCoord.xy)-.5+(hash(floor(gl_FragCoord.xy/2.)+9.)-.5)*.6;
    tone+=grain*(.012+.05*tone*(1.-tone));
    if(inks>0.){
      tone=clamp((c.r/painted.a-.15)/.8,0.,1.)*inks;
      if(head.z>0.){
        vec2 place=vec2(from.x-size.x*.5,size.y-from.y)/size.y*view.y+vec2(0,view.x);
        float dim=1.-smoothstep(2.1,2.7,tone);
        float low=smoothstep(.4,.58,place.y)*(1.-smoothstep(.7,.86,place.y))*dim;
        float bank=lump(place*vec2(3.2,17.)+vec2(7.,place.x*1.5))*.6+lump(place*vec2(8.5,40.)+31.)*.4-.5;
        tone=bank>0.?min(tone+bank*low*.93,max(floor(tone)+.98,tone)):max(tone+bank*low*1.7,0.);
        tone*=1.-dim*.5*smoothstep(1.5,.35,length((place-head.xy)/head.z));
      }
      tone=mix(.115,1.,min(floor(tone)+step(bayer(cell+3.),fract(tone)),inks)/inks);
    }
    vec3 print=prussian(clamp(tone,0.,1.));
    vec3 dark=mix(print*vec3(.3,.4,.52),vec3(.93,.965,.975),step(.5,texture(reliefs,at).g));
    c=mix(print,dark,moon.z)*painted.a;
  }
  result=vec4(c,painted.a)*left;
}`

/* A strength over one marks a firefly, and what is over is its glow. The faintest hairs are strengthened the
   most, so that the far side of the head shows against the mist. */
const LINE_VERTEX = `#version 300 es
layout(location=0) in vec2 corner;
layout(location=1) in vec4 ends;
layout(location=2) in vec3 look;
uniform vec2 size,view;
uniform float half_;
out float off;
flat out float reach,strength,fire,tone;
void main(){
  float unit=size.y/view.y;
  vec2 a=ends.xy*unit,b=ends.zw*unit;
  vec2 along=normalize(b-a+vec2(1e-5,0)),across=vec2(-along.y,along.x);
  fire=step(1.,look.y);
  float width=look.x*unit;
  float drawn=max(width,1.1);
  strength=(look.y-fire)*min(width/drawn,1.);
  if(fire<=0.) strength=pow(strength,.55);
  tone=mix(look.z,1.,.27);
  reach=drawn*.5;
  off=corner.y*(reach+1.);
  vec2 p=mix(a,b,corner.x)+across*off;
  gl_Position=vec4(p.x/(half_*unit),1.-2.*(p.y-view.x*unit)/size.y,0,1);
}`

const LINE_FRAGMENT = `#version 300 es
precision highp float;
in float off;
flat in float reach,strength,fire,tone;
uniform vec2 size;
out vec4 result;
${EDGE}
void main(){
  vec2 from;
  float a=clamp(reach+.5-abs(off),0.,1.)*strength*cover(gl_FragCoord.xy,size,from);
  vec3 hair=mix(vec3(.2,.45,.68),vec3(.965,.985,.99),tone);
  result=vec4(mix(hair,vec3(.8,.93,1.),fire)*a,a);
}`

/** Numbers per line: its two ends, its width (all in hero heights), its strength, and its tone, 0 for the
    blue of what is in the shade and 1 for white. */
export const LINE_STRIDE = 7
export const BENDS = { width: 96, height: 32 } as const

export interface Fit {
  width: number
  height: number
  half: number
  top: number
  span: number
  /** The size of the grains its edges break into, in the buffer's pixels. */
  grain: number
  /** How far it takes to thin out at its top and at its bottom, in the buffer's pixels. */
  fade: readonly [number, number]
  /** The strokes' resolution as a share of the buffer's. */
  detail: number
}

export interface Renderer {
  /** Fits a drawing buffer that shows the picture from `top` down over `span`, and `half` either side. */
  resize(fit: Fit): void
  /** Replaces the strokes of a layer; layers are painted in order. */
  setLayer(layer: number, strokes: Float32Array): void
  /** Repaints the strokes at a moment: how far flowers have grown, and where the wind is, 0 for still
      air. `lights` is how far down the sun and the moon are from where their strokes were laid. */
  paint(clock: number, wind: number, lights?: readonly [number, number]): void
  /** How far the air has pushed things, across and down, on a grid of BENDS: plants bend by the first, in
      radians, and the sky is smeared by both. */
  setBends(bends: Float32Array): void
  /** Shows the painting, lit, under `count` lines. `moon` is where the moon stands and how far night has
      fallen, 0 to 1. `head` is where the
      dandelion's head is and its radius, 0 for a picture without a horizon. */
  show(
    lines: Float32Array,
    count: number,
    moon: readonly [number, number, number],
    head?: readonly [number, number, number],
  ): void
}

/** `clear` leaves what is not painted see-through; `inks` prints the whole picture in the grain it ends in, in that
    many steps from the deepest blue to white. */
export function createRenderer(
  gl: WebGL2RenderingContext,
  { clear = false, inks = 0 }: { clear?: boolean; inks?: number } = {},
): Renderer {
  const program = (vertex: string, fragment: string) => {
    const made = gl.createProgram()
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type) as WebGLShader
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(made, shader)
    }
    gl.linkProgram(made)
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) {
      const logs = gl.getAttachedShaders(made)?.map((shader) => gl.getShaderInfoLog(shader))
      throw new Error([gl.getProgramInfoLog(made), ...(logs ?? [])].join("\n"))
    }
    return { made, at: (name: string) => gl.getUniformLocation(made, name) }
  }
  const strokes = program(STROKE_VERTEX, STROKE_FRAGMENT)
  const light = program(COVER_VERTEX, LIGHT_FRAGMENT)
  const line = program(LINE_VERTEX, LINE_FRAGMENT)

  const texture = (unit: number, filter: number, wrap: number) => {
    const made = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, made)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
    return made
  }

  /* A brush's hairs: streaks, long the way the stroke runs and fine across it. */
  texture(0, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT)
  const side = 256
  const hairs = new Uint8Array(side * side)
  const random = mulberry(11)
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const wrapX = Math.min(x, side - x)
      const streak = noise(wrapX * 0.03, y * 0.45) * 0.6 + noise(wrapX * 0.09 + 50, y * 0.95) * 0.4
      hairs[y * side + x] = Math.min(
        255,
        Math.max(0, (streak * 1.5 - 0.25 + random() * 0.08) * 255),
      )
    }
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, side, side, 0, gl.RED, gl.UNSIGNED_BYTE, hairs)
  gl.generateMipmap(gl.TEXTURE_2D)

  texture(1, gl.LINEAR, gl.CLAMP_TO_EDGE)
  const setBends = (bends: Float32Array) => {
    gl.activeTexture(gl.TEXTURE1)
    const { width, height } = BENDS
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, width, height, 0, gl.RG, gl.FLOAT, bends)
  }
  setBends(new Float32Array(BENDS.width * BENDS.height * 2))

  const colours = texture(2, gl.LINEAR, gl.CLAMP_TO_EDGE)
  const reliefs = texture(3, gl.LINEAR, gl.CLAMP_TO_EDGE)
  const easel = gl.createFramebuffer()

  const strip = (segments: number) => {
    const points: number[] = []
    for (let i = 0; i <= segments; i++) points.push(i / segments, -1, i / segments, 1)
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW)
    return { buffer, vertices: points.length / 2 }
  }
  const brush = strip(8)
  const quad = strip(1)

  /** Instances with the given attribute sizes, drawn on a strip. */
  const batch = (shape: { buffer: WebGLBuffer }, sizes: readonly number[]) => {
    const array = gl.createVertexArray()
    const buffer = gl.createBuffer()
    gl.bindVertexArray(array)
    gl.bindBuffer(gl.ARRAY_BUFFER, shape.buffer)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    const stride = sizes.reduce((sum, size) => sum + size, 0) * 4
    let offset = 0
    sizes.forEach((size, index) => {
      gl.enableVertexAttribArray(index + 1)
      gl.vertexAttribPointer(index + 1, size, gl.FLOAT, false, stride, offset)
      gl.vertexAttribDivisor(index + 1, 1)
      offset += size * 4
    })
    return { array, buffer, count: 0 }
  }
  const layers = [0, 1].map(() => batch(brush, [4, 4, 3, 3, 4]))
  const lines = batch(quad, [4, 3])
  const bare = gl.createVertexArray()

  const size = {
    width: 1,
    height: 1,
    half: 1,
    top: 0,
    span: 1,
    grain: 3,
    fade: [0, 0] as readonly [number, number],
    paintWidth: 1,
    paintHeight: 1,
  }

  const edges = (at: (name: string) => WebGLUniformLocation | null) => {
    gl.uniform2f(at("size"), size.width, size.height)
    gl.uniform3f(at("edge"), size.grain, ...size.fade)
  }

  return {
    resize({ width, height, half, top, span, grain, fade, detail }) {
      const paintWidth = Math.max(1, Math.round(width * detail))
      const paintHeight = Math.max(1, Math.round(height * detail))
      Object.assign(size, { width, height, half, top, span, grain, fade, paintWidth, paintHeight })
      gl.bindFramebuffer(gl.FRAMEBUFFER, easel)
      for (const [index, unit, target] of [
        [0, 2, colours],
        [1, 3, reliefs],
      ] as const) {
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, target)
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA8,
          paintWidth,
          paintHeight,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          null,
        )
        gl.framebufferTexture2D(
          gl.FRAMEBUFFER,
          gl.COLOR_ATTACHMENT0 + index,
          gl.TEXTURE_2D,
          target,
          0,
        )
      }
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
    },

    setLayer(layer, data) {
      const target = layers[layer]
      if (!target) return
      target.count = data.length / STRIDE
      gl.bindBuffer(gl.ARRAY_BUFFER, target.buffer)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    },

    setBends,

    paint(clock, wind, lights = [0, 0]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, easel)
      gl.viewport(0, 0, size.paintWidth, size.paintHeight)
      if (clear) gl.clearColor(0, 0, 0, 0)
      else gl.clearColor(0.1, 0.1, 0.1, 1)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.useProgram(strokes.made)
      gl.uniform1i(strokes.at("bristles"), 0)
      gl.uniform1f(strokes.at("half_"), size.half)
      gl.uniform2f(strokes.at("view"), size.top, size.span)
      gl.uniform1f(strokes.at("clock"), clock)
      gl.uniform1f(strokes.at("wind"), wind)
      gl.uniform2f(strokes.at("lights"), ...lights)
      gl.uniform1i(strokes.at("bends"), 1)
      for (const { array, count } of layers) {
        if (!count) continue
        gl.bindVertexArray(array)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, brush.vertices, count)
      }
    },

    show(data, count, moon, head = [0, 0, 0]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, size.width, size.height)
      gl.disable(gl.BLEND)
      gl.useProgram(light.made)
      edges(light.at)
      gl.uniform1i(light.at("colours"), 2)
      gl.uniform1i(light.at("reliefs"), 3)
      gl.uniform1f(light.at("inks"), inks)
      gl.uniform3f(light.at("moon"), ...moon)
      gl.uniform2f(light.at("view"), size.top, size.span)
      gl.uniform3f(light.at("head"), ...head)
      gl.bindVertexArray(bare)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.useProgram(line.made)
      edges(line.at)
      gl.uniform1f(line.at("half_"), size.half)
      gl.uniform2f(line.at("view"), size.top, size.span)
      gl.bindVertexArray(lines.array)
      gl.bindBuffer(gl.ARRAY_BUFFER, lines.buffer)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW, 0, count * LINE_STRIDE)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, quad.vertices, count)
    },
  }
}
