// Shared by every program: one uniform block, filled once a frame.
layout(std140) uniform Scene {
  mat4 uViewProj;
  vec4 uSun;      // xyz: the way sunlight travels. w: tangent of the sun's angular radius
  vec4 uEye;      // xyz: the camera. w: drawing-buffer pixels per film unit
  vec4 uViewport; // xy: drawing buffer in pixels. zw: halo buffer in pixels
  vec4 uFilm;     // the film rectangle on view: left, bottom, width, height
  vec4 uFrame;    // the poster's rectangle on the film: left, bottom, right, top
  vec4 uFoot;     // x: height in drawing-buffer pixels of the strip at the foot where everything fades out. y: gain of the halo buffer's bead channel
  vec4 uInk;      // rgb: ink. w: gain of the halo buffer's thread channel (1 when it is a float buffer)
  vec4 uHead;     // xyz: the head's centre now. w: its radius
  vec4 uStalk[4]; // the stalk as a cubic Bezier, foot to head
};

// The shadow of p on the wall y = WALL_Y, and how far the light travels from p to reach it.
vec3 shadowOf(vec3 p, out float travel) {
  travel = (WALL_Y - p.y) / uSun.y;
  return p + uSun.xyz * travel;
}

// The sun is a disc, so a point's shadow is a disc too: radius travel * uSun.w across the light, and on
// the wall an ellipse drawn out by 1 / uSun.y along the light's own direction. This is how far that
// ellipse reaches along a unit direction n lying in the wall, per unit of radius.
float smear(vec3 n) {
  vec2 light = normalize(uSun.xz);
  return length(vec2(dot(n.xz, light) / uSun.y, dot(n.xz, vec2(-light.y, light.x))));
}

// 1 well inside the poster's frame, falling to 0 at its edge, so nothing but bare wall lies outside it.
float framed(vec2 film) {
  vec2 inside = smoothstep(vec2(0.), vec2(FRAME_FEATHER), min(film - uFrame.xy, uFrame.zw - film));
  return inside.x * inside.y;
}
