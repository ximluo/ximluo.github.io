// A seed: a beak from the receptacle to its tip and a pappus of fine filaments fanning from the tip.
// One instance per seed; the vertices are (filament, distance along it, side) and the filament's curve
// is worked out here, so the simulation only moves seeds, never filaments.
// With SHADOW defined the same curves are projected along the sun onto the wall instead, as soft strokes
// whose width is the sun's penumbra at that distance, and accumulated into the halo buffer.
layout(location = 0) in vec3 aShape; // x: filament, -1 for the beak. y: 0..1 along it. z: side, -1 or 1
layout(location = 1) in vec4 aTip;   // xyz: where the pappus meets the beak. w: length of the beak
layout(location = 2) in vec4 aAxis;  // xyz: unit vector from root to tip. w: how open the pappus is, 0..1
layout(location = 3) in vec4 aLean;  // xyz: how far the air bends the end of a filament. w: opacity
layout(location = 4) in vec4 aBead;  // x: bead's distance back from the tip. y: its size. z: random. w: roll

#ifdef SHADOW
out vec2 vStroke; // x: across the stroke, -1..1. y: occlusion at its centre
#else
out vec4 vInk;    // premultiplied colour
out vec2 vEdge;   // x: pixels from the centre line. y: half the line's width in pixels
#endif

// The point of the seed this vertex stands for, the direction the curve runs there, and its radius.
void seedPoint(out vec3 p, out vec3 along, out float radius) {
  vec3 axis = aAxis.xyz;
  float t = aShape.y;
  if (aShape.x < 0.) {
    p = aTip.xyz - axis * aTip.w * (1. - t);
    along = axis;
    radius = BEAK_RADIUS;
    return;
  }
  vec2 rnd = fract(sin(aShape.x * vec2(12.9898, 39.346) + aBead.z * vec2(78.233, 11.135)) * 43758.5453);
  // A frame round the axis that turns smoothly with it (Frisvad), so a swaying seed never snaps.
  float k = 1. / max(1. + axis.z, .02);
  vec3 u = vec3(1. - axis.x * axis.x * k, -axis.x * axis.y * k, -axis.x);
  vec3 v = cross(axis, u);
  // Filaments go round by the golden angle, so any first few of them are evenly spread.
  float turn = aShape.x * 2.39996 + aBead.w + rnd.x;
  float open = radians(mix(8., 55. + 20. * rnd.y, aAxis.w));
  float len = uHead.w * PAPPUS_LENGTH * (.85 + .25 * rnd.x) * mix(.55, 1., aAxis.w);
  vec3 spoke = axis * cos(open) + (u * cos(turn) + v * sin(turn)) * sin(open);
  // Each filament lifts a little toward its end, and the air bends it more the farther out it is.
  p = aTip.xyz + len * (spoke * t + axis * .18 * t * t) + aLean.xyz * t * t;
  along = len * (spoke + axis * .36 * t) + aLean.xyz * 2. * t;
  radius = FILAMENT_RADIUS * (1. - .5 * t);
}

void main() {
  vec3 p, along;
  float radius;
  seedPoint(p, along, radius);
  along = normalize(along);

#ifdef SHADOW
  float travel, travelAhead;
  vec3 q = shadowOf(p, travel);
  vec3 ahead = shadowOf(p + along * .001, travelAhead);
  vec3 run = ahead - q;
  // A filament pointing straight at the sun casts a dot; give it some direction all the same.
  vec3 across = normalize(vec3(-run.z, 0., run.x) + vec3(1e-9, 0., 0.));
  vec4 clip = uViewProj * vec4(q, 1.);
  // The penumbra's radius across the light, never finer than the halo buffer can hold.
  float texel = clip.w * uFilm.z / uViewport.z;
  float blur = max(travel * uSun.w, texel / smear(across));
  // A thin rod crossing the sun's disc hides at most 2 / pi of its width over the disc's radius.
  vStroke = vec2(aShape.z, GLASS_SHADOW * aLean.w * min(1., .6366 * 2. * radius / blur) * uInk.w);
  gl_Position = uViewProj * vec4(q + across * aShape.z * (blur + radius) * smear(across), 1.);
#else
  vec4 clip = uViewProj * vec4(p, 1.);
  vec4 clipAhead = uViewProj * vec4(p + along * .001, 1.);
  vec2 run = (clipAhead.xy / clipAhead.w - clip.xy / clip.w) * uViewport.xy;
  vec2 across = normalize(vec2(-run.y, run.x) + vec2(1e-9, 0.));
  // The line's true width in pixels. Thinner than a pixel, it is drawn a pixel wide and fainter.
  float width = 2. * radius * uEye.w / clip.w;
  float drawn = max(width, 1.);
  vEdge = vec2(aShape.z * (drawn * .5 + 1.), drawn * .5);
  gl_Position = vec4(clip.xy / clip.w + across * vEdge.x * 2. / uViewport.xy, 0., 1.);

  // Glass in sunlight: a faint dark thread against the wall, with a glint of the sun where the thread
  // lies across the half vector between the sun and the eye (Kajiya-Kay), strongest at a beak's root.
  // Nearer seeds are drawn a little stronger.
  vec3 toEye = normalize(uEye.xyz - p);
  float lined = dot(along, normalize(toEye - uSun.xyz));
  float glint = pow(1. - lined * lined, GLINT_TIGHTNESS) * (aShape.x < 0. ? 1. - .85 * aShape.y : 1.);
  float near = clamp(.5 + dot(p - uHead.xyz, toEye) / (2.4 * uHead.w), 0., 1.);
  float ink = (aShape.x < 0. ? BEAK_INK : FILAMENT_INK * (1. - .6 * aShape.y)) * mix(.75, 1.1, near);
  float cover = aLean.w * min(width, 1.);
  float white = min(1., cover * GLINT_GAIN * glint);
  float dark = cover * ink * (1. - white);
  vInk = vec4(uInk.rgb * dark + white, dark + white);
#endif
}
