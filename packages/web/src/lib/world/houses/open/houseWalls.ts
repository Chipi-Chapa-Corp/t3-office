import { type Collider, createCollider, UNDER_THE_STREET, WORLD_SCALE } from "@t3-office/protocol";
import { type Building, type Quad, toWorldSpot } from "../../plan.ts";
import { eavesOf } from "../house.ts";
import type { Tenants } from "./addresses.ts";
import { coverYardPerch } from "../yardPerch.ts";
import { fenceYardStair, planYardStair } from "../yardStair.ts";
import { thingsIn } from "./hallThings.ts";
import { layStairs, type StairLevel } from "../houseFloors.ts";
import { BANISTER, STAIR } from "../stairSize.ts";
import { type Doorway, type HousePlan, PARTITION, SLAB, type Storey, THICK } from "../housePlan.ts";

const RELIEF = { front: 0.14, back: 0.1 } as const;
const NEWEL = 0.05;
const RAIL = 0.02;

type Reach = readonly [bottom: number, top: number];

function raiseWall(building: Building, { x0, x1, z0, z1 }: Quad, [bottom, top]: Reach): Collider {
  const { x, z } = toWorldSpot(building, (x0 + x1) / 2, (z0 + z1) / 2);
  return { ...createCollider(x / WORLD_SCALE, z / WORLD_SCALE, (x1 - x0) / 2 / WORLD_SCALE, (z1 - z0) / 2 / WORLD_SCALE, top, building.rotY), bottom };
}

function pierce(building: Building, wall: Quad, [bottom, top]: Reach, doors: readonly Doorway[], floor: number): Collider[] {
  const isAlongDepth = wall.z1 - wall.z0 > wall.x1 - wall.x0;
  const strip = (from: number, to: number): Quad => (isAlongDepth ? { ...wall, z0: from, z1: to } : { ...wall, x0: from, x1: to });
  const parts: Collider[] = [];
  let [from, end] = isAlongDepth ? [wall.z0, wall.z1] : [wall.x0, wall.x1];
  for (const { at, w, h } of doors.map((door) => ({ ...door, at: isAlongDepth ? door.z : door.x })).toSorted((a, b) => a.at - b.at)) {
    parts.push(raiseWall(building, strip(from, at - w / 2), [bottom, top]), raiseWall(building, strip(at - w / 2, at + w / 2), [floor + h, top]));
    from = at + w / 2;
  }
  return [...parts, raiseWall(building, strip(from, end), [bottom, top])];
}

interface Barrier extends Quad {
  readonly bottom: number;
  readonly top: number;
}

function fenceStairs({ from }: HousePlan["stair"], { up, down }: StairLevel, y: number, above: number): Barrier[] {
  const [riser, half] = [(above - y) / STAIR.risers, STAIR.risers / 2];
  const middle = (Math.min(up.x1, down.x1) + Math.max(up.x0, down.x0)) / 2;
  const deep = (up.z1 - up.z0) / (half - 1);
  return [{ low: y, isHighAtBack: from === "street" }, { low: y + riser * half, isHighAtBack: from !== "street" }].flatMap(({ low, isHighAtBack }) =>
    Array.from({ length: half - 1 }, (_, i) => {
      const z0 = isHighAtBack ? up.z1 - deep * (i + 1) : up.z0 + deep * i;
      return { x0: middle - RAIL, x1: middle + RAIL, z0, z1: z0 + deep, bottom: low + riser * i, top: low + riser * (i + 1) + BANISTER };
    }),
  );
}

export function wallsOf(building: Building, { storeys, stair, flats }: HousePlan, tenants: Tenants): Collider[] {
  const { w, d } = building;
  const half = w / 2;
  const whole: Reach = [stair.from === "street" ? UNDER_THE_STREET : storeys[stair.lowest]!.y - SLAB, eavesOf(building)];
  const outer = [
    { x0: -half, x1: THICK.party - half, z0: -d, z1: 0 },
    { x0: half - THICK.party, x1: half, z0: -d, z1: 0 },
  ].map((wall) => raiseWall(building, wall, whole));
  const sides = {
    street: { x0: -half, x1: half, z0: -THICK.street, z1: RELIEF.front },
    yard: { x0: -half, x1: half, z0: -d - RELIEF.back, z1: THICK.street - d },
  };
  const entered = pierce(building, sides[stair.from], whole, [stair.entry], storeys[stair.entry.storey]!.y);
  const closed = raiseWall(building, sides[stair.from === "street" ? "yard" : "street"], whole);
  const perch = stair.from === "yard" ? [...fenceYardStair(planYardStair(building)), ...coverYardPerch(building)].map(({ bottom, top, ...quad }) => raiseWall(building, quad, [bottom, top])) : [];
  const inner = storeys.flatMap(({ y, height }, storey) => {
    if (storey < stair.lowest) return [];
    const reach: Reach = [y, y + height];
    const far = storey === 0 ? -THICK.street : stair.z1 + PARTITION;
    const doors = flats.filter(({ id }) => tenants[id]).map(({ door }) => door).filter((door) => door.storey === storey && Math.abs(Math.sin(door.turn)) > 0.5);
    const partitions = [stair.x0 - PARTITION, stair.x1]
      .filter((x) => x > THICK.party - half && x + PARTITION < half - THICK.party)
      .flatMap((x0) => pierce(building, { x0, x1: x0 + PARTITION, z0: stair.z0, z1: far }, reach, doors.filter(({ x }) => Math.abs(x - x0 - PARTITION / 2) < PARTITION), y));
    return storey === 0 ? partitions : [...partitions, raiseWall(building, { x0: stair.x0, x1: stair.x1, z0: stair.z1, z1: far }, reach)];
  });
  const stairs = layStairs(stair);
  const { up, down } = stairs;
  const rails = storeys.slice(stair.lowest, -1).flatMap(({ y }, i) => fenceStairs(stair, stairs, y, storeys[stair.lowest + i + 1]!.y)).map(({ bottom, top, ...quad }) => raiseWall(building, quad, [bottom, top]));
  const cupboard = { x0: Math.min(down.x0, up.x1), x1: Math.max(down.x1, up.x0), z0: down.z0 - NEWEL, z1: down.z1 + NEWEL };
  const [{ y }, above] = storeys.slice(stair.lowest) as [Storey, Storey];
  const things = stair.from === "street" ? thingsIn(stair).map(({ cover, h }) => raiseWall(building, cover, [y, y + h])) : [];
  return [...outer, closed, ...entered, ...perch, ...inner, ...rails, ...things, raiseWall(building, cupboard, [y, (y + above.y) / 2])];
}
