import type { Piece, RoomLight } from "../../venue.ts";
import type { Vec } from "../../../world/sculptor.ts";
import { across, APOTHEM, CEILING, DOOR, REACH, SHELF_AT, SIDES, turnOf, WALL, wayTo, STEP } from "./plan.ts";

const NOWHERE: Vec = [0, -20, 0];

export const EVERY_SIDE = Array.from({ length: SIDES }, (_, side) => side);
export const SLOTS: readonly Vec[] = [[0, 0, 0], ...EVERY_SIDE.map((side) => wayTo(side, STEP))];
export const LAMP_UP = 2.3;
export const CHAIN_AT: Vec = [-0.36, LAMP_UP - 0.12, 0.1];

export const RISING = ["drifts", "candles", "clocks", "stacks", "dust"] as const;
export type Rising = (typeof RISING)[number];

export type WingPart =
  | "chain"
  | `page-${number}`
  | `books-${number}-${number}`
  | `upper-${number}-${number}`
  | `growth-${number}-${number}`
  | `pendulum-${number}`
  | `${"crown" | "lamp" | "water" | "stars" | Rising}-${number}`;

export function plus(a: Vec, b: Vec): Vec {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function booksAt(slot: number, bay: number): Piece {
  const side = Math.floor(bay / 2);
  const turn = turnOf(side);
  const aside = bay % 2 ? SHELF_AT : -SHELF_AT;
  const at = plus(plus(SLOTS[slot]!, wayTo(side, APOTHEM)), [aside * Math.cos(turn), 0, -aside * Math.sin(turn)]);
  return { asset: (bay + slot) % 3 ? "wing_books" : "wing_more_books", at, turn };
}

export function wallAt(asset: string, slot: number, side: number): Piece {
  return { asset, at: plus(SLOTS[slot]!, wayTo(side, APOTHEM)), turn: turnOf(side) };
}

export function doorAt(slot: number, side: number): Piece {
  const at = plus(plus(SLOTS[slot]!, wayTo(side, APOTHEM + WALL)), [0, DOOR.height - 0.04, 0]);
  return { asset: "wing_page", at, turn: turnOf(side) };
}

function columns(slot: number): Piece[] {
  return EVERY_SIDE.map((side): Piece => {
    const angle = turnOf(side) + Math.PI / 6;
    return { asset: "wing_column", at: plus(SLOTS[slot]!, [-Math.sin(angle) * (REACH - 0.22), 0, -Math.cos(angle) * (REACH - 0.22)]) };
  });
}

function doorsBeyond(): Piece[] {
  const doors = new Map<string, Piece>();
  for (const slot of EVERY_SIDE.map((side) => side + 1)) {
    for (const side of EVERY_SIDE) {
      if (side === across(slot - 1)) continue;
      const door = doorAt(slot, side);
      doors.set(door.at.map((x) => Math.round(x * 10)).join(), { ...door, scale: [1, DOOR.height, 1] });
    }
  }
  return [...doors.values()];
}

export function wingPieces(): Piece[] {
  const beyond = doorsBeyond();
  const doors = [...EVERY_SIDE.map((side) => doorAt(0, side)), ...beyond];
  return [
    ...SLOTS.flatMap((at, slot): Piece[] => [
      { asset: "wing_floor", at },
      { asset: "wing_desk", at },
      ...EVERY_SIDE.map((side) => wallAt("wing_side", slot, side)),
      ...columns(slot),
    ]),
    ...SLOTS.slice(1).map((at): Piece => ({ asset: "wing_chain", at: plus(at, CHAIN_AT) })),
    ...doors.map((door): Piece => ({ ...door, asset: "wing_roller" })),
    ...beyond,
  ];
}

export function wingMoving(): Record<WingPart, Piece> {
  const parts: [WingPart, Piece][] = [["chain", { asset: "wing_chain", at: CHAIN_AT }]];
  for (const side of EVERY_SIDE) {
    parts.push([`page-${side}`, doorAt(0, side)], [`pendulum-${side}`, { asset: "wing_pendulum", at: NOWHERE }]);
  }
  SLOTS.forEach((at, slot) => {
    for (let bay = 0; bay < SIDES * 2; bay += 1) parts.push([`books-${slot}-${bay}`, booksAt(slot, bay)]);
    for (const side of EVERY_SIDE) {
      parts.push([`upper-${slot}-${side}`, wallAt("wing_upper", slot, side)], [`growth-${slot}-${side}`, wallAt("wing_growth", slot, side)]);
    }
    parts.push([`crown-${slot}`, { asset: "wing_crown", at: plus(at, [0, CEILING.usual, 0]) }]);
    parts.push([`lamp-${slot}`, { asset: "wing_lamp", at: plus(at, [0, LAMP_UP, 0]) }]);
    for (const part of ["water", "stars", ...RISING] as const) parts.push([`${part}-${slot}`, { asset: `wing_${part}`, at: NOWHERE }]);
  });
  return Object.fromEntries(parts) as Record<WingPart, Piece>;
}

export function wingLights(): RoomLight[] {
  return SLOTS.map((at) => ({ at: plus(at, [0, LAMP_UP - 0.25, 0]), reach: 6.5, color: 0xffd7a4, strength: 1 }));
}
