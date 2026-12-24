import { TOWN_SEAT } from "@t3-office/protocol";
import type { ThingHint } from "../things/thingHands.ts";
import { perchOn } from "./perches.ts";
import type { Placement } from "./plan.ts";
import { type Posture, SEAT_POSES } from "./seatPoses.ts";

const REACH = 1.35;
const FACING_COUNTS = 0.5;
const NEIGHBOURS = [-1, 0, 1] as const;

export interface Seated {
  readonly floor: number;
  readonly height: number;
  readonly posture: Posture;
}

export interface TownSeat extends Seated {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

const cellOf = (at: number) => Math.floor(at / REACH);
const keyOf = (column: number, line: number) => `${column}:${line}`;

export class TownSeats {
  readonly #byId = new Map<string, TownSeat>();
  readonly #cells = new Map<string, TownSeat[]>();

  constructor(placements: readonly Placement[]) {
    for (const { name, perch, spot: { x, y, z, rotY } } of perchOn(SEAT_POSES, placements)) {
      const seat = { id: TOWN_SEAT + name, x, z, yaw: rotY, floor: y - perch.at[1], height: perch.at[1], posture: perch.posture };
      this.#byId.set(seat.id, seat);
      const key = keyOf(cellOf(x), cellOf(z));
      const cell = this.#cells.get(key);
      if (cell) cell.push(seat);
      else this.#cells.set(key, [seat]);
    }
  }

  get all(): readonly TownSeat[] {
    return [...this.#byId.values()];
  }

  get(id: string): TownSeat | null {
    return this.#byId.get(id) ?? null;
  }

  nearest(x: number, z: number, angle: number, isTaken: (id: string) => boolean): TownSeat | null {
    let best: TownSeat | null = null;
    let least = Infinity;
    for (const column of NEIGHBOURS) for (const line of NEIGHBOURS) for (const seat of this.#cells.get(keyOf(cellOf(x) + column, cellOf(z) + line)) ?? []) {
      const [dx, dz] = [seat.x - x, seat.z - z];
      const away = Math.hypot(dx, dz);
      if (away > REACH || isTaken(seat.id)) continue;
      const score = away - ((dx * Math.sin(angle) + dz * Math.cos(angle)) / Math.max(0.05, away)) * FACING_COUNTS;
      if (score < least) [best, least] = [seat, score];
    }
    return best;
  }
}

export function hintToSit({ x, z, floor, height, posture: { verb } }: TownSeat): ThingHint {
  return { at: [x, floor + height + 0.75, z], keys: [["E", verb]] };
}
