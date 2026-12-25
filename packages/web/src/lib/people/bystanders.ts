import { BODY_SLAB, type Collider, raiseCollider, WORLD_SCALE } from "@t3-office/protocol";
import type * as THREE from "three";
import { characterCollider } from "../playerMotion.ts";

export interface Bystander {
  readonly id: string | null;
  readonly at: Readonly<Pick<THREE.Vector3, "x" | "y" | "z">>;
  readonly yaw: number;
}

const NEARBY = 2.5;

export function elbowsAround(self: Pick<Bystander, "id" | "at">, people: readonly Bystander[], rise: number): Collider[] {
  const { x, y, z } = self.at;
  return people
    .filter(({ id, at }) => id !== self.id && Math.abs(at.y - y) < BODY_SLAB.to && Math.hypot(at.x - x, at.z - z) < NEARBY)
    .map(({ at, yaw }) => raiseCollider(characterCollider({ x: at.x / WORLD_SCALE, y: at.z / WORLD_SCALE }, yaw), rise));
}
