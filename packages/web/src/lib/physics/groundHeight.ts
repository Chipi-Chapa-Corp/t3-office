import type { OfficeLayout } from "@t3-office/protocol";
import { type BuiltOfficeWorld, toLayoutX, toLayoutY } from "../office3dBuilder.ts";
import { sampleSkateparkGround, sampleSkateparkSurface } from "../skatepark3d.ts";
import type { Place } from "../world/place.ts";

export type OfficeFloors = Pick<BuiltOfficeWorld, "sampleFloorY">;

export interface GroundWorld {
  readonly offices: readonly OfficeFloors[];
  readonly exterior: Pick<Place, "sampleGroundY"> | null;
  readonly layout: OfficeLayout;
}

const LAWN_Y = -0.36;

export function sampleGroundUnderRamps({ offices, exterior, layout }: GroundWorld, x: number, z: number): number {
  return Math.max(
    ...offices.map((office) => office.sampleFloorY(x, z) ?? -Infinity),
    sampleSkateparkGround(x, z, layout) ?? -Infinity,
    exterior?.sampleGroundY(x, z) ?? LAWN_Y,
  );
}

export function sampleGroundHeight(world: GroundWorld, x: number, z: number): number {
  return sampleGroundUnderRamps(world, x, z) + sampleSkateparkSurface(toLayoutX(x), toLayoutY(z), world.layout).surfaceY;
}
