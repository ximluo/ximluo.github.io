// The stalk and the receptacle at its top: a glass tube along a cubic Bezier, swelling into a ball where
// the seeds are rooted. With SHADOW defined, its soft shadow on the wall for the halo buffer.
layout(location = 0) in vec2 aShape; // x: 0..1 along the stalk. y: side, -1 or 1

#ifdef SHADOW
out vec2 vStroke;
#else
out vec4 vTube; // x: across the tube, -1..1. y: its radius in pixels. z: opacity. w: 1 on the receptacle
#endif

void main() {
  float t = aShape.x;
  float s = 1. - t;
  vec3 p = s * s * s * uStalk[0].xyz + 3. * s * s * t * uStalk[1].xyz + 3. * s * t * t * uStalk[2].xyz + t * t * t * uStalk[3].xyz;
  vec3 along = normalize(s * s * (uStalk[1].xyz - uStalk[0].xyz) + 2. * s * t * (uStalk[2].xyz - uStalk[1].xyz) + t * t * (uStalk[3].xyz - uStalk[2].xyz));
  // The tube ends inside the receptacle, a ball round the head's centre.
  float deep = RECEPTACLE_RADIUS * RECEPTACLE_RADIUS - dot(p - uHead.xyz, p - uHead.xyz);
  float radius = max(STALK_RADIUS, sqrt(max(deep, 0.)));

#ifdef SHADOW
  float travel, travelAhead;
  vec3 q = shadowOf(p, travel);
  vec3 run = shadowOf(p + along * .001, travelAhead) - q;
  vec3 across = normalize(vec3(-run.z, 0., run.x) + vec3(1e-9, 0., 0.));
  vec4 clip = uViewProj * vec4(q, 1.);
  float blur = max(travel * uSun.w, clip.w * uFilm.z / uViewport.z / smear(across));
  // Light passes through the tube's middle; only its walls, seen edge on, stop any.
  float wall = radius * .25;
  vStroke = vec2(aShape.y, GLASS_SHADOW * min(1., .6366 * 2. * wall / blur) * uInk.w * framed(uFilm.xy + (clip.xy / clip.w * .5 + .5) * uFilm.zw));
  gl_Position = uViewProj * vec4(q + across * aShape.y * (blur + wall) * smear(across), 1.);
#else
  vec4 clip = uViewProj * vec4(p, 1.);
  vec4 clipAhead = uViewProj * vec4(p + along * .001, 1.);
  vec2 run = (clipAhead.xy / clipAhead.w - clip.xy / clip.w) * uViewport.xy;
  vec2 across = normalize(vec2(-run.y, run.x) + vec2(1e-9, 0.));
  float pixels = radius * uEye.w / clip.w;
  vec2 ndc = clip.xy / clip.w;
  vTube = vec4(aShape.y * (1. + 1. / pixels), pixels, framed(uFilm.xy + (ndc * .5 + .5) * uFilm.zw), step(0., deep));
  gl_Position = vec4(ndc + across * vTube.x * pixels * 2. / uViewport.xy, 0., 1.);
#endif
}
