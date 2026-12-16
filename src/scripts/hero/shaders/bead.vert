// The bead threaded on a seed: a clear drop, drawn as a disc facing the camera.
// With SHADOW defined it is the drop's shadow instead, the dot of the name: the disc is carried along the
// sun to the wall, where it lands as an ellipse with a soft rim one penumbra wide, and is added to the
// halo buffer with the other shadows.
layout(location = 0) in vec2 aCorner; // a corner of the unit square, -1..1
layout(location = 1) in vec4 aTip;
layout(location = 2) in vec4 aAxis;
layout(location = 3) in vec4 aFade;
layout(location = 4) in vec4 aBead;

out vec2 vAt;      // position in the disc; its rim is at length 1
out vec3 vShape;   // see below

void main() {
  vec3 centre = aTip.xyz - aAxis.xyz * aBead.x;
  float radius = BEAD_RADIUS * aBead.y;
  vAt = aCorner;

#ifdef SHADOW
  float travel;
  vec3 q = shadowOf(centre, travel);
  vec4 clip = uViewProj * vec4(q, 1.);
  // The penumbra, never finer than the halo buffer can hold.
  float blur = max(travel * uSun.w, .9 * clip.w * uFilm.z / uViewport.z);
  float reach = radius + blur;
  // Inside |radius - blur| the bead hides all it can of the sun: everything, or its share of the disc
  // when the penumbra is the larger. x: where that plateau ends. y: its depth. z: opacity.
  vShape = vec3(abs(radius - blur) / reach, min(1., radius * radius / (blur * blur)), aFade.x);
  vec3 light = normalize(vec3(uSun.x, 0., uSun.z));
  vec3 q4 = q + reach * (light * aCorner.x / uSun.y + vec3(-light.z, 0., light.x) * aCorner.y);
  gl_Position = aBead.y > 0. ? uViewProj * vec4(q4, 1.) : vec4(2., 2., 2., 1.);
#else
  vec4 clip = uViewProj * vec4(centre, 1.);
  float pixels = radius * uEye.w / clip.w;
  // x: the rim's distance from the centre in pixels. y: opacity.
  vShape = vec3(pixels, aFade.x, 0.);
  vAt *= 1. + 1. / max(pixels, 1e-3);
  vec2 corner = clip.xy / clip.w + vAt * pixels * 2. / uViewport.xy;
  gl_Position = aBead.y > 0. ? vec4(corner, 0., 1.) : vec4(2., 2., 2., 1.);
#endif
}
