in vec2 vAt;
in vec3 vShape;
out vec4 color;

void main() {
  float r = length(vAt);
#ifdef SHADOW
  float hidden = smoothstep(0., 1., vShape.y * (1. - smoothstep(vShape.x, 1., r))) * vShape.z * DOT_INK * SHADE;
  color = vec4(uInk.rgb * hidden, hidden);
#else
  // A ball of clear glass: nearly nothing face on, a dark line where it turns away, one glint of sun.
  float disc = clamp((1. - r) * vShape.x + .5, 0., 1.);
  float rim = smoothstep(.6, 1., r);
  float glint = exp(-dot(vAt - GLINT_AT, vAt - GLINT_AT) * 18.);
  float alpha = disc * vShape.y * mix(.03 + .34 * rim, 1., glint);
  color = vec4(mix(uInk.rgb, vec3(1.), glint) * alpha, alpha);
#endif
}
