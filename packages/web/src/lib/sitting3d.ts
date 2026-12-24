import type { FurnitureKind } from "@t3-office/protocol";
import { getSeatHeight } from "./collisions.ts";
import type { Skeleton } from "./people/skeleton.ts";
import { UPRIGHT } from "./world/seatPoses.ts";
import type { Seated } from "./world/seats.ts";
import type { Sway } from "./world/sways.ts";

const HIP = 0.679;
const KICK = 1.3;

type Figure = Pick<Skeleton, "root" | "body">;

export function sitOnFurniture(kind: FurnitureKind): Seated {
  return { floor: 0, height: getSeatHeight(kind), posture: UPRIGHT };
}

export function lowerOnto({ height, posture: { back } }: Seated, { root, body }: Figure, yaw: number, sway: Sway): void {
  const lean = back + sway.lean;
  const [side, ahead] = [sway.side / root.scale.y, sway.ahead / root.scale.y - HIP * Math.sin(lean)];
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  body.position.set(sin * ahead + cos * side, (height + sway.lift) / root.scale.y - HIP * Math.cos(lean), cos * ahead - sin * side);
  body.rotation.x = lean;
}

export function bendLegs({ posture: { back, thigh, shin } }: Seated, { lean }: Sway): { readonly leg: number; readonly knee: number } {
  return { leg: thigh - back, knee: shin - thigh + lean * KICK };
}

export function headDrop({ height }: Seated, { root }: Figure): number {
  return height - HIP * root.scale.y;
}
