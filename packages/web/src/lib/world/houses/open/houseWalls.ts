import { type Collider, createCollider, UNDER_THE_STREET, WORLD_SCALE } from "@t3-office/protocol";
import { type Building, type Quad, toWorldSpot } from "../../plan.ts";
import { eavesOf } from "../house.ts";
import type { Tenants } from "./addresses.ts";
<<<<<<< feature/yard-stairs
import { fenceYardStair, planYardStair } from "../yardStair.ts";
=======
import { thingsIn } from "./hallThings.ts";
>>>>>>> feature/hall-craft
import { layStairs } from "../houseFloors.ts";
import { type Doorway, type HousePlan, PARTITION, type Storey, THICK } from "../housePlan.ts";

const RELIEF = { front: 0.14, back: 0.1 } as const;
const NEWEL = 0.05;
const UNDERFOOT = 0.3;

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

export function wallsOf(building: Building, { storeys, stair, flats }: HousePlan, tenants: Tenants): Collider[] {
  const { w, d } = building;
  const half = w / 2;
  const whole: Reach = [UNDER_THE_STREET, eavesOf(building)];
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
  const underEntry = { ...sides.yard, x0: stair.entry.x - stair.entry.w / 2, x1: stair.entry.x + stair.entry.w / 2, bottom: UNDER_THE_STREET, top: storeys[stair.entry.storey]!.y - UNDERFOOT };
  const perch = stair.from === "yard" ? [underEntry, ...fenceYardStair(planYardStair(building))].map(({ bottom, top, ...quad }) => raiseWall(building, quad, [bottom, top])) : [];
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
  const { up, down } = layStairs(stair);
  const cupboard = { x0: Math.min(down.x0, up.x1), x1: Math.max(down.x1, up.x0), z0: down.z0 - NEWEL, z1: down.z1 + NEWEL };
  const [{ y }, above] = storeys.slice(stair.lowest) as [Storey, Storey];
<<<<<<< feature/yard-stairs
  return [...outer, closed, ...entered, ...perch, ...inner, raiseWall(building, cupboard, [y, (y + above.y) / 2])];
=======
  const things = stair.from === "street" ? thingsIn(stair).map(({ cover, h }) => raiseWall(building, cover, [y, y + h])) : [];
  return [...outer, ...front, ...inner, ...things, raiseWall(building, cupboard, [y, (y + above.y) / 2])];
>>>>>>> feature/hall-craft
}
