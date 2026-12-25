import type { Opening } from "../masonry.ts";
import type { Building } from "../plan.ts";
import { seeded } from "../random.ts";
import { DOOR_ZONE } from "../site.ts";
import { gateOf } from "./groundPlan.ts";

export const BACK_REVEAL = 0.14;
const ELBOW_ROOM = 2;
const SHED_ROOM = 4.5;
const NARROWEST = 1.4;
const LATERAL = 0.2;
const NEARBY = 48;

export interface Shed {
  readonly x: number;
  readonly w: number;
  readonly d: number;
  readonly h: number;
}

export interface Yard {
  readonly side: number;
  readonly door: Opening;
  readonly kitchen: Opening;
  readonly entry: Opening;
  readonly gate: Opening | null;
  readonly shed: Shed | null;
}

export function roomBehind(b: Building, buildings: readonly Building[]): number {
  const cos = Math.cos(b.rotY);
  const sin = Math.sin(b.rotY);
  let room = Infinity;
  for (let at = 0; at < buildings.length; at += 1) {
    const other = buildings[at]!;
    if (other === b || Math.abs(other.x - b.x) + Math.abs(other.z - b.z) > NEARBY) continue;
    const turnCos = Math.abs(Math.cos(other.rotY - b.rotY));
    const turnSin = Math.abs(Math.sin(other.rotY - b.rotY));
    const dx = other.x - (Math.sin(other.rotY) * other.d) / 2 - b.x;
    const dz = other.z - (Math.cos(other.rotY) * other.d) / 2 - b.z;
    const reach = (b.w + turnCos * other.w + turnSin * other.d) / 2 - LATERAL;
    const gap = -(dx * sin + dz * cos) - b.d - (turnSin * other.w + turnCos * other.d) / 2;
    if (Math.abs(dx * cos - dz * sin) < reach && gap > -b.d / 2) room = Math.min(room, gap);
  }
  return room;
}

export function isYard(room: number): boolean {
  return room > ELBOW_ROOM;
}

export function planYard(b: Building): Yard {
  const { w, seed } = b;
  const rnd = seeded(seed + 11);
  const side = rnd() < 0.5 ? -1 : 1;
  const door: Opening = { x: side * (w / 2 - 0.9), y: 0, w: 0.94, h: 2.1 };
  const kitchen: Opening = { x: -side * (w / 2 - 1.1), y: 1.05, w: 1.2, h: 1.2 };
  const entry: Opening = { x: side * (w / 2 - 1.1), y: DOOR_ZONE, w: 0.86, h: 2.05 };
  const gate = gateOf(b);
  const between = Math.abs(door.x - kitchen.x) - (door.w + kitchen.w) / 2 - 0.9;
  const hasShed = gate === null && between > NARROWEST && rnd() < 0.5;
  const shed: Shed | null = hasShed ? { x: (door.x - (side * door.w) / 2 + kitchen.x + (side * kitchen.w) / 2) / 2, w: Math.min(2, between), d: 1.15, h: 2 } : null;
  return { side, door, kitchen, entry, gate, shed };
}

export function isReachedFromYard({ address, sign }: Building): boolean {
  return address !== null && sign >= 0;
}

export function fitsShed(room: number): boolean {
  return room > SHED_ROOM;
}
