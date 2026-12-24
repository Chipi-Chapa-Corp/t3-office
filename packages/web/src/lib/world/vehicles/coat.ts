const FILTH = { unit: 512, steps: 7 } as const;
const LATHER = { unit: 8192, steps: 63, reach: 3 } as const;
const FLIPPED = LATHER.unit * (LATHER.steps + 1);

export interface Lather {
  readonly edge: number;
  readonly side: 1 | -1;
}

export function coatOf(filth: number, lather: Lather | null): number {
  const dirt = Math.round(filth * FILTH.steps) * FILTH.unit;
  if (!lather) return dirt;
  const share = Math.max(0, Math.min(1, (lather.edge / LATHER.reach + 1) / 2));
  return dirt + (1 + Math.round(share * (LATHER.steps - 1))) * LATHER.unit + (lather.side < 0 ? FLIPPED : 0);
}

export const isCoated = (state: string): string => `${state} > ${FILTH.unit - 0.5}`;

export const COAT_GLSL = `
float filthOf(float state) { return mod(floor(max(state, 0.0) / ${FILTH.unit}.0), ${FILTH.steps + 1}.0) / ${FILTH.steps}.0; }
float mudOn(float filth, vec2 skin, float up) {
  float splashed = filth * 1.55 - up * 0.95 + (softNoise(skin * 4.0) - 0.5) * 0.7 + (softNoise(skin * 17.0) - 0.5) * 0.35;
  return filth * max(0.24, 0.94 * smoothstep(0.1, 0.55, splashed));
}
vec3 mudTone(vec2 skin) { return mix(vec3(0.13, 0.085, 0.05), vec3(0.27, 0.19, 0.12), softNoise(skin * 9.0)); }
float latherOn(float state, vec2 skin) {
  float front = mod(floor(max(state, 0.0) / ${LATHER.unit}.0), ${LATHER.steps + 1}.0);
  float edge = ((front - 1.0) / ${LATHER.steps - 1}.0 * 2.0 - 1.0) * ${LATHER.reach}.0;
  float side = 1.0 - 2.0 * step(${FLIPPED}.0, state);
  return step(0.5, front) * smoothstep(0.0, 0.07, (skin.x + (softNoise(skin * 6.0) - 0.5) * 0.45 - edge) * side);
}
vec3 latherTone(vec2 skin) {
  vec2 cell = floor(skin * 24.0);
  vec2 from = fract(skin * 24.0) - 0.5;
  float size = 0.28 + 0.22 * hash21(cell);
  float bubble = smoothstep(size, size * 0.7, length(from)) - 0.6 * smoothstep(0.16, 0.06, length(from - vec2(0.1, 0.14)));
  vec3 candy = mix(vec3(1.0, 0.48, 0.66), vec3(0.38, 0.72, 1.0), smoothstep(0.36, 0.6, softNoise(skin * 1.7 + 3.0)));
  return mix(candy, vec3(1.0), 0.42 + 0.4 * softNoise(skin * 5.0)) * (0.94 - 0.13 * bubble);
}
`;
