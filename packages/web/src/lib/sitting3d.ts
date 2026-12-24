import type { FurnitureKind } from "@t3-office/protocol";
import { getSeatHeight } from "./collisions.ts";
import type { Skeleton } from "./people/skeleton.ts";
import { UPRIGHT } from "./world/seatPoses.ts";
import type { Seated } from "./world/seats.ts";

const HIP = 0.679;

type Figure = Pick<Skeleton, "root" | "body">;

export function sitOnFurniture(kind: FurnitureKind): Seated {
  return { floor: 0, height: getSeatHeight(kind), posture: UPRIGHT };
}

export function lowerOnto({ height, posture: { back } }: Seated, { root, body }: Figure, yaw: number): void {
  const ahead = -HIP * Math.sin(back);
  body.position.set(Math.sin(yaw) * ahead, height / root.scale.y - HIP * Math.cos(back), Math.cos(yaw) * ahead);
  body.rotation.x = back;
}

export function bendLegs({ posture: { back, thigh, shin } }: Seated): { readonly leg: number; readonly knee: number } {
  return { leg: thigh - back, knee: shin - thigh };
}

export function headDrop({ height }: Seated, { root }: Figure): number {
  return height - HIP * root.scale.y;
}
