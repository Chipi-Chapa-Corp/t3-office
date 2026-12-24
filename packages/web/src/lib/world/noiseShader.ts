export const SOFT_NOISE_GLSL = `
float hash21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float softNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

export const NOISE_GLSL = `${SOFT_NOISE_GLSL}vec3 lawnTone(vec2 p) {
  float broad = softNoise(p * 0.11 + 7.0);
  float patchy = softNoise(p * 0.42);
  vec3 fresh = mix(vec3(0.125, 0.36, 0.115), vec3(0.27, 0.52, 0.12), broad);
  return mix(fresh, vec3(0.40, 0.58, 0.17), smoothstep(0.5, 0.95, patchy) * 0.55);
}
`;
