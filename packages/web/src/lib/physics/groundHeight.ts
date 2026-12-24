import type { OfficeLayout } from "@t3-office/protocol";
import type { BuiltExteriorWorld } from "../exteriorWorld3d.ts";
import { type BuiltOfficeWorld, toLayoutX, toLayoutY } from "../office3dBuilder.ts";
import { sampleSkateparkGround, sampleSkateparkSurface } from "../skatepark3d.ts";

export interface GroundWorld {
  readonly office: Pick<BuiltOfficeWorld, "sampleFloorY"> | null;
  readonly exterior: Pick<BuiltExteriorWorld, "sampleGroundY"> | null;
  readonly layout: OfficeLayout;
}

const LAWN_Y = -0.36;

export function sampleGroundUnderRamps({ office, exterior, layout }: GroundWorld, x: number, z: number): number {
  return Math.max(
    office?.sampleFloorY(x, z) ?? LAWN_Y,
    sampleSkateparkGround(x, z, layout) ?? LAWN_Y,
    exterior?.sampleGroundY(x, z) ?? LAWN_Y,
  );
}

export function sampleGroundHeight(world: GroundWorld, x: number, z: number): number {
  return sampleGroundUnderRamps(world, x, z) + sampleSkateparkSurface(toLayoutX(x), toLayoutY(z), world.layout).surfaceY;
}
