import type { OfficeLayout } from "@t3-office/protocol";
import { type BuiltOfficeWorld, toLayoutX, toLayoutY } from "../office3dBuilder.ts";
import { sampleSkateparkGround, sampleSkateparkSurface } from "../skatepark3d.ts";
import { GROUND_FLOOR, type Standing } from "../world/floors.ts";
import type { Place } from "../world/place.ts";

export type OfficeFloors = Pick<BuiltOfficeWorld, "sampleFloorY">;

export interface GroundWorld {
  readonly offices: readonly OfficeFloors[];
  readonly exterior: Pick<Place, "sampleGroundY" | "floors"> | null;
  readonly layout: OfficeLayout;
}

const LAWN_Y = -0.36;

function highestUnderRamps({ offices, layout }: GroundWorld, x: number, z: number, outdoors: number): number {
  return Math.max(
    ...offices.map((office) => office.sampleFloorY(x, z) ?? -Infinity),
    sampleSkateparkGround(x, z, layout) ?? -Infinity,
    outdoors,
  );
}

export function sampleGroundUnderRamps(world: GroundWorld, x: number, z: number): number {
  return highestUnderRamps(world, x, z, world.exterior?.sampleGroundY(x, z) ?? LAWN_Y);
}

export function sampleFloorUnder(world: GroundWorld, x: number, y: number, z: number, clock: number): number {
  return highestUnderRamps(world, x, z, world.exterior?.floors.under(x, y, z, clock).y ?? LAWN_Y) + sampleSkateparkSurface(toLayoutX(x), toLayoutY(z), world.layout).surfaceY;
}

export function sampleFloorOf(world: GroundWorld, standing: Standing, clock: number): number {
  return world.exterior && standing.floor !== GROUND_FLOOR ? world.exterior.floors.levelOf(standing, clock) : sampleGroundUnderRamps(world, standing.x, standing.z);
}

export function sampleFloorUnderway(world: GroundWorld, at: Pick<Standing, "x" | "z">, to: Standing, before: number, clock: number): number {
  return world.exterior?.floors.levelUnderway(at, to, before, clock) ?? sampleGroundUnderRamps(world, at.x, at.z);
}

export function sampleGroundHeight(world: GroundWorld, x: number, z: number): number {
  return sampleGroundUnderRamps(world, x, z) + sampleSkateparkSurface(toLayoutX(x), toLayoutY(z), world.layout).surfaceY;
}
