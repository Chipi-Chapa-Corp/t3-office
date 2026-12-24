export const WETNESS_GLSL = `
uniform float uWet;
const float SOAKED_TONE = 0.6;
const float SOAKED_ROUGHNESS = 0.26;
float wetnessOf(vec3 facing, vec2 spot) { return uWet * smoothstep(0.1, 0.7, facing.y) * (1.0 - inHall(spot)); }
vec3 filmOver(vec3 facing, vec3 spot) {
  vec3 sight = normalize(spot - cameraPosition);
  float glancing = 1.0 + min(0.0, dot(sight, facing));
  vec2 seenAt = spot.xz * 1.1 + reflect(sight, facing).xz * 1.6;
  vec3 sky = mix(uSkyTone, vec3(dot(uSkyTone, vec3(0.33))), 0.6);
  return sky * (0.12 + 0.62 * glancing * glancing * glancing) * mix(0.2, 1.0, smoothstep(0.38, 0.6, softNoise(seenAt)));
}
`;

export const soakBy = (share: string) => `
vec3 soakedFacing = normal * mat3(viewMatrix);
float soaked = wetnessOf(soakedFacing, vSpot.xz) * ${share};
diffuseColor.rgb *= mix(1.0, SOAKED_TONE, soaked);
roughnessFactor = mix(roughnessFactor, SOAKED_ROUGHNESS, soaked);
if (soaked > 0.01) totalEmissiveRadiance += filmOver(soakedFacing, vSpot) * soaked;
`;
