import { BODY_SLAB } from "@t3-office/protocol";
import { flat, type FloorPiece } from "../floors.ts";
import type { Building, Quad } from "../plan.ts";
import { DOOR_ZONE } from "../site.ts";
import { planYard } from "./yard.ts";

export const RAILING = 0.95;
export const GRATE = { w: 2.4, d: 1.6 } as const;
export const IRON_TREAD = { w: 0.25, d: 0.95 } as const;
const RISERS = 17;
const FOOT_ROOM = 0.35;
const EDGE = 0.05;
const SHOULDERS = 0.45;
const RAIL = 0.06;
const GROUPED = 2;

export interface Barrier extends Quad {
  readonly bottom: number;
  readonly top: number;
}

export interface YardStair {
  readonly side: number;
  readonly landing: Quad;
  readonly flight: Quad;
  readonly riser: number;
  readonly treads: number;
}

export function fitsYardStair({ w }: Building): boolean {
  return w >= GRATE.w + FOOT_ROOM + EDGE + (RISERS - 1) * 0.225;
}

export function planYardStair(b: Building): YardStair {
  const side = -planYard(b).side;
  const treads = RISERS - 1;
  const [edge, wall] = [side * (b.w / 2 - EDGE), -b.d];
  const from = edge - side * GRATE.w;
  const to = from - side * treads * Math.min(IRON_TREAD.w, (b.w - GRATE.w - FOOT_ROOM - EDGE) / treads);
  const across = (a: number, c: number) => ({ x0: Math.min(a, c), x1: Math.max(a, c) });
  return {
    side,
    landing: { ...across(edge, from), z0: wall - GRATE.d, z1: wall },
    flight: { ...across(from, to), z0: wall - IRON_TREAD.d, z1: wall },
    riser: DOOR_ZONE / RISERS,
    treads,
  };
}

export function floorYardStair({ side, landing, flight, riser, treads }: YardStair): readonly FloorPiece[] {
  const [low, high] = [riser, riser * treads];
  const [left, right] = side > 0 ? [low, high] : [high, low];
  return [flat(landing, DOOR_ZONE), { quad: flight, rise: [left, right, left, right], treads }];
}

export function treadsOf({ side, flight, riser, treads }: YardStair): readonly (Quad & { readonly top: number })[] {
  const deep = (flight.x1 - flight.x0) / treads;
  const foot = side > 0 ? flight.x0 : flight.x1;
  return Array.from({ length: treads }, (_, i) => {
    const [a, b] = [foot + side * i * deep, foot + side * (i + 1) * deep];
    return { x0: Math.min(a, b), x1: Math.max(a, b), z0: flight.z0, z1: flight.z1, top: riser * (i + 1) };
  });
}

export function fenceYardStair(stair: YardStair): readonly Barrier[] {
  const { side, landing, flight } = stair;
  const steps = treadsOf(stair);
  const [outer, inner] = side > 0 ? [landing.x1, landing.x0] : [landing.x0, landing.x1];
  const onLanding = { bottom: DOOR_ZONE - RAIL, top: DOOR_ZONE + RAILING };
  const upright = (x: number, z0: number, z1: number): Barrier => ({ x0: x - RAIL / 2, x1: x + RAIL / 2, z0, z1, ...onLanding });
  const banisters = steps.flatMap((step, i) => {
    if (i % GROUPED !== 0) return [];
    const last = steps[i + GROUPED - 1]!;
    return [{ x0: Math.min(step.x0, last.x0), x1: Math.max(step.x1, last.x1), z0: flight.z0 - RAIL, z1: flight.z0, bottom: Math.max(0, step.top - SHOULDERS), top: last.top + RAILING }];
  });
  return [
    { ...landing, z1: landing.z0, z0: landing.z0 - RAIL, ...onLanding },
    upright(outer, landing.z0, landing.z1),
    upright(inner, landing.z0, flight.z0 - RAIL),
    ...banisters,
    ...steps.filter(({ top }) => top > SHOULDERS && top < BODY_SLAB.to + SHOULDERS).map(({ top, ...quad }) => ({ ...quad, bottom: 0, top: top - SHOULDERS })),
  ];
}
