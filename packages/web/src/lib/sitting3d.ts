import type { FurnitureKind } from "@t3-office/protocol";
import type * as THREE from "three";
import { getSeatHeight } from "./collisions.ts";
import { UPRIGHT } from "./world/seatPoses.ts";
import type { Seated } from "./world/seats.ts";

const HIP = 0.76;

export function sitOnFurniture(kind: FurnitureKind): Seated {
  return { floor: 0, height: getSeatHeight(kind), posture: UPRIGHT };
}

export function lowerOnto(pivot: THREE.Object3D, yaw: number, { height, posture: { back } }: Seated): void {
  const ahead = -HIP * Math.sin(back);
  pivot.position.set(Math.sin(yaw) * ahead, height - HIP * Math.cos(back), Math.cos(yaw) * ahead);
  pivot.rotation.x = back;
}

export function bendLegs({ posture: { back, thigh, shin } }: Seated): { readonly leg: number; readonly knee: number } {
  return { leg: thigh - back, knee: shin - thigh };
}

export function headDrop({ height }: Seated): number {
  return height - HIP;
}
