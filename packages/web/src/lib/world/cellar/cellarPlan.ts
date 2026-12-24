import { type Collider, createCollider, WORLD_SCALE } from "@t3-office/protocol";
import { HOUSE_DEPTH } from "../houseRow.ts";
import { BLOCK_Y, GROUND_Y } from "../levels.ts";
import { boundsOf, type Building, type Footing, type Quad, type Room, toLocalSpot, toWorldSpot } from "../plan.ts";
import { SHOP } from "../shopPlan.ts";

const DEPTH = 2.95;
const BEHIND_THE_HOUSE = 1.7;
const WALL_TOP = 6;
const FRONT_RELIEF = 0.14;
const LEAF_GAP = 0.02;
const OVER_THE_RIM = 0.3;
const STEEPEST = 1.36;
export const ANY_PITCH = -Math.PI / 2;

export const STAIRS = { width: 1.36, lead: 0.15, tread: 0.26, risers: 17, landing: 1.55, wall: 0.18, depth: DEPTH } as const;
export const LAWN_OVER_FLOOR = DEPTH - (BLOCK_Y - GROUND_Y);
const RUN = STAIRS.lead + STAIRS.tread * (STAIRS.risers - 1);
export const WELL = { length: RUN + STAIRS.landing, rise: DEPTH / STAIRS.risers, landingFrom: RUN } as const;
export const WELL_WIDTH = STAIRS.width + STAIRS.wall;
export const CABINET = { x: WELL_WIDTH + 0.36, halfWidth: 0.32 } as const;
export const HATCH = { width: 1.24, height: 2.05, out: -(RUN + STAIRS.landing / 2) } as const;

export interface Cellar extends Room {
  readonly well: Quad;
}

export function digCellar(building: Building): Cellar {
  const { x, z, rotY, w } = building;
  return {
    building,
    x,
    y: BLOCK_Y - DEPTH,
    z,
    rotY,
    halfWidth: w / 2 - SHOP.wall,
    back: -(HOUSE_DEPTH + BEHIND_THE_HOUSE),
    well: boundsOf(building, [w / 2, w / 2 + WELL_WIDTH - 0.04], [-WELL.length - STAIRS.wall + 0.04, -0.04]),
  };
}

export function isInCellar(cellar: Cellar, x: number, z: number): boolean {
  const { across, out } = toLocalSpot(cellar, x, z);
  const isInDoorway = Math.abs(out - HATCH.out) < HATCH.width / 2 && across >= cellar.halfWidth && across < cellar.building.w / 2;
  return isInDoorway || (Math.abs(across) < cellar.halfWidth && out < SHOP.front && out > cellar.back);
}

export function cellarLevelAt(cellar: Cellar, x: number, z: number): number | null {
  if (isInCellar(cellar, x, z)) return cellar.y;
  const { across, out } = toLocalSpot(cellar, x, z);
  const beside = across - cellar.building.w / 2;
  if (beside < 0 || beside > WELL_WIDTH || out > 0 || -out > WELL.length + STAIRS.wall) return null;
  const steps = -out < STAIRS.lead ? 0 : Math.floor((-out - STAIRS.lead) / STAIRS.tread) + 1;
  return BLOCK_Y - Math.min(STAIRS.risers, steps) * WELL.rise;
}

export function leastPitchOnSteps(cellar: Cellar, eye: { readonly x: number; readonly y: number; readonly z: number }, yaw: number): number {
  const { across, out } = toLocalSpot(cellar, eye.x, eye.z);
  const way = toLocalSpot({ x: 0, z: 0, rotY: cellar.rotY }, Math.sin(yaw), Math.cos(yaw));
  const beside = across - cellar.building.w / 2;
  const toSide = (way.across > 0 ? STAIRS.width - beside : beside) / Math.abs(way.across);
  const toEnd = (way.out > 0 ? -out : WELL.length + out) / Math.abs(way.out);
  return Math.min(STEEPEST, Math.atan2(BLOCK_Y + OVER_THE_RIM - eye.y, Math.max(0.1, Math.min(toSide, toEnd))));
}

export function moveWithCellar(from: Cellar, to: Cellar, spot: Pick<Footing, "x" | "z">): Pick<Footing, "x" | "z"> {
  if (cellarLevelAt(from, spot.x, spot.z) === null) return spot;
  const { across, out } = toLocalSpot(from, spot.x, spot.z);
  return toWorldSpot(to, across, out);
}

export function hatchOf(cellar: Cellar): Footing {
  return { ...toWorldSpot(cellar, cellar.building.w / 2 - SHOP.wall / 2, HATCH.out), rotY: cellar.rotY + Math.PI / 2 };
}

export function hingeOf(cellar: Cellar): Footing {
  const hatch = hatchOf(cellar);
  return { ...hatch, ...toWorldSpot(hatch, -HATCH.width / 2 + LEAF_GAP, 0) };
}

export function collideCellar({ building, halfWidth, back }: Cellar): Collider[] {
  const half = building.w / 2;
  const [near, far] = [HATCH.out + HATCH.width / 2, HATCH.out - HATCH.width / 2];
  const wall = (x0: number, x1: number, z0: number, z1: number) => {
    const { x, z } = toWorldSpot(building, (x0 + x1) / 2, (z0 + z1) / 2);
    return createCollider(x / WORLD_SCALE, z / WORLD_SCALE, (x1 - x0) / 2 / WORLD_SCALE, (z1 - z0) / 2 / WORLD_SCALE, WALL_TOP, building.rotY);
  };
  return [
    wall(-half, -halfWidth, back - SHOP.wall, FRONT_RELIEF),
    wall(-half, half, back - SHOP.wall, back),
    wall(-half, half, SHOP.front, FRONT_RELIEF),
    wall(halfWidth, half, near, FRONT_RELIEF),
    wall(halfWidth, half, back - SHOP.wall, far),
    wall(half + STAIRS.width, half + WELL_WIDTH, -WELL.length - STAIRS.wall, 0),
    wall(half, half + WELL_WIDTH, -WELL.length - STAIRS.wall, -WELL.length),
  ];
}
