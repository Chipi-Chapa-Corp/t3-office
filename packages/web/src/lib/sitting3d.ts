import type { FurnitureKind } from "@t3-office/protocol";
import { getSeatHeight } from "./collisions.ts";
import type { Skeleton } from "./people/skeleton.ts";
import { UPRIGHT } from "./world/seatPoses.ts";
import type { Seated } from "./world/seats.ts";
import type { Sway } from "./world/sways.ts";

export const HIP = 0.679;
const KICK = 1.3;

type Figure = Pick<Skeleton, "root" | "body">;

export function sitOnFurniture(kind: FurnitureKind): Seated {
  return { floor: 0, height: getSeatHeight(kind), posture: UPRIGHT };
}

const hipsOn = ({ height }: Seated, { root }: Figure) => height ?? HIP * root.scale.y;

export function lowerOnto(seat: Seated, figure: Figure, yaw: number, sway: Sway): void {
  const { root, body } = figure;
  const lean = seat.posture.back + sway.lean;
  const [side, ahead] = [sway.side / root.scale.y, sway.ahead / root.scale.y - HIP * Math.sin(lean)];
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  body.position.set(sin * ahead + cos * side, (hipsOn(seat, figure) + sway.lift) / root.scale.y - HIP * Math.cos(lean), cos * ahead - sin * side);
  body.rotation.x = lean;
}

export function bendLegs({ posture: { back, thigh, shin } }: Seated, { lean }: Sway): { readonly leg: number; readonly knee: number } {
  return { leg: thigh - back, knee: shin - thigh + lean * KICK };
}

export function headDrop(seat: Seated, figure: Figure): number {
  return hipsOn(seat, figure) - HIP * figure.root.scale.y;
}
