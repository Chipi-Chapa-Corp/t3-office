import { flat, type FloorPiece, type FloorPlan, slope } from "../floors.ts";
import { BLOCK_Y } from "../levels.ts";
import type { Building, Quad } from "../plan.ts";
<<<<<<< feature/yard-stairs
import { floorYardStair, planYardStair } from "./yardStair.ts";
=======
import { STAIR } from "./stairSize.ts";
>>>>>>> feature/hall-craft
import { planGround, STEP, type Stoop } from "./groundPlan.ts";
import { type Doorway, type HousePlan, PARTITION, type Stairwell, type Storey, THICK } from "./housePlan.ts";

const HALF_CLIMB = STAIR.risers / 2;

export interface StairLevel {
  readonly landing: Quad;
  readonly turn: Quad;
  readonly up: Quad;
  readonly down: Quad;
}

export function layStairs({ x0, x1, z0, z1, from }: Stairwell): StairLevel {
  const ends = { back: { x0, x1, z0, z1: z0 + STAIR.landing }, front: { x0, x1, z0: z1 - STAIR.landing, z1 } };
  const run = { z0: ends.back.z1, z1: ends.front.z0 };
  const [left, right] = [{ ...run, x0, x1: x0 + STAIR.flight }, { ...run, x0: x1 - STAIR.flight, x1 }];
  return from === "street" ? { landing: ends.front, turn: ends.back, up: left, down: right } : { landing: ends.back, turn: ends.front, up: right, down: left };
}

function climb({ from }: Stairwell, stairs: StairLevel, { y }: Storey, above: Storey): FloorPiece[] {
  const riser = (above.y - y) / STAIR.risers;
  const treads = HALF_CLIMB - 1;
  const flight = (quad: Quad, first: number, isTowardsTurn: boolean): FloorPiece => {
    const [low, high] = [y + riser * first, y + riser * (first + treads - 1)];
    const isHighAtBack = (from === "street") === isTowardsTurn;
    return { ...(isHighAtBack ? slope(quad, high, low) : slope(quad, low, high)), treads };
  };
  return [flight(stairs.up, 1, true), flat(stairs.turn, y + riser * HALF_CLIMB), flight(stairs.down, HALF_CLIMB + 1, false)];
}

function stepUp({ x, halfWidth, front, top }: Stoop): FloorPiece {
  const quad = { x0: x - halfWidth, x1: x + halfWidth, z0: 0, z1: front };
  const steps = Math.round(front / STEP.tread);
  return steps === 1 ? flat(quad, top) : { ...slope(quad, top, top / steps), treads: steps };
}

function threshold({ x, z, turn, w }: Doorway, deep: number): Quad {
  const [across, along] = [Math.abs(Math.cos(turn)) * w + Math.abs(Math.sin(turn)) * deep, Math.abs(Math.sin(turn)) * w + Math.abs(Math.cos(turn)) * deep];
  return { x0: x - across / 2, x1: x + across / 2, z0: z - along / 2, z1: z + along / 2 };
}

export function floorHouse(building: Building, { storeys, stair, flats }: HousePlan): FloorPlan {
  const { x, z, rotY } = building;
  const stairs = layStairs(stair);
  const levels = storeys.map((storey, floor) => ({ ...storey, floor })).slice(stair.lowest);
  const rooms = flats.flatMap(({ parts }) => parts).filter((part) => !stair.halls.includes(part));
  const inside = [
    ...rooms.map((part) => ({ ...part, x0: part.x0 - PARTITION, x1: part.x1 + PARTITION })),
    ...stair.halls.filter(({ z1 }) => z1 > stair.z1),
    ...flats.map(({ door }) => ({ ...threshold(door, PARTITION), storey: door.storey })),
  ];
  return {
    x,
    y: BLOCK_Y,
    z,
    rotY,
    pits: [],
    pieces: [
      ...(stair.from === "street" ? [stepUp(planGround(building).stoop)] : floorYardStair(planYardStair(building))),
      flat(threshold(stair.entry, THICK.street * 2), storeys[stair.entry.storey]!.y),
      ...inside.map(({ storey, ...quad }) => flat(quad, storeys[storey]!.y)),
      ...levels.map(({ y }) => flat(stairs.landing, y)),
      ...levels.slice(0, -1).flatMap((level) => climb(stair, stairs, level, storeys[level.floor + 1]!)),
    ],
  };
}
