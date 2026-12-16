#ifdef SHADOW
in vec2 vStroke;
out vec4 occlusion;

void main() {
  // The chord of the sun's disc that a thin rod hides: widest through the centre, nothing at the rim.
  occlusion = vec4(vStroke.y * sqrt(max(0., 1. - vStroke.x * vStroke.x)), 0., 0., 0.);
}
#else
in vec4 vInk;
in vec2 vEdge;
out vec4 color;

void main() {
  // Coverage of a line vEdge.y either side of its centre, one pixel of ramp at the edge.
  color = vInk * clamp(vEdge.y + .5 - abs(vEdge.x), 0., 1.);
}
#endif
