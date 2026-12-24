import { mulberry, noise } from "./random"
import { STRIDE } from "./painting"

/* Draws the garden with WebGL2 in three steps. Strokes go into a colour texture and a relief texture, as
   thick as the paint; the picture is then lit across that relief, so brush marks catch the light; and the
   dandelion's hairlines are drawn over it, sharp, at the screen's own resolution. */

const STROKE_VERTEX = `#version 300 es
layout(location=0) in vec2 corner;
layout(location=1) in vec4 place;
layout(location=2) in vec4 shape;
layout(location=3) in vec3 colour;
layout(location=4) in vec3 root;
uniform float half_, clock, wind;
uniform vec2 lights;
uniform vec2 view;
uniform sampler2D bends;
out vec2 uv;
out vec3 paint;
flat out float grain, breadth, moonlit;
void main(){
  float age=clamp((clock-root.z)/1.7,0.,1.);
  float grown=1.-pow(1.-age,3.)*cos(age*7.);
  vec2 at=root.xy+(place.xy-root.xy)*grown;
  at.y+=root.z<-250.?lights.y:root.z<-150.?lights.x:0.;
  float angle=place.z;
  float t=clock*wind;
  if(shape.w>0.){
    /* What grows turns about its root, whole: with slow gusts that cross from right to left, and with the
       air the pointer moves, which it springs back from. */
    float gust=sin(root.x*2.6+t*.9)*.6+sin(root.x*6.1+root.y*4.+t*1.7)*.3+sin(root.x*13.+t*2.9)*.1;
    float lean=(gust*.075-.035)*wind+texture(bends,vec2(root.x/half_*.5+.5,(root.y-.08-view.x)/view.y)).r;
    float c=cos(lean),s=sin(lean);
    vec2 arm=at-root.xy;
    at=root.xy+vec2(arm.x*c-arm.y*s,arm.x*s+arm.y*c);
    angle+=lean;
  }else{
    float stir=sin(place.x*2.1+place.y*5.+t*.7)*.6+sin(place.x*5.3-place.y*3.+t*1.3)*.4;
    angle+=stir*.13*wind;
    at+=vec2(cos(angle),sin(angle))*stir*.005*wind;
    /* The pointer smears the sky a little; it slides back. */
    vec2 push=texture(bends,vec2(place.x/half_*.5+.5,(place.y-view.x)/view.y)).rg;
    at+=push*.07;
    angle+=dot(push,vec2(-sin(angle),cos(angle)))*1.1;
  }
  vec2 along=vec2(cos(angle),sin(angle)),across=vec2(-along.y,along.x);
  float s=corner.x*2.-1.;
  vec2 p=at+(along*s*.5*place.w+across*(corner.y*.5*shape.x+shape.y*place.w*(1.-s*s)))*max(grown,0.);
  uv=corner;
  paint=colour;
  grain=shape.z;
  moonlit=step(root.z,-250.);
  breadth=shape.x*18.;
  gl_Position=vec4(p.x/half_,1.-2.*(p.y-view.x)/view.y,0,1);
}`

const STROKE_FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
in vec3 paint;
flat in float grain, breadth, moonlit;
uniform sampler2D bristles;
layout(location=0) out vec4 colour;
layout(location=1) out vec4 relief;
void main(){
  float b=texture(bristles,vec2(uv.x*.22+grain*3.7,uv.y*clamp(breadth,.1,.42)+grain*9.1)).r;
  float side=1.-smoothstep(.62+b*.2,.8+b*.2,abs(uv.y));
  float start=smoothstep(.0,.07,uv.x-(1.-b)*.09);
  float lift=smoothstep(.0,.13,1.-uv.x-(1.-b)*.34);
  float a=side*start*lift;
  float ridge=smoothstep(.3,.85,abs(uv.y))*.35;
  colour=vec4(paint*(.82+b*.34),1.)*a;
  /* Which strokes are the moon's goes along with the relief, so night can leave exactly those alone. */
  relief=vec4(b*.75+ridge,moonlit,0,1)*a;
}`

const COVER_VERTEX = `#version 300 es
out vec2 uv;
void main(){
  vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;
  uv=p;
  gl_Position=vec4(p*2.-1.,0,1);
}`

const LIGHT_FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D colours,reliefs,bristles;
uniform sampler2D bends;
uniform vec2 view,size;
uniform vec4 edge;
uniform float blue;
uniform vec3 moon;
uniform float half_;
out vec4 result;
float hash(vec2 p){
  uvec2 q=uvec2(ivec2(p)+4096)*uvec2(1597334677u,3812015801u);
  uint n=(q.x^q.y)*1597334677u;
  n^=n>>15;n*=2246822519u;n^=n>>13;
  return float(n>>8)/16777216.;
}
float drift(float x){
  float i=floor(x),f=x-i;
  return mix(hash(vec2(i,7.)),hash(vec2(i+1.,7.)),f*f*(3.-2.*f));
}
void main(){
  /* Toward the page the picture comes apart into square pixels. edge: a pixel's size, how many rows the
     break takes at the top and at the bottom, and the time its pixels twinkle by. */
  vec2 block=floor(gl_FragCoord.xy/edge.x);
  vec2 middle=(block+.5)*edge.x/size;
  float rows=size.y/edge.x;
  float whole=9.;
  if(edge.y>0.) whole=min(whole,(rows-block.y-.5)/edge.y);
  if(edge.z>0.) whole=min(whole,(block.y+.5)/edge.z);
  vec2 at=uv;
  if(whole<9.){
    /* Chance decides everything here, so that no line shows: how far the break reaches at each place, wide
       swells with narrow ones on them; which blocks drop out, some alone, some in twos and threes, a few
       deep inside and a few left floating outside; and which of the rest go coarse, and how large. */
    float along=middle.x*size.x/edge.x;
    float swell=drift(along*.045)*.5+drift(along*.13+40.)*.3+drift(along*.45+90.)*.2-.5;
    bool hero=edge.z>0.;
    float depth=whole+swell*(hero?1.3:2.6);
    vec2 push=texture(bends,vec2(middle.x,1.-middle.y)).rg;
    float pick=hash(floor(block/3.)+301.);
    float gang=pick<.16?3.:pick<.42?2.:1.;
    vec2 loose=floor(block/gang);
    float seed=hash(loose+gang*57.);
    float keep=smoothstep(hero?-.35:-.9,hero?1.7:2.5,depth+sin(edge.w*.8+seed*40.)*.12-length(push)*2.);
    /* Whatever the swells do, the outermost rows thin out to nothing before the picture's own edge. */
    keep*=smoothstep(hero?-.1:-.05,hero?.9:2.3,whole);
    if(seed>.012*smoothstep(0.,.6,whole)+keep*.988){result=vec4(0);return;}
    float deep=max(depth-.9,0.)/(hero?.62:1.7);
    float coarse=exp(-deep*deep*.9)+(hero?0.:.07*exp(-deep*.4));
    for(float cell=hero?2.:4.;cell>=1.;cell-=1.){
      vec2 group=floor(block/cell);
      float share=cell>1.?coarse*.2:coarse*.85;
      if(share>.004&&hash(group+cell*13.)<share){at=(group+.5)*cell*edge.x/size;break;}
    }
  }
  vec2 px=1./vec2(textureSize(reliefs,0));
  float l=texture(reliefs,at-vec2(px.x,0)).r,r=texture(reliefs,at+vec2(px.x,0)).r;
  float d=texture(reliefs,at-vec2(0,px.y)).r,u=texture(reliefs,at+vec2(0,px.y)).r;
  vec2 slope=vec2(r-l,u-d);
  vec2 weave=sin(gl_FragCoord.xy*1.7)*.012;
  float light=dot(slope+weave,normalize(vec2(-.7,.72)));
  vec4 painted=texture(colours,at);
  vec3 c=painted.rgb;
  c*=1.-light*.62;
  c+=pow(max(-light,0.),1.6)*.5*painted.a;
  /* The whole picture is a cyanotype: what is warm or pale stood in the sun's way and stays white, and the
     rest of the sheet turns Prussian blue. */
  if(blue>0.&&painted.a>0.){
    vec3 raw=c/painted.a;
    float grey=dot(raw,vec3(.3,.59,.11));
    float warm=max(raw.r,raw.g*.84)-raw.b*.3;
    float tone=clamp(mix(grey*.62,warm*1.12,.62)+(hash(block+floor(gl_FragCoord.xy))-.5)*.02,0.,1.);
    vec3 print=mix(vec3(.022,.12,.27),vec3(.05,.26,.48),smoothstep(.08,.36,tone));
    print=mix(print,vec3(.42,.64,.78),smoothstep(.32,.6,tone));
    print=mix(print,vec3(.93,.965,.975),smoothstep(.52,.86,tone));
    /* At night it is printed darker, all but the moon's own strokes. */
    vec3 dark=print*vec3(.3,.4,.52);
    dark=mix(dark,vec3(.93,.965,.975)*(1.-light*.5),texture(reliefs,at).g);
    c=mix(print,dark,moon.z)*painted.a;
  }
  result=vec4(c,painted.a);
}`

const LINE_VERTEX = `#version 300 es
layout(location=0) in vec2 corner;
layout(location=1) in vec4 ends;
layout(location=2) in vec2 look;
uniform vec2 size,view;
uniform float half_;
out float off;
flat out float reach,strength,fire;
void main(){
  float unit=size.y/view.y;
  vec2 a=ends.xy*unit,b=ends.zw*unit;
  vec2 along=normalize(b-a+vec2(1e-5,0)),across=vec2(-along.y,along.x);
  float width=look.x*unit;
  float drawn=max(width,1.1);
  /* A strength over one marks a firefly, and what is over is its glow. */
  fire=step(1.,look.y);
  strength=(look.y-fire)*min(width/drawn,1.);
  reach=drawn*.5;
  off=corner.y*(reach+1.);
  vec2 p=mix(a,b,corner.x)+across*off;
  gl_Position=vec4(p.x/(half_*unit),1.-2.*(p.y-view.x*unit)/size.y,0,1);
}`

const LINE_FRAGMENT = `#version 300 es
precision highp float;
in float off;
flat in float reach,strength,fire;
out vec4 result;
void main(){
  float a=clamp(reach+.5-abs(off),0.,1.)*strength;
  result=vec4(mix(vec3(.96,.985,.99),vec3(.8,.93,1.),fire)*a,a);
}`

/** Numbers per line: its two ends, its width (all in hero heights) and its strength. */
export const LINE_STRIDE = 6
export const BENDS = { width: 96, height: 32 } as const

export interface Fit {
  width: number
  height: number
  half: number
  top: number
  span: number
  /** The size of the pixels its edges break into. */
  pixel: number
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
      fallen, 0 to 1. */
  show(lines: Float32Array, count: number, moon: readonly [number, number, number]): void
}

/** `breaks` is how many rows of pixels the picture comes apart over, at its top and at its bottom;
    `clear` leaves what is not painted see-through; `print` turns the
    paint into a cyanotype. */
export function createRenderer(
  gl: WebGL2RenderingContext,
  breaks: readonly [number, number] = [0, 0],
  clear = false,
  print = true,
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
  const brush = strip(5)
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
  const layers = [0, 1].map(() => batch(brush, [4, 4, 3, 3]))
  const lines = batch(quad, [4, 2])
  const bare = gl.createVertexArray()

  const size = {
    width: 1,
    height: 1,
    half: 1,
    top: 0,
    span: 1,
    pixel: 12,
    paintWidth: 1,
    paintHeight: 1,
  }

  let twinkle = 0

  return {
    resize({ width, height, half, top, span, pixel, detail }) {
      const paintWidth = Math.max(1, Math.round(width * detail))
      const paintHeight = Math.max(1, Math.round(height * detail))
      Object.assign(size, { width, height, half, top, span, pixel, paintWidth, paintHeight })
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
      twinkle = clock * wind
      gl.bindFramebuffer(gl.FRAMEBUFFER, easel)
      gl.viewport(0, 0, size.paintWidth, size.paintHeight)
      if (clear) gl.clearColor(0, 0, 0, 0)
      else gl.clearColor(0.2, 0.42, 0.62, 1)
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

    show(data, count, moon) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, size.width, size.height)
      gl.disable(gl.BLEND)
      gl.useProgram(light.made)
      gl.uniform1i(light.at("bristles"), 0)
      gl.uniform1i(light.at("bends"), 1)
      gl.uniform1f(light.at("blue"), print ? 1 : 0)
      gl.uniform2f(light.at("size"), size.width, size.height)
      gl.uniform4f(light.at("edge"), size.pixel, breaks[0], breaks[1], twinkle)
      gl.uniform1i(light.at("colours"), 2)
      gl.uniform1i(light.at("reliefs"), 3)
      gl.uniform1f(light.at("half_"), size.half)
      gl.uniform2f(light.at("view"), size.top, size.span)
      gl.uniform3f(light.at("moon"), ...moon)
      gl.bindVertexArray(bare)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.useProgram(line.made)
      gl.uniform2f(line.at("size"), size.width, size.height)
      gl.uniform1f(line.at("half_"), size.half)
      gl.uniform2f(line.at("view"), size.top, size.span)
      gl.bindVertexArray(lines.array)
      gl.bindBuffer(gl.ARRAY_BUFFER, lines.buffer)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW, 0, count * LINE_STRIDE)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, quad.vertices, count)
    },
  }
}
