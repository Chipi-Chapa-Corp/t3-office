import * as THREE from "three";
import type { Quad } from "./plan.ts";

export const houseLights = {
  uHall: { value: new THREE.Vector4() },
  uHallLight: { value: 1 },
  uUnlitTone: { value: 0.45 },
};

export const HOUSE_LIGHTS_GLSL = `
uniform vec4 uHall;
uniform float uHallLight;
uniform float uUnlitTone;
float houseLightAt(vec2 spot) {
  vec2 inside = step(uHall.xy, spot) * step(spot, uHall.zw);
  return mix(1.0, uHallLight, inside.x * inside.y);
}
`;

export function dimHall({ x0, z0, x1, z1 }: Quad, light: number, unlitTone: number): void {
  houseLights.uHall.value.set(x0, z0, x1, z1);
  houseLights.uHallLight.value = light;
  houseLights.uUnlitTone.value = unlitTone;
}
