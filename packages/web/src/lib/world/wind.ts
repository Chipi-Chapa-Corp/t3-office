export const windUniforms = {
  uWindTime: { value: 0 },
};

export const WIND_GLSL = `
uniform float uWindTime;
float gustAt(vec2 p) {
  vec2 d = vec2(0.82, 0.57);
  float along = dot(p, d);
  float across = dot(p, vec2(-d.y, d.x));
  float swell = sin(along * 0.21 - uWindTime * 1.25 + sin(across * 0.17 + uWindTime * 0.21) * 1.9);
  float ripple = sin(along * 0.63 - uWindTime * 2.1 + across * 0.31);
  return clamp(0.42 + swell * 0.42 + ripple * 0.16, 0.0, 1.0);
}
vec3 swayAt(vec2 p, float seed) {
  float gust = gustAt(p);
  float beat = sin(uWindTime * (2.1 + seed * 0.9) + seed * 6.283 + p.x * 0.7);
  float push = gust * 0.75 + beat * (0.1 + gust * 0.16);
  return vec3(0.82 * push, -0.18 * push * push, 0.57 * push + beat * 0.05);
}
`;
