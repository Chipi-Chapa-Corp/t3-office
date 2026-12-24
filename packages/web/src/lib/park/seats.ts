import { type FurnitureKind, parkSeatId } from "@t3-office/protocol";
import type * as THREE from "three";
import { getSeatHeight } from "../collisions.ts";
import type { ThingHint } from "../things/thingHands.ts";
import type { Placement } from "../world/plan.ts";

const HIP = 0.76;
const REACH = 1.35;
const FACING_COUNTS = 0.5;

interface Posture {
  readonly verb: string;
  readonly back: number;
  readonly thigh: number;
  readonly shin: number;
  readonly arm: number;
  readonly elbow: number;
}

const POSTURES = {
  upright: { verb: "Sit down", back: 0, thigh: -1.44, shin: 0, arm: -0.22, elbow: -0.68 },
  reclined: { verb: "Lean back", back: -0.56, thigh: -1.72, shin: -0.4, arm: -0.3, elbow: -0.75 },
  lying: { verb: "Lie down", back: -1.3, thigh: -1.8, shin: -1.85, arm: -2.75, elbow: -2.1 },
  grounded: { verb: "Sit down", back: -0.24, thigh: -2.15, shin: -0.6, arm: 0.62, elbow: 0 },
} as const satisfies Readonly<Record<string, Posture>>;

export interface Seated {
  readonly floor: number;
  readonly height: number;
  readonly posture: Posture;
}

export interface ParkSeat extends Seated {
  readonly id: string;
  readonly asset: string;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

interface Slot {
  readonly side: number;
  readonly ahead: number;
  readonly height: number;
  readonly turn: number;
  readonly posture: Posture;
}

const slot = (side: number, ahead: number, height: number, turn = 0, posture: Posture = POSTURES.upright): Slot => ({ side, ahead, height, turn, posture });
const tier = (radius: number, height: number) => [0.8, 1.19, Math.PI / 2, 1.95, 2.34].map((angle) => slot(Math.cos(angle) * radius, -Math.sin(angle) * radius, height, Math.atan2(-Math.cos(angle), Math.sin(angle))));

const SLOTS: Readonly<Record<string, readonly Slot[]>> = {
  bench: [slot(-0.42, 0.04, 0.475), slot(0.42, 0.04, 0.475)],
  picnic_table: [-0.45, 0.45].flatMap((side) => [slot(side, 0.68, 0.48, Math.PI), slot(side, -0.68, 0.48)]),
  cafe_set: [-1, 1].map((side) => slot(side * 0.76, 0, 0.48, side * (0.18 - Math.PI / 2))),
  log_seat: [slot(-0.4, 0, 0.43), slot(0.4, 0, 0.43)],
  deck_chair: [slot(0, 0.07, 0.46, 0, POSTURES.reclined)],
  hammock: [slot(0.3, 0, 0.64, Math.PI / 2, POSTURES.lying)],
  picnic_blanket: [slot(-0.62, 0.55, 0.13, 0.5, POSTURES.grounded), slot(0.72, -0.35, 0.13, -1.1, POSTURES.grounded)],
  sitting_steps: [...tier(1.68, 0.38), ...tier(2.36, 0.76)],
  bleacher: [0.425, 0.805, 1.185].flatMap((height, row) => [-1.7, -0.6, 0.6, 1.7].map((side) => slot(side, 0.12 - row * 0.625, height))),
  swing_set: [slot(-0.7, -0.1, 0.62), slot(0.7, -0.1, 0.62)],
};

export function sitOnFurniture(kind: FurnitureKind): Seated {
  return { floor: 0, height: getSeatHeight(kind), posture: POSTURES.upright };
}

export function lowerOnto(pivot: THREE.Object3D, yaw: number, { height, posture: { back } }: Seated, sway: number): void {
  const ahead = -HIP * Math.sin(back);
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  pivot.position.set(sin * ahead + cos * sway, height - HIP * Math.cos(back), cos * ahead - sin * sway);
  pivot.rotation.x = back;
}

export function bendLegs({ posture: { back, thigh, shin } }: Seated): { readonly leg: number; readonly knee: number } {
  return { leg: thigh - back, knee: shin - thigh };
}

export function headDrop({ height }: Seated): number {
  return height - HIP;
}

export class ParkSeats {
  readonly #seats = new Map<string, ParkSeat>();

  constructor(placements: readonly Placement[]) {
    const seen = new Map<string, number>();
    for (const { asset, x, y, z, rotY } of placements) {
      const slots = SLOTS[asset];
      if (!slots) continue;
      const nth = (seen.get(asset) ?? 0) + 1;
      seen.set(asset, nth);
      const [sin, cos] = [Math.sin(rotY), Math.cos(rotY)];
      for (const [i, { side, ahead, height, turn, posture }] of slots.entries()) {
        const id = parkSeatId(`${asset}-${nth}-${i + 1}`);
        this.#seats.set(id, { id, asset, x: x + side * cos + ahead * sin, z: z - side * sin + ahead * cos, floor: y, height, yaw: rotY + turn, posture });
      }
    }
  }

  get(id: string): ParkSeat | null {
    return this.#seats.get(id) ?? null;
  }

  values(): IterableIterator<ParkSeat> {
    return this.#seats.values();
  }

  nearest(x: number, z: number, angle: number, taken: ReadonlySet<string | null>): ParkSeat | null {
    let best: ParkSeat | null = null;
    let least = Infinity;
    for (const seat of this.#seats.values()) {
      const [dx, dz] = [seat.x - x, seat.z - z];
      const away = Math.hypot(dx, dz);
      if (away > REACH || taken.has(seat.id)) continue;
      const score = away - ((dx * Math.sin(angle) + dz * Math.cos(angle)) / Math.max(0.05, away)) * FACING_COUNTS;
      if (score < least) [best, least] = [seat, score];
    }
    return best;
  }
}

export function hintSeat({ x, z, floor, height, posture: { verb } }: ParkSeat): ThingHint {
  return { at: [x, floor + height + 0.75, z], keys: [["E", verb]] };
}
