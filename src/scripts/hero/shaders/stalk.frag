#ifdef SHADOW
in vec2 vStroke;
out vec4 occlusion;

void main() {
  occlusion = vec4(vStroke.y * sqrt(max(0., 1. - vStroke.x * vStroke.x)), 0., 0., 0.);
}
#else
in vec4 vTube;
out vec4 color;

void main() {
  // A glass tube against a bright wall: two dark lines where the glass turns edge on, and a thread of
  // light down the side the sun is on. The receptacle at its top is a ball of the same glass, which
  // gathers the light: bright within, a dark line round it.
  float x = abs(vTube.x);
  float edge = smoothstep(.5, .95, x);
  float glint = max(.8 * exp(-pow((vTube.x - .45) * 9., 2.)), vTube.w * .85 * (1. - x * x));
  float alpha = clamp((1. - x) * vTube.y + .5, 0., 1.) * vTube.z * mix(.06 + .7 * edge, .9, glint);
  color = vec4(mix(uInk.rgb, vec3(1.), glint) * alpha, alpha);
}
#endif
