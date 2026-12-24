export const DRY = { value: 0 } as const;

export const WETNESS_GLSL = `
uniform float uWet;
const float SOAKED_TONE = 0.5;
const float SOAKED_ROUGHNESS = 0.26;
float wetnessOf(vec3 facing, vec2 spot) { return uWet * smoothstep(0.1, 0.7, facing.y) * (1.0 - inHall(spot)); }
vec3 filmOver(vec3 facing, vec3 spot, vec2 anchor) {
  vec3 sight = normalize(spot - cameraPosition);
  float glancing = 1.0 + min(0.0, dot(sight, facing));
  vec2 lying = spot.xz - anchor;
  float shore = softNoise(lying * 5.5) + 0.3 * softNoise(lying * 14.0);
  float pool = smoothstep(0.68, 0.73, shore) * smoothstep(0.985, 0.995, facing.y) * smoothstep(45.0, 20.0, distance(spot, cameraPosition));
  float rim = pool * (1.0 - smoothstep(0.73, 0.8, shore));
  vec3 sky = mix(uSkyTone, vec3(dot(uSkyTone, vec3(0.33))), 0.6);
  return sky * (0.02 + 0.2 * pool + 0.16 * rim + 0.62 * glancing * glancing * glancing);
}
`;

export const soakBy = (share: string, anchor: string) => `
vec3 soakedFacing = normal * mat3(viewMatrix);
float soaked = wetnessOf(soakedFacing, vSpot.xz) * ${share};
diffuseColor.rgb *= mix(1.0, SOAKED_TONE, soaked);
roughnessFactor = mix(roughnessFactor, SOAKED_ROUGHNESS, soaked);
if (soaked > 0.01) totalEmissiveRadiance += filmOver(soakedFacing, vSpot, ${anchor}) * soaked;
`;
