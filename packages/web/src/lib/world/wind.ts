export const DOWNWIND = [0.82, 0.57] as const;

export const windUniforms = {
  uWindTime: { value: 0 },
};

export const WAVE_GLSL = `
float waveOf(vec2 p, float time) { return dot(p, vec2(6.0)) - time * 4.2; }
`;

export const WIND_GLSL = `
uniform float uWindTime;
float gustAt(vec2 p) {
  vec2 d = vec2(${DOWNWIND.join(", ")});
  float along = dot(p, d);
  float across = dot(p, vec2(-d.y, d.x));
  float front = 0.5 + 0.5 * sin(along * 0.26 - uWindTime * 1.55 + sin(across * 0.19 + uWindTime * 0.17) * 1.6);
  float strength = 0.5 + 0.5 * sin(across * 0.31 + along * 0.07 - uWindTime * 0.4 + 1.7 * sin(along * 0.11 - uWindTime * 0.66));
  float ripple = sin(along * 1.1 - uWindTime * 3.4 + across * 0.5);
  return clamp(0.12 + front * front * front * (0.35 + 0.75 * strength) + ripple * 0.07, 0.0, 1.0);
}
vec3 swayIn(float gust, vec2 p, float seed) {
  float beat = sin(uWindTime * (2.1 + seed * 0.9) + seed * 6.283 + p.x * 0.7);
  float push = gust * 0.9 + beat * (0.08 + gust * 0.18);
  return vec3(0.82 * push, -0.18 * push * push, 0.57 * push + beat * 0.05);
}
`;

export function gustAt(x: number, z: number, time: number): number {
  const along = x * DOWNWIND[0] + z * DOWNWIND[1];
  const across = z * DOWNWIND[0] - x * DOWNWIND[1];
  const front = 0.5 + 0.5 * Math.sin(along * 0.26 - time * 1.55 + Math.sin(across * 0.19 + time * 0.17) * 1.6);
  const strength = 0.5 + 0.5 * Math.sin(across * 0.31 + along * 0.07 - time * 0.4 + 1.7 * Math.sin(along * 0.11 - time * 0.66));
  const ripple = Math.sin(along * 1.1 - time * 3.4 + across * 0.5);
  return Math.min(1, Math.max(0, 0.12 + front ** 3 * (0.35 + 0.75 * strength) + ripple * 0.07));
}
