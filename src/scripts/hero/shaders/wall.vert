// One triangle that covers the viewport; the wall is shaded per pixel.
layout(location = 0) in vec2 aCorner; // (0, 0), (2, 0), (0, 2)

out vec2 vUv;

void main() {
  vUv = aCorner;
  gl_Position = vec4(aCorner * 2. - 1., 0., 1.);
}
