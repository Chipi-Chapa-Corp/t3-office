export const DRY = { value: 0 } as const;

export const WETNESS_GLSL = `
uniform float uWet;
uniform vec3 uSunward;
const float SOAKED_TONE = 0.5;
const float SOAKED_WOOD = 0.62;
const float SOAKED_ROUGHNESS = 0.26;
const float DROPS = 15.0;
float wetnessOf(vec3 facing, vec2 spot, float wood) { return smoothstep(mix(0.1, -0.7, wood), mix(0.7, 0.0, wood), facing.y) * (1.0 - inHall(spot)); }
float woodOf(vec3 tone) { return smoothstep(0.72, 0.62, tone.g / (tone.r + 0.0001)) * smoothstep(0.62, 0.52, tone.b / (tone.g + 0.0001)); }
vec3 soakedTone(vec3 tone, float wood) { return tone * mix(vec3(SOAKED_TONE), SOAKED_WOOD * mix(vec3(1.0), tone / (tone.r + 0.0001), 0.65), wood); }
vec3 filmOver(vec3 facing, vec3 spot, vec2 anchor, float wood) {
  vec3 sight = normalize(spot - cameraPosition);
  float glancing = 1.0 + min(0.0, dot(sight, facing));
  float sheen = glancing * glancing * glancing;
  vec2 lying = spot.xz - anchor;
  float level = smoothstep(0.985, 0.995, facing.y);
  float away = distance(spot, cameraPosition);
  vec3 sky = mix(uSkyTone, vec3(dot(uSkyTone, vec3(0.33))), 0.6);
  if (wood > 0.5) {
    vec2 light = normalize(uSunward.xz + 0.0001);
    vec2 cell = floor(lying * DROPS);
    vec2 from = fract(lying * DROPS) - 0.3 - 0.4 * vec2(hash21(cell + 3.1), hash21(cell + 7.7));
    float size = mix(0.12, 0.26, hash21(cell + 1.7));
    float drop = step(hash21(cell), 0.34) * level * smoothstep(12.0, 7.0, away);
    float bead = smoothstep(size, size * 0.8, length(from));
    float gleam = smoothstep(size * 0.42, size * 0.2, length(from - light * size * 0.4));
    float edge = smoothstep(0.3, 0.6, facing.y) * (1.0 - smoothstep(0.86, 0.96, facing.y)) * max(0.0, dot(facing.xz, light));
    return sky * (drop * (0.1 * bead + 0.75 * gleam) + 0.45 * edge + 0.12 * sheen);
  }
  float shore = softNoise(lying * 5.5) + 0.3 * softNoise(lying * 14.0);
  float pool = smoothstep(0.68, 0.73, shore) * level * smoothstep(45.0, 20.0, away);
  float rim = pool * (1.0 - smoothstep(0.73, 0.8, shore));
  return sky * (0.02 + 0.2 * pool + 0.16 * rim + 0.62 * sheen);
}
`;

export const soakBy = (share: string, anchor: string, wood: string) => `
float exposed = uWet * ${share};
if (exposed > 0.01) {
  vec3 facing = normal * mat3(viewMatrix);
  float wood = ${wood};
  float soaked = exposed * wetnessOf(facing, vSpot.xz, wood);
  diffuseColor.rgb = mix(diffuseColor.rgb, soakedTone(diffuseColor.rgb, wood), soaked);
  roughnessFactor = mix(roughnessFactor, SOAKED_ROUGHNESS, soaked);
  if (soaked > 0.01) totalEmissiveRadiance += filmOver(facing, vSpot, ${anchor}, wood) * soaked;
}
`;
