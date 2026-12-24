import { type Collider, type Course, type DriveThing, getWalkableRects, type OfficeLayout, type ThingRequest, TOWN_SEAT, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import type { BenchStore } from "../benchStore.ts";
import type { MovingPose } from "../driving.ts";
import { resolveCircleCollisions } from "../collisions.ts";
import { type FramedSpot, moveSpot, type ThingAreas } from "../things/areas.ts";
import type { ThingHint } from "../things/thingHands.ts";
import type { ThingStore } from "../things/thingStore.ts";
import type { Lamp } from "../world/beam.ts";
import type { Neighbourhood } from "../world/neighbourhood.ts";
import { toQuad } from "../world/officePlan.ts";
import type { Footing, Quad } from "../world/plan.ts";
import type { Carrier, TownSeat } from "../world/seats.ts";
import { carveOut, type Spot } from "../world/townPlan.ts";
import type { Wards } from "../world/wards.ts";
import { type Block, blockAt, blockOf, type MovingBlock } from "./bump.ts";
import { CLIMBS, type Pose, restOn, type Terrain } from "./chassis.ts";
import { Controls } from "./controls.ts";
import { DoorKeys } from "./doorKeys.ts";
import { Gate } from "./gate.ts";
import { Motor, parkedAt } from "./motor.ts";
import type { Mainspring } from "./mainspring.ts";
import type { MotorStore } from "./motorStore.ts";
import { MODELS, type MotorHome } from "./models.ts";
import { type Surface, surfaceAt } from "./underfoot.ts";
import { Wash } from "./wash/wash.ts";
import { stepAside } from "./wayside.ts";

const REACHES = 1.2;
const REACHES_KEY = 1.1;
const FEELS = 7;
const LEAVES_BELOW = 1.2;
const BODY = 0.36;
const EDGE_THICKNESS = 4;
const HINT_SECONDS = 9;
const WASHES = "KeyF";
const WALKS_AHEAD = 0.5;
const TICKET = new RegExp(`^${TOWN_SEAT}(motor)-([a-z0-9_-]+)-(\\d)$`);
const DRIVES: ThingHint["keys"] = [["W A S D", "Drive"], ["Space", "Handbrake"], ["H", "Horn"]];
const HEADLAMP = { strength: 1.5, side: 0.5, up: 0.6 } as const;

export interface MotorWorld {
  readonly now: number;
  readonly dt: number;
  readonly selfId: string | null;
  readonly seat: string | null;
  readonly seated: readonly string[];
  readonly layout: OfficeLayout;
  readonly place: Pick<Neighbourhood, "traffic" | "office"> & { readonly open: Pick<Wards, "thicknessAt"> };
  readonly areas: ThingAreas;
  readonly homes: readonly MotorHome[];
  readonly gate: Footing | null;
  readonly wash: Footing | null;
  readonly things: Pick<ThingStore, "version" | "entries">;
  readonly dark: number;
  readonly rain: number;
  readonly benches: Pick<BenchStore, "get" | "work">;
  readonly heightAt: (x: number, z: number) => number;
  readonly solidsNear: (x: number, y: number) => readonly Collider[];
}

export interface Knock {
  readonly at: Spot;
  readonly strength: number;
}

interface Ticket {
  readonly motor: Motor;
  readonly index: number;
}

const attitude = new THREE.Euler(0, 0, 0, "YXZ");
const quaternion = new THREE.Quaternion();

function shiftCourse(course: Course, by: FramedSpot["origin"], sign: 1 | -1): Course {
  const [x, y, z] = course.at;
  return { ...course, at: [x + by.x * sign, y, z + by.z * sign] };
}

const wallOf = ({ x0, x1, z0, z1 }: Quad): Block => blockAt((x0 + x1) / 2, (z0 + z1) / 2, 0, (x1 - x0) / 2, (z1 - z0) / 2, 0);

function edgesOf(layout: OfficeLayout): Block[] {
  const [t, grounds] = [EDGE_THICKNESS, getWalkableRects(layout).map(toQuad)];
  return grounds.flatMap(({ x0, x1, z0, z1 }) => carveOut([{ x0: x0 - t, x1: x0, z0, z1 }, { x0: x1, x1: x1 + t, z0, z1 }, { x0, x1, z0: z0 - t, z1: z0 }, { x0, x1, z0: z1, z1: z1 + t }], grounds)).map(wallOf);
}

export class Motors implements Carrier {
  readonly controls = new Controls();
  readonly #keys = new DoorKeys();
  gate: Gate | null = null;
  wash: Wash | null = null;
  readonly #store: MotorStore;
  readonly #send: (request: ThingRequest | DriveThing) => void;
  #homes: readonly MotorHome[] = [];
  #all: readonly Motor[] = [];
  #parked: readonly Collider[] = [];
  #seen = new Map<string, unknown>();
  #seated: readonly string[] = [];
  #own: string | null = null;
  #asked: string | null = null;
  #leaving: string | null = null;
  #boardedAt = 0;
  #world: MotorWorld | null = null;
  #knocks: Knock[] = [];

  constructor(store: MotorStore, send: (request: ThingRequest | DriveThing) => void) {
    this.#store = store;
    this.#send = send;
  }

  get all(): readonly Motor[] {
    return this.#all;
  }

  get driven(): Motor | null {
    const ticket = this.#own === null ? null : this.read(this.#own);
    return ticket?.index === 0 && ticket.motor.chassis ? ticket.motor : null;
  }

  get poses(): readonly (MovingPose & { readonly halfWidth: number; readonly model: string })[] {
    return this.#all.filter(({ isParked }) => !isParked).map(({ pose: { x, z, yaw }, speed, home, model: { handling } }) => ({ x, z, yaw, speed, halfWidth: handling.halfWidth, halfLength: handling.halfLength, model: home.model }));
  }

  get parked(): readonly Collider[] {
    const parked = this.#all.flatMap(({ isParked, collider }) => (isParked ? [collider] : []));
    const isAsBefore = parked.length === this.#parked.length && parked.every(({ x, y }, i) => x === this.#parked[i]!.x && y === this.#parked[i]!.y);
    if (!isAsBefore) this.#parked = parked;
    return this.#parked;
  }

  read(id: string): Ticket | null {
    const [kind, name, index] = TICKET.exec(id)?.slice(1) ?? [];
    const motor = this.#all.find((each) => each.id === `${kind}:${name}`);
    return motor && motor.model.places[Number(index)] ? { motor, index: Number(index) } : null;
  }

  motorOf(id: string): Motor | null {
    return this.read(id)?.motor ?? null;
  }

  collidersNear(x: number, z: number): Collider[] {
    return [...this.#all.filter(({ pose }) => Math.hypot(pose.x - x, pose.z - z) < FEELS).map(({ collider }) => collider), ...(this.gate?.colliders ?? [])];
  }

  asideAt(x: number, z: number): Spot {
    return stepAside(x, z, this.#all.map(({ block }) => block));
  }

  lamps(): Lamp[] {
    return this.#all.flatMap(({ lights, body, model: { handling } }) => {
      if (lights % 2 === 0) return [];
      const ahead = new THREE.Vector3(0, -0.14, 1).transformDirection(body);
      return [1, -1].map((side) => ({ at: new THREE.Vector3(side * HEADLAMP.side, HEADLAMP.up, handling.halfLength).applyMatrix4(body), ahead, strength: HEADLAMP.strength }));
    });
  }

  takeKnocks(): readonly Knock[] {
    const knocks = this.#knocks;
    this.#knocks = [];
    return knocks;
  }

  press({ code, repeat }: Pick<KeyboardEvent, "code" | "repeat">): boolean {
    if (!this.driven) return false;
    if (repeat) return true;
    if (code === WASHES && this.wash?.standsReady(this.driven)) this.wash.start(this.driven);
    else if (code !== "KeyE") return this.controls.press(code);
    else this.getOut();
    return true;
  }

  getOut(): void {
    this.#leaving = this.#own;
  }

  hintFor(id: string): ThingHint["keys"] {
    const { motor, index } = this.read(id)!;
    const leaves = [["E", motor.model.handling.leansIn ? "Get off" : "Get out"]] as const;
    if (index === 0 && this.#world!.now - this.#boardedAt < HINT_SECONDS * 1000) return [...DRIVES, ...leaves];
    if (index === 0 && this.wash?.standsReady(motor)) return [["F", "Wash it"], ...leaves];
    return motor.isStanding ? leaves : [];
  }

  step(world: MotorWorld): void {
    this.#world = world;
    const { now, dt, seat, seated } = world;
    if (this.#homes !== world.homes) this.#park(world);
    if (world.wash !== (this.wash?.at ?? null)) this.wash = world.wash && new Wash(world.wash, world.benches);
    if (seat !== this.#own) this.#boardedAt = now;
    this.#own = seat;
    if (this.#leaving !== seat) this.#leaving = null;
    for (const id of [...seated.filter((each) => !this.#seated.includes(each)), ...this.#seated.filter((each) => !seated.includes(each))]) {
      const ticket = this.read(id);
      ticket?.motor.swing(ticket.motor.model.places[ticket.index]!);
    }
    this.#seated = seated;
    for (const motor of this.#all) this.#follow(motor, world);
    this.#hold(world);
    const { driven } = this;
    if (driven) this.#drive(driven, world);
    this.wash?.step(this.#all, (motor) => motor === driven, now);
    for (const motor of this.#all) motor.step(now, dt);
    this.gate?.step(this.#all, dt);
    const spent = driven?.spring?.tellSpent();
    if (spent) world.benches.work(driven!.slug, spent);
  }

  keyholeNear([x, z]: Spot): { readonly motor: Motor; readonly spring: Mainspring } | null {
    for (const motor of this.#all) {
      if (!motor.spring || !motor.isStanding) continue;
      const { x: holeX, z: holeZ } = motor.keyhole;
      if (Math.hypot(holeX - x, holeZ - z) < REACHES_KEY) return { motor, spring: motor.spring };
    }
    return null;
  }

  crank(motor: Motor): void {
    this.#world!.benches.work(motor.slug, motor.spring!.crank());
  }

  isAboard(id: string): boolean {
    return TICKET.test(id);
  }

  noticeNear(): null {
    return null;
  }

  seatAt(id: string): TownSeat | null {
    const ticket = this.read(id);
    return ticket && ticket.motor.seat(ticket.index);
  }

  seatNear([x, z]: Spot, isTaken: (id: string) => boolean): TownSeat | null {
    let [best, least]: [TownSeat | null, number] = [null, REACHES];
    for (const motor of this.#all) {
      if (!motor.isStanding || motor.isUnderCover || motor.isLocked || Math.hypot(motor.pose.x - x, motor.pose.z - z) > FEELS) continue;
      motor.model.places.forEach((place, index) => {
        const [doorX, doorZ] = motor.beside(place);
        const away = Math.hypot(doorX - x, doorZ - z);
        if (away < least && !isTaken(motor.ticket(index))) [best, least] = [motor.seat(index), away];
      });
    }
    return best;
  }

  lockedNear([x, z]: Spot): Motor | null {
    return this.#all.find((motor) => motor.isLocked && motor.model.places.some((place) => {
      const [doorX, doorZ] = motor.beside(place);
      return Math.hypot(doorX - x, doorZ - z) < REACHES;
    })) ?? null;
  }

  seatBeyond(id: string, heading: number, isTaken: (id: string) => boolean): TownSeat | null {
    const { motor, index } = this.read(id)!;
    if (!motor.isStanding) return null;
    const from = motor.seat(index);
    const seats = motor.model.places.flatMap((_, other) => {
      const seat = motor.seat(other);
      const [dx, dz] = [seat.x - from.x, seat.z - from.z];
      const away = Math.hypot(dx, dz);
      return other !== index && !isTaken(seat.id) && dx * Math.sin(heading) + dz * Math.cos(heading) > away * WALKS_AHEAD ? [{ seat, away }] : [];
    });
    return seats.toSorted((a, b) => a.away - b.away)[0]?.seat ?? null;
  }

  doorstep(id: string): Spot | null {
    const { motor, index } = this.read(id)!;
    return Math.abs(motor.speed) < LEAVES_BELOW || index === 0 ? this.lastStop(id) : null;
  }

  lastStop(id: string): Spot {
    const { motor, index } = this.read(id)!;
    const place = motor.model.places[index]!;
    const { halfLength, halfWidth } = motor.model.handling;
    const others = [motor.around(-Math.sign(place.side) * (halfWidth + BODY + 0.15), place.ahead), motor.around(0, -halfLength - BODY - 0.15), motor.around(0, halfLength + BODY + 0.15)];
    return [motor.beside(place), ...others].find((spot) => this.#isFree(spot)) ?? motor.beside(place);
  }

  isOver(id: string): boolean {
    const ticket = this.read(id);
    if (!ticket) return true;
    if (id !== this.#own) return false;
    const { motor, index } = ticket;
    if (id === this.#leaving && motor.isStanding) return true;
    return index === 0 && this.#asked === motor.id && !this.#isMine(motor);
  }

  #isMine({ id }: Motor): boolean {
    const place = this.#store.places.get(id)?.place;
    return place?.type === "held" && place.by === this.#world!.selfId;
  }

  #isFree([x, z]: Spot): boolean {
    const [atX, atY] = [x / WORLD_SCALE, z / WORLD_SCALE];
    const free = resolveCircleCollisions(atX, atY, BODY / WORLD_SCALE, this.#world!.solidsNear(atX, atY));
    return Math.hypot(free.x - atX, free.y - atY) * WORLD_SCALE < 0.05;
  }

  #park(world: MotorWorld): void {
    this.#homes = world.homes;
    this.#seen.clear();
    this.gate = world.gate && new Gate(world.gate);
    this.#all = world.homes.map((home) => this.#all.find(({ id }) => id === home.id) ?? new Motor(home, this.#homeOf(home, world), world.now));
  }

  #homeOf({ x, z, yaw, model }: MotorHome, { heightAt }: MotorWorld): Pose {
    return { x, z, yaw, ...restOn({ heightAt }, { x, z, yaw }, MODELS[model].handling) };
  }

  #follow(motor: Motor, world: MotorWorld): void {
    const { now, areas } = world;
    const place = this.#store.places.get(motor.id)?.place ?? null;
    motor.isRunning = place?.type === "held";
    motor.grime.hear(world.benches.get(motor.grimeNote));
    motor.spring?.hear(world.benches.get(motor.slug), place !== null, now);
    if (motor.home.key) motor.hearKey(this.#keys.takenFrom(world.things).has(motor.home.key), place === null, now);
    if (place?.type === "held") {
      const report = this.#store.reportOn(motor.id);
      if (report && !this.#isMine(motor)) motor.hear(shiftCourse(report.course, areas.streetOrigin(report.isSouth), 1), now);
      this.#seen.set(motor.id, place);
      return;
    }
    if (this.#seen.has(motor.id) && this.#seen.get(motor.id) === place) return;
    this.#seen.set(motor.id, place);
    const origin = place?.type === "left" ? areas.originOf(place.frame) : null;
    if (place?.type !== "left" || !origin) {
      motor.hear(parkedAt(this.#homeOf(motor.home, world), now), now);
      return;
    }
    const { at: [x, y, z], turn } = moveSpot(place.spot, origin, 1);
    attitude.setFromQuaternion(quaternion.fromArray(turn));
    motor.hear(parkedAt({ x, y, z, yaw: attitude.y, pitch: attitude.x, roll: attitude.z }, now), now);
  }

  #hold({ selfId, seat }: MotorWorld): void {
    if (selfId === null) return;
    const ticket = seat === null ? null : this.read(seat);
    const wanted = ticket?.index === 0 ? ticket.motor : null;
    for (const motor of this.#all) if (motor !== wanted && this.#isMine(motor)) this.#leave(motor, selfId);
    if (!wanted) {
      this.#asked = null;
      return;
    }
    if (this.#asked === wanted.id) {
      if (this.#isMine(wanted)) wanted.takeWheel();
      else wanted.letGo();
      return;
    }
    const [x, z] = this.lastStop(seat!);
    const request = { type: "take_thing", id: wanted.id, x: x / WORLD_SCALE, y: z / WORLD_SCALE, isUsed: true } as const;
    this.#asked = wanted.id;
    this.#store.places.expect(request, selfId);
    this.#send(request);
    wanted.takeWheel();
  }

  #leave(motor: Motor, selfId: string): void {
    const { x, y, z, yaw, pitch, roll } = motor.pose;
    const { frame, origin } = this.#world!.areas.frameAt(x, z);
    const [qx, qy, qz, qw] = quaternion.setFromEuler(attitude.set(pitch, yaw, roll)).toArray();
    const request: ThingRequest = { type: "put_thing", id: motor.id, frame, spot: moveSpot({ at: [x, y, z], turn: [qx, qy, qz, qw] }, origin, -1), flight: null };
    motor.letGo();
    this.controls.letGo();
    this.#store.places.expect(request, selfId);
    this.#send(request);
  }

  #drive(motor: Motor, world: MotorWorld): void {
    const { now, dt, dark, rain } = world;
    const chassis = motor.takeWheel();
    const pedals = this.#leaving === null ? this.controls.pedals : { drive: motor.isStanding ? 0 : -Math.sign(motor.speed), steer: 0, isHandbrakeOn: true };
    const surface = this.#surfaceUnder(motor, world);
    chassis.drive(motor.spring?.pull(pedals, motor.speed) ?? pedals, this.#terrain(motor, surface, world), dt);
    const gathered = motor.grime.gather(Math.abs(motor.speed) * dt * surface.dirt);
    if (gathered) world.benches.work(motor.grimeNote, gathered);
    motor.lights = this.controls.lights({ dark, rain, steer: chassis.body.steer });
    const strength = chassis.takeHit();
    if (strength > 0.6) this.#knocks.push({ at: [chassis.body.x, chassis.body.z], strength });
    const course = motor.report(now);
    if (course) this.#tell(motor.id, course);
  }

  #tell(id: string, course: Course): void {
    const { areas } = this.#world!;
    const isSouth = areas.isSouthOnStreet(course.at[2]);
    this.#send({ type: "drive_thing", id, isSouth, course: shiftCourse(course, areas.streetOrigin(isSouth), -1) });
  }

  #surfaceUnder({ pose: { x, z } }: Motor, { place, heightAt, rain }: MotorWorld): Surface {
    return surfaceAt(heightAt(x, z), place.open.thicknessAt(x, z), rain);
  }

  #terrain(motor: Motor, { grip, drag }: Surface, { layout, place, heightAt, solidsNear }: MotorWorld): Terrain {
    const { x, z } = motor.pose;
    const isNear = (other: Block) => Math.abs(other.x - x) < FEELS + other.halfW + other.halfL && Math.abs(other.z - z) < FEELS + other.halfW + other.halfL;
    const traffic = place.traffic.map(({ x: atX, z: atZ, yaw, speed, halfWidth, halfLength }): MovingBlock => ({ ...blockAt(atX, atZ, yaw, halfWidth, halfLength, Math.min(halfWidth, 0.25)), vx: Math.sin(yaw) * speed, vz: Math.cos(yaw) * speed }));
    return {
      heightAt,
      gripAt: () => grip,
      dragAt: () => drag,
      still: [...(this.gate?.colliders ?? []).map(blockOf), ...solidsNear(x / WORLD_SCALE, z / WORLD_SCALE).filter(({ top }) => top > CLIMBS).map(blockOf), ...edgesOf(layout), ...place.office.indoor.map(wallOf)].filter(isNear),
      moving: [...traffic, ...this.#all.filter((other) => other !== motor).map(({ block }) => block)].filter(isNear),
    };
  }
}
