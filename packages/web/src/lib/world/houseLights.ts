import * as THREE from "three";
import type { Quad } from "./plan.ts";

export const houseLights = {
  uHall: { value: new THREE.Vector4() },
  uHallLight: { value: 1 },
};

export const HOUSE_LIGHTS_GLSL = `
uniform vec4 uHall;
uniform float uHallLight;
const float UNLIT_TONE = 0.45;
float houseLightAt(vec2 spot) {
  vec2 inside = step(uHall.xy, spot) * step(spot, uHall.zw);
  return mix(1.0, uHallLight, inside.x * inside.y);
}
`;

export function dimHall({ x0, z0, x1, z1 }: Quad, light: number): void {
  houseLights.uHall.value.set(x0, z0, x1, z1);
  houseLights.uHallLight.value = light;
}
