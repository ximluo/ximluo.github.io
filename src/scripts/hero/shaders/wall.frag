// The wall holds one thing of the hero's: the shadow the clock casts on it, the faint halo of its glass
// threads (red) and the dots of its beads (green), both as optical depth. The paper, its colour and its
// grain, is the page behind the canvas.
uniform sampler2D uHalo;
in vec2 vUv;
out vec4 color;

void main() {
  // Depth adds up in the halo buffer; light that passes several rods and beads is dimmed by each in turn.
  vec2 depth = texture(uHalo, vUv).rg / vec2(uInk.w, uFoot.y);
  float shade = SHADE * (1. - exp(-depth.r - depth.g));
  color = vec4(uInk.rgb * shade, shade);
}
