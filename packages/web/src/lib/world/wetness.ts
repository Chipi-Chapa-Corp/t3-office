export const WETNESS_GLSL = `
uniform float uWet;
const float SOAKED_TONE = 0.66;
const float SOAKED_ROUGHNESS = 0.26;
float wetnessOf(vec3 facing, vec2 spot) { return uWet * smoothstep(0.1, 0.7, facing.y) * (1.0 - inHall(spot)); }
`;

export const soakBy = (share: string) => `
float soaked = wetnessOf(normal * mat3(viewMatrix), vSpot.xz) * ${share};
diffuseColor.rgb *= mix(1.0, SOAKED_TONE, soaked);
roughnessFactor = mix(roughnessFactor, SOAKED_ROUGHNESS, soaked);
`;
