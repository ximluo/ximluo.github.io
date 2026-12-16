// The fade at the hero's foot. Drawn last over the lowest strip of the canvas with blending set to
// multiply what is there, colour and opacity alike, by this ramp: nothing at the bottom edge, everything
// at the strip's top.
out vec4 ramp;

void main() {
  ramp = vec4(gl_FragCoord.y / uFoot.x);
}
