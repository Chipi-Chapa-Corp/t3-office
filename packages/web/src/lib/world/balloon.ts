import { TOWN_SEAT } from "@t3-office/protocol";
import * as THREE from "three";
import { agreeOn, type Flight, flameIn, isFlying, isWaitingForCord, landsAt, MOORED, poseIn, pullCord } from "./balloonFlight.ts";
import { BASKET } from "./balloonProps.ts";
import type { ThingHint } from "../things/thingHands.ts";
import type { Lamp } from "./beam.ts";
import { PAVED_Y } from "./gardener.ts";
import type { KitBatch } from "./kitBatch.ts";
import type { Placement } from "./plan.ts";
import type { Posture } from "./seatPoses.ts";
import type { Carrier, TownSeat } from "./seats.ts";
import type { Spot } from "./townPlan.ts";

const LANDED_Y = PAVED_Y + 0.01;
const PARTS = ["balloon_basket", "balloon_canopy", "balloon_flame", "balloon_rope"] as const;
const [BODY, CANOPY, FLAME, ROPE] = [0, 1, 2, 3] as const;
const STANDS_AT = 0.52;
const STEPS_OUT = 1.65;
const CLIMBS_WITHIN = 2.3;
const WALKS_AHEAD = 0.5;
const READS_WITHIN = 4;
const NOTICE_STEP = 5;
const NOTICE_HEIGHT = 1.9;
const OVERHEAD = 2.4;
const GLARE = 1.5;
const FLICKER = 0.13;
const HOLDING_ON: Posture = { verb: "Climb in", feet: "free", back: 0, thigh: 0, shin: 0, toes: 0, arm: -0.75, elbow: -0.95 };
const PLACES = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
const TICKET = new RegExp(`^${TOWN_SEAT}balloon-(\\d+)-(\\d+)-(\\d+)-([0-3])$`);
const STRAIGHT_UP = new THREE.Vector3(0, 1, 0);

interface Ticket {
  readonly flight: Flight;
  readonly place: number;
}

const base = new THREE.Matrix4();
const part = new THREE.Matrix4();
const turn = new THREE.Euler();
const tether = new THREE.Vector3();
const lean = new THREE.Quaternion();
const stretch = new THREE.Vector3();

function readTicket(id: string): Ticket | null {
  const [launched, lowered, pulled, place] = TICKET.exec(id)?.slice(1).map(Number) ?? [];
  return place === undefined ? null : { flight: { launched: launched! / 1000, lowered: lowered! / 1000, pulled: pulled! / 1000 }, place };
}

function idOf({ launched, lowered, pulled }: Flight, place: number): string {
  return `${TOWN_SEAT}balloon-${[launched, lowered, pulled].map((at) => Math.round(at * 1000)).join("-")}-${place}`;
}

export class Balloon implements Carrier {
  readonly placements: readonly Placement[];
  readonly #x: number;
  readonly #z: number;
  #flight = MOORED;
  #pose = poseIn(MOORED, 0);
  #moved: Spot = [0, 0];
  #rose = 0;
  #flame = 0;
  #now = 0;
  #wasFlying = false;
  #hasRoared = true;
  #taken: ReadonlySet<number> = new Set();
  #batch: { readonly kit: KitBatch; readonly own: number } | null = null;

  constructor({ x, z }: { readonly x: number; readonly z: number }) {
    [this.#x, this.#z] = [x, z];
    this.placements = PARTS.map((asset) => ({ asset, x, y: LANDED_Y, z, rotY: 0, scale: 1, isShadowless: asset === "balloon_flame" }));
  }

  get obstacles(): readonly Placement[] {
    return this.#pose.lift < OVERHEAD ? [this.placements[BODY]!] : [];
  }

  get isFlying(): boolean {
    return isFlying(this.#flight, this.#now);
  }

  get isWaitingForCord(): boolean {
    return isWaitingForCord(this.#flight, this.#now);
  }

  get spot(): Spot {
    return [this.#x + this.#pose.side, this.#z + this.#pose.ahead];
  }

  attach(kit: KitBatch, own: number): void {
    this.#batch = { kit, own };
    this.#draw(kit, own);
  }

  step(now: number, seatIds: readonly string[]): void {
    const tickets = seatIds.map(readTicket).filter((ticket) => ticket !== null);
    this.#now = now;
    this.#taken = new Set(tickets.map(({ place }) => place));
    this.#flight = agreeOn([this.#flight, ...tickets.map(({ flight }) => flight)], now);
    const before = this.#pose;
    this.#pose = poseIn(this.#flight, now);
    this.#moved = [this.#pose.side - before.side, this.#pose.ahead - before.ahead];
    this.#rose = this.#pose.lift - before.lift;
    const flame = flameIn(this.#flight, now);
    if (flame > 0 && this.#flame === 0) this.#hasRoared = false;
    this.#flame = flame;
  }

  takeRoar(): boolean {
    const isDue = !this.#hasRoared;
    this.#hasRoared = true;
    return isDue;
  }

  pull(id: string): TownSeat {
    return this.#seat(pullCord(this.#flight, this.#now), readTicket(id)!.place);
  }

  restamp(id: string): TownSeat | null {
    const { place } = readTicket(id)!;
    return this.isFlying && idOf(this.#flight, place) !== id ? this.#seat(this.#flight, place) : null;
  }

  isAboard(id: string): boolean {
    return readTicket(id) !== null;
  }

  noticeNear([x, z]: Spot): ThingHint | null {
    if (!this.isFlying || Math.hypot(x - this.#x, z - this.#z) > READS_WITHIN) return null;
    const wait = Math.ceil((landsAt(this.#flight) - this.#now) / NOTICE_STEP) * NOTICE_STEP;
    return { at: [this.#x, NOTICE_HEIGHT, this.#z], keys: [], note: `The balloon is back in ${wait} s` };
  }

  seatAt(id: string): TownSeat {
    const { flight, place } = readTicket(id)!;
    return this.#seat(flight, place);
  }

  seatNear([x, z]: Spot): TownSeat | null {
    if (this.isFlying || Math.hypot(x - this.#x, z - this.#z) > CLIMBS_WITHIN) return null;
    return this.#pick((seat) => Math.hypot(seat.x - x, seat.z - z));
  }

  seatBeyond(id: string, heading: number): TownSeat | null {
    const from = this.seatAt(id);
    return this.#pick((seat) => {
      const [dx, dz] = [seat.x - from.x, seat.z - from.z];
      const away = Math.hypot(dx, dz);
      return dx * Math.sin(heading) + dz * Math.cos(heading) > away * WALKS_AHEAD ? away : Infinity;
    });
  }

  doorstep(id: string): Spot | null {
    return this.isFlying ? null : this.lastStop(id);
  }

  lastStop(id: string): Spot {
    const [side, ahead] = PLACES[readTicket(id)!.place]!;
    return [this.#x + side * STEPS_OUT, this.#z + ahead * STEPS_OUT];
  }

  isOver(): boolean {
    return false;
  }

  lamps(): readonly Lamp[] {
    if (this.#flame === 0) return [];
    const [x, z] = this.spot;
    return [{ at: new THREE.Vector3(x, this.#floor + BASKET.burner + 0.9, z), ahead: new THREE.Vector3(0, -1, 0), strength: this.#flame * GLARE }];
  }

  live(): boolean {
    const isMoving = this.isFlying || this.#wasFlying;
    this.#wasFlying = this.isFlying;
    if (this.#batch && isMoving) this.#draw(this.#batch.kit, this.#batch.own);
    return isMoving;
  }

  #draw(kit: KitBatch, own: number): void {
    const { side, ahead, lift, roll, pitch } = this.#pose;
    base.makeRotationFromEuler(turn.set(pitch, 0, roll)).setPosition(this.#x + side, LANDED_Y + lift, this.#z + ahead);
    kit.pose(own + BODY, base);
    kit.pose(own + CANOPY, base);
    kit.signal(own + CANOPY, 0xffffff, this.#flame);
    kit.setVisible(own + FLAME, this.#flame > 0);
    const height = this.#flame * (1 + Math.sin(this.#now * 41) * FLICKER);
    kit.pose(own + FLAME, part.makeScale(this.#flame, height, this.#flame).setPosition(0, BASKET.burner, 0).premultiply(base));
    kit.setVisible(own + ROPE, lift > 0);
    const length = tether.set(side, lift, ahead).length();
    lean.setFromUnitVectors(STRAIGHT_UP, tether.divideScalar(length || 1));
    kit.pose(own + ROPE, part.compose(tether.set(this.#x, LANDED_Y, this.#z), lean, stretch.set(1, length, 1)));
  }

  get #floor(): number {
    return LANDED_Y + BASKET.floor + this.#pose.lift;
  }

  #pick(costOf: (seat: TownSeat) => number): TownSeat | null {
    let [best, least]: [TownSeat | null, number] = [null, Infinity];
    for (const place of PLACES.keys()) {
      const seat = this.#seat(this.#flight, place);
      const cost = this.#taken.has(place) ? Infinity : costOf(seat);
      if (cost < least) [best, least] = [seat, cost];
    }
    return best;
  }

  #seat(flight: Flight, place: number): TownSeat {
    const [side, ahead] = PLACES[place]!;
    const [x, z] = this.spot;
    return { id: idOf(flight, place), x: x + side * STANDS_AT, z: z + ahead * STANDS_AT, yaw: Math.atan2(side, ahead), floor: this.#floor, height: null, posture: HOLDING_ON, moved: this.#moved, rose: this.#rose };
  }
}
