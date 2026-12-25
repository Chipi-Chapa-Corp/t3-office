import { isTownSeat, TOWN_SEAT } from "@t3-office/protocol";
import type { Offering } from "../offers/offer.ts";
import type { ThingHint } from "../things/thingHands.ts";
import { perchOn } from "./perches.ts";
import type { Placement } from "./plan.ts";
import { type Posture, SEAT_POSES, type SeatPose } from "./seatPoses.ts";
import type { Spot } from "./townPlan.ts";

const REACH = 1.35;
const FACING_COUNTS = 0.5;
const SLIDES_WITHIN = 14;
const SLIDE_RATE = 9;
const STANDING_HIPS = 0.68;
const FIXED: Spot = [0, 0];
const NEIGHBOURS = [-1, 0, 1] as const;
const GETS_OFF: ThingHint["keys"] = [["E", "Get off"], ["W", "Walk on"]];
const PULLS_CORD: ThingHint["keys"] = [["Space", "Pull the cord"]];

export interface Seated {
  readonly floor: number;
  readonly height: number | null;
  readonly posture: Posture;
}

export interface TownSeat extends Seated {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly moved: Spot;
  readonly rose: number;
}

export interface Carrier {
  isAboard(id: string): boolean;
  noticeNear(at: Spot): ThingHint | null;
  seatAt(id: string): TownSeat | null;
  seatNear(at: Spot, isTaken: (id: string) => boolean): TownSeat | null;
  seatBeyond(id: string, heading: number, isTaken: (id: string) => boolean): TownSeat | null;
  doorstep(id: string): Spot | null;
  lastStop(id: string): Spot;
  isOver(id: string): boolean;
}

const cellOf = (at: number) => Math.floor(at / REACH);
const keyOf = (column: number, line: number) => `${column}:${line}`;

export class TownSeats {
  readonly #byId = new Map<string, TownSeat>();
  readonly #cells = new Map<string, TownSeat[]>();

  constructor(placements: readonly Placement[], poses: Readonly<Record<string, readonly SeatPose[]>> = SEAT_POSES, prefix = TOWN_SEAT) {
    for (const { name, perch: { at, posture, step }, spot: { x, y, z, rotY } } of perchOn(poses, placements)) {
      const seat = { id: prefix + name, x, z, yaw: rotY, floor: y - at[1] + step, height: at[1] - step, posture, moved: FIXED, rose: 0 };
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

  nearest(x: number, z: number, angle: number, isFree: (seat: TownSeat) => boolean): TownSeat | null {
    let best: TownSeat | null = null;
    let least = Infinity;
    for (const column of NEIGHBOURS) for (const line of NEIGHBOURS) for (const seat of this.#cells.get(keyOf(cellOf(x) + column, cellOf(z) + line)) ?? []) {
      const [dx, dz] = [seat.x - x, seat.z - z];
      const away = Math.hypot(dx, dz);
      if (away > REACH || !isFree(seat)) continue;
      const score = away - ((dx * Math.sin(angle) + dz * Math.cos(angle)) / Math.max(0.05, away)) * FACING_COUNTS;
      if (score < least) [best, least] = [seat, score];
    }
    return best;
  }
}

export function slideOnto({ x, z }: { readonly x: number; readonly z: number }, seat: Pick<TownSeat, "x" | "z" | "moved">, dt: number): Spot {
  const [fromX, fromZ] = [x + seat.moved[0], z + seat.moved[1]];
  const [dx, dz] = [seat.x - fromX, seat.z - fromZ];
  const share = Math.hypot(dx, dz) < SLIDES_WITHIN ? Math.min(1, dt * SLIDE_RATE) : 1;
  return [fromX + dx * share, fromZ + dz * share];
}

export function hintToSit({ x, z, floor, height, posture: { verb } }: TownSeat): ThingHint {
  return { at: [x, floor + (height ?? STANDING_HIPS) + 0.75, z], keys: [["E", verb]] };
}

export const offerRide: Offering = ({ ride, freeSeat, place, motors, viewpoint, body }) => {
  if (ride) {
    const doorstep = ride.carrier.doorstep(ride.id);
    const keys = ride.carrier === motors ? motors.hintFor(ride.id) : [...(doorstep ? GETS_OFF : []), ...(ride.carrier === place.balloon && place.balloon.isWaitingForCord ? PULLS_CORD : [])];
    return keys.length > 0 ? { label: { at: viewpoint.caption, keys }, press: doorstep && (() => body.getOff(doorstep)) } : null;
  }
  if (!freeSeat) return null;
  const carrier = body.carrierOf(freeSeat.id);
  return carrier && { label: hintToSit(freeSeat), press: () => body.getOn(freeSeat, carrier) };
};

const STANDS_UP: ThingHint["keys"] = [["E", "Stand up"]];

export const offerSeat: Offering = ({ self, ride, freeSeat, isNewlySeated, place, at, viewpoint, body }) => {
  if (freeSeat) return { label: { ...hintToSit(freeSeat), note: place.noticeNear(...at)?.note }, press: () => body.sitDown(freeSeat) };
  if (ride) return { label: null, press: () => undefined };
  return self.sittingOnId && isTownSeat(self.sittingOnId) ? { label: isNewlySeated ? { at: viewpoint.caption, keys: STANDS_UP } : null, press: body.standUp } : null;
};

export const offerNotice: Offering = ({ ride, place, at }) => (ride ? null : { label: place.noticeNear(...at), press: null });
