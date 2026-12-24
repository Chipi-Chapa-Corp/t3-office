import type * as THREE from "three";

export const PASSABLE = {
  grass: "stems bend underfoot",
  flowers: "stems bend underfoot",
  shrub: "branches give way and slow a walker down",
  stone: "low enough to step onto, and lifts the walker",
  insects: "fly away from a walker",
  light: "beams, glows and shadows have no body",
  hologram: "the plus sign over the new-room pad is projected light",
  door: "swings open before a walker reaches it",
  character: "moves by itself and blocks through its own collider",
  vehicle: "moves by itself and blocks through its own collider",
} as const;

export type PassableKind = keyof typeof PASSABLE;

export function markPassable<T extends THREE.Object3D>(object: T, kind: PassableKind): T {
  object.userData.passable = kind;
  return object;
}

export function isPassable(object: THREE.Object3D): boolean {
  for (let node: THREE.Object3D | null = object; node; node = node.parent) {
    if (node.userData.passable !== undefined) return true;
  }
  return false;
}
