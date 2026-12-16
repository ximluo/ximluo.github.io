// The wall holds one thing of the hero's: the halo of soft shadow the seeds cast on it. The paper, its
// colour and its grain, is the page behind the canvas.
uniform sampler2D uHalo;
in vec2 vUv;
out vec4 color;

void main() {
  // Occlusion adds up in the halo buffer; light that passes several thin rods is dimmed by each in turn.
  float shade = SHADE * (1. - exp(-texture(uHalo, vUv).r / uInk.w));
  color = vec4(uInk.rgb * shade, shade);
}
