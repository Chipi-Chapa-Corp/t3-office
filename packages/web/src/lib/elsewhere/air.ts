import * as THREE from "three";
import type { Air } from "./elsewhere.ts";

const [from, to] = [new THREE.Color(), new THREE.Color()];
const blendColor = (a: number, b: number, share: number): number => from.set(a).lerp(to.set(b), share).getHex();

export function blendAir(a: Air, b: Air, share: number): Air {
  if (share >= 1) return b;
  const mix = (x: number, y: number) => x + (y - x) * share;
  return {
    dark: mix(a.dark, b.dark),
    moon: mix(a.moon, b.moon),
    colour: mix(a.colour, b.colour),
    fog: { color: blendColor(a.fog.color, b.fog.color, share), from: mix(a.fog.from, b.fog.from), to: mix(a.fog.to, b.fog.to) },
    ambient: { color: blendColor(a.ambient.color, b.ambient.color, share), strength: mix(a.ambient.strength, b.ambient.strength) },
    edge: { color: blendColor(a.edge.color, b.edge.color, share), strength: mix(a.edge.strength, b.edge.strength) },
  };
}

export const BLINDFOLD: Air = { dark: 1, moon: 0, colour: 1, fog: { color: 0, from: 0, to: 0.05 }, ambient: { color: 0, strength: 0 }, edge: { color: 0, strength: 0 } };

export interface Gloom {
  readonly air: Air;
  readonly share: number;
}
