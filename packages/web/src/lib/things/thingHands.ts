import { type Collider, distanceToCollider, type Facing, type HandsRequest, LAST_STEP, spareOf, type ThingRequest, type ThingSpot, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { resolveCircleCollisions } from "../collisions.ts";
import { PLAYER_COLLISION_RADIUS } from "../playerMotion.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { SAME_STOREY } from "../world/floors.ts";
import type { Vec } from "../world/sculptor.ts";
import { moveSpot, type ThingAreas } from "./areas.ts";
import { isSpringy, strike } from "./ballPlay.ts";
import { GROWING, kindOf, specOf } from "./catalog.ts";
import { Catching } from "./catching.ts";
import { Counting } from "./counting.ts";
import type { Toss } from "./crash.ts";
import { type PushedAlong, pushedAlong } from "./cycling.ts";
import { letFly } from "./falling.ts";
import type { FlightWorld } from "./flight.ts";
import { Footwork, runningOf } from "./footwork.ts";
import { SLOT_AT } from "./kinds/instantCamera.ts";
import { photo } from "./kinds/photo.ts";
import { advance, type LeaningWorld, rehearseLean, type Search, seekLean } from "./leaning.ts";
import { seekPin } from "./pinning.ts";
import { findSpot, type Wish } from "./placing.ts";
import { boxCorners, collideThing, matrixOf } from "./spots.ts";
import { tricksOn } from "./riding.ts";
import { Skating } from "./skating.ts";
import { isBehindGlass } from "./stock.ts";
import { type ThingSpec, throwOf } from "./thing.ts";
import { SPLASH } from "./thingSounds.ts";
import type { Carriage, FoundThing, ThingStage } from "./thingStage.ts";
import type { HeldThing, ThingStore } from "./thingStore.ts";
import { releasedFrom, spinOf, throwFrom } from "./throwing.ts";
import type { Making } from "./wares.ts";

const REACH = 1.3;
export const SIGHT_REACH = 2.3;
const FACING_COUNTS = 3;
const TOLERANCE = 0.07;
const LABEL_GAP = 0.2;
const LABEL_NEEDS = 0.8;
const LOOKED_AT = 100;
const HINT_LINGERS_MS = 5_000;
const IN_FRONT = 0.55;
const TABLE = 0.2;
const WIND_UP_SECONDS = 0.26;
const BETWEEN_USES = 0.45;
const BETWEEN_SPLASHES_MS = 500;
const SPLASHES = { ahead: 0.75, reach: 1.3 } as const;
export const AS_IT_IS: Toss = { velocity: new THREE.Vector3(), spin: new THREE.Vector3() };
const CATCHES_FIRE = 0.65;
const EJECTED = { ahead: 0.9, up: 1.1 } as const;

export interface OwnBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  readonly facing: Facing;
  readonly sittingOnId: string | null;
}

export interface HandsWorld extends LeaningWorld, FlightWorld {
  readonly selfId: string;
  readonly self: OwnBody;
  readonly elevation: number;
  readonly aim: number;
  readonly sight: THREE.Ray | null;
  readonly isByTouch: boolean;
  readonly isAhead: (spot: { readonly x: number; readonly z: number }) => boolean;
  readonly areas: ThingAreas;
  readonly isBusy: boolean;
  isDownstairs(x: number, z: number, y: number): boolean;
}

type HintKeys = readonly (readonly [key: string, action: string])[];

export interface ThingHint {
  readonly keys: HintKeys;
  readonly title?: string;
  readonly side?: -1 | 1;
  readonly note?: string | undefined;
  readonly at: readonly [number, number, number];
}

function hintHeld({ step, isUsed }: HeldThing, spec: ThingSpec): HintKeys {
  const { use } = spec;
  const down = ["Q", spec.isPinned ? "Put up" : "Put down"] as const;
  const write = spec.isPaper ? [["R", "Write on it"] as const] : [];
  const thrown = throwOf(spec, step);
  if (thrown) return [["E", thrown.start], ...write, down];
  if (use.type === "snap") return isUsed ? [["E", use.start], ["Q", use.stop]] : [["E", use.start], ["R", use.turn], down];
  if (use.type === "tune") return [["E", step === 0 ? use.start : step < use.tunes.length ? use.next : use.stop], down];
  if (use.type === "spray") return [["E", "Paint"], down];
  if (use.type === "fixed") return [down];
  if (!isUsed) return [["E", use.start], ...write, down];
  if (use.type === "read") return [["E", use.next], ["Q", use.stop]];
  if (use.type === "raise") return [use.again ? ["E", use.again] : ["E", use.stop], ...(use.draws ? [["R", use.draws.action] as const] : []), ...(use.again ? [["Q", use.stop] as const] : [])];
  if (use.type === "ride" || use.type === "play") return [["E", use.stop], use.signals.hint];
  if (use.type === "pour") return [["E", use.stop]];
  return [down];
}

function hintLoose(spec: ThingSpec): HintKeys {
  if (spec.use.type === "ride") return [["E", spec.use.start]];
  return isSpringy(spec) ? [["E", "Take"], ["Q", "Kick"]] : [["E", "Take"]];
}

const box = new THREE.Matrix4();
const seen = new THREE.Ray();
const size = new THREE.Vector3();
const MIDDLE = new THREE.Vector3();

const cornersOf = ({ spec: { body, halfLength }, spot }: FoundThing): THREE.Vector3[] =>
  (body.type === "rigid" ? body.corners : boxCorners([0, 0, 0], [halfLength * 2, halfLength * 2, halfLength * 2])).map((corner) => new THREE.Vector3(...corner).applyMatrix4(matrixOf(spot)));

function labelFor(thing: FoundThing, title: string, sight: THREE.Ray | null, among: readonly FoundThing[]): Omit<ThingHint, "keys"> {
  const around = new THREE.Box3().setFromPoints(cornersOf(thing));
  const { x, y, z } = around.getCenter(new THREE.Vector3());
  const above = { title, at: [x, around.max.y + LABEL_GAP, z] } as const;
  if (!sight) return above;
  const right = new THREE.Vector3(-sight.direction.z, 0, sight.direction.x).normalize();
  const along = (spotX: number, spotZ: number) => (spotX - x) * right.x + (spotZ - z) * right.z;
  const neighbours = among.flatMap(({ id, spot: { at } }) => (id === thing.id || Math.hypot(at[0] - x, at[2] - z) > LABEL_NEEDS ? [] : [along(at[0], at[2])]));
  const side = ([1, -1] as const).find((way) => neighbours.every((away) => away * way < 0));
  if (!side) return above;
  const reach = side * Math.max(...cornersOf(thing).map((corner) => side * along(corner.x, corner.z)));
  return { title, side, at: [x + right.x * reach, y, z + right.z * reach] };
}

function offCentre(sight: THREE.Ray, { spec: { body, halfLength }, spot }: FoundThing): number {
  const slack = sight.origin.distanceTo(size.set(...spot.at)) * TOLERANCE;
  size.set(...(body.type === "rigid" ? body.size : [halfLength * 2, halfLength * 2, halfLength * 2] as const)).multiplyScalar(0.5).addScalar(slack);
  const centre = body.type === "rigid" ? body.centre : ([0, 0, 0] as const);
  box.copy(matrixOf(spot)).multiply(new THREE.Matrix4().makeTranslation(...centre)).scale(size).invert();
  return seen.copy(sight).applyMatrix4(box).distanceToPoint(MIDDLE);
}

export class ThingHands {
  readonly #store: ThingStore;
  readonly #stage: ThingStage;
  readonly #carriageOf: (avatarId: string, id: string) => Carriage | null;
  readonly #send: (request: HandsRequest) => void;
  readonly #sounds: () => OfficeSoundEngine;
  readonly #people: () => Iterable<THREE.Vector3>;
  #changedAt = 0;
  readonly #footwork = new Footwork();
  readonly #catching: Catching;
  readonly #counting: Counting;
  #splashedAt = 0;
  #skating: { readonly id: string; readonly skating: Skating } | null = null;
  #seeking: { readonly id: string; readonly search: Search } | null = null;

  constructor(
    store: ThingStore,
    stage: ThingStage,
    carriageOf: (avatarId: string, id: string) => Carriage | null,
    send: (request: HandsRequest) => void,
    sounds: () => OfficeSoundEngine,
    people: () => Iterable<THREE.Vector3>,
  ) {
    this.#store = store;
    this.#stage = stage;
    this.#carriageOf = carriageOf;
    this.#send = send;
    this.#sounds = sounds;
    this.#people = people;
    this.#catching = new Catching(stage);
    this.#counting = new Counting(store);
  }

  pressUse(world: HandsWorld, rivalDistance: number): boolean {
    const held = this.#held(world.selfId);
    if (!held) return this.#reachOut(world) || this.#takeNearest(world, rivalDistance, true);
    if (this.#putBack(held, world)) return true;
    const spec = specOf(held.id)!;
    const { use, carry } = spec;
    const { id, step, isUsed } = held;
    if (use.type === "throw" && use.windUp) {
      if (!isUsed) this.#raise(held, world);
    } else if (throwOf(spec, step)) this.#throw(held, spec, world);
    else if (use.type === "ride") {
      if (isUsed && carry.type === "beside") return this.putDown(world);
      if (carry.type === "beside") this.#shift(world.self, carry.offset, 1);
      this.#ask({ type: "use_thing", id, step, isUsed: !isUsed }, world);
    } else if (use.type === "snap") {
      if (this.#store.secondsSinceStep(id) > use.seconds) this.#ask({ type: "use_thing", id, step: (step % LAST_STEP) + 1, isUsed }, world);
    } else if (use.type === "tune") this.#ask({ type: "use_thing", id, step: (step + 1) % (use.tunes.length + 1), isUsed: false }, world);
    else if (use.type === "wear") this.#ask({ type: "wear_thing", id, isWorn: true }, world);
    else if (use.type === "release") this.lose(world, AS_IT_IS);
    else if (use.type === "tug") this.#signal(id, 1, use.seconds);
    else if (use.type === "spray") return false;
    else if (use.type === "wipe") {
      this.#send({ type: "clear_graffiti" });
      this.#sounds().inHand.play(SPLASH);
    } else if (use.type === "raise" && (use.again || !isUsed)) this.#raise(held, world);
    else if (use.type === "consume") {
      if (step < use.portions) this.#ask({ type: "use_thing", id, step: step + 1, isUsed: false }, world);
    } else if (use.type === "read") this.#ask({ type: "use_thing", id, step: isUsed ? (step + 1) % use.pages : step, isUsed: true }, world);
    else if (isUsed) this.#lower(held, spec, world);
    else this.#ask({ type: "use_thing", id, step, isUsed: true }, world);
    return true;
  }

  pressCarry(world: HandsWorld, rivalDistance: number): boolean {
    const held = this.#held(world.selfId);
    if (!held) return this.#strikeNearest(world, rivalDistance) || this.#takeNearest(world, rivalDistance, false) || this.#takeOff(world);
    const spec = specOf(held.id)!;
    if (this.#putBack(held, world)) return true;
    if (held.isUsed && spec.use.type !== "ride") this.#lower(held, spec, world);
    else this.#seeking = { id: held.id, search: spec.isPinned ? this.#seekPin(spec, world) : seekLean(spec, this.#wishFor(held, spec, world), world) };
    return true;
  }

  pressSight(world: HandsWorld): boolean {
    if (!world.sight) return false;
    const held = this.#held(world.selfId);
    return held ? this.#putBack(held, world, true) : this.#takeNearest(world, Infinity, true, true);
  }

  pressSignal(code: string, world: HandsWorld): boolean {
    const held = this.#held(world.selfId);
    if (held && !held.isUsed && code === "KeyR" && specOf(held.id)!.use.type === "snap") {
      this.#ask({ type: "use_thing", id: held.id, step: held.step, isUsed: true }, world);
      return true;
    }
    const use = held?.isUsed && specOf(held.id)!.use;
    if (use && use.type === "raise" && use.draws && code === "KeyR") {
      const last = this.#store.lastSignal(held.id);
      this.#signal(held.id, last ? (last.signal + 1) % use.draws.figures : 0, use.draws.seconds);
      return true;
    }
    if (!use || (use.type !== "ride" && use.type !== "play")) return false;
    const signal = use.signals.keys[code];
    if (signal === undefined) return false;
    const skating = this.skatingOf(world.selfId);
    const shown = skating ? skating.jump() : signal;
    if (shown === null) return true;
    if (skating) this.#store.expectSignal({ id: held.id, signal: shown });
    this.#send({ type: "signal_thing", id: held.id, signal: shown });
    return true;
  }

  pushedBy(avatarId: string): PushedAlong | null {
    const held = this.#held(avatarId);
    return held && !held.isUsed ? pushedAlong(specOf(held.id)!) : null;
  }

  skatingOf(avatarId: string): Skating | null {
    const held = this.#held(avatarId);
    const use = held?.isUsed ? specOf(held.id)!.use : null;
    const tricks = use?.type === "ride" ? tricksOn(use.on) : null;
    if (!tricks) this.#skating = null;
    else if (this.#skating?.id !== held!.id) this.#skating = { id: held!.id, skating: new Skating(tricks.length) };
    return this.#skating?.skating ?? null;
  }

  putDown(world: HandsWorld, leaned: ThingSpot | null = null): boolean {
    const { selfId, colliders } = world;
    const held = this.#held(selfId);
    if (!held) return false;
    const spec = specOf(held.id)!;
    const laid = findSpot(spec, spec.rests.put, this.#wishFor(held, spec, world), world);
    const isOnTable = laid !== null && laid.at[1] > world.groundAt(laid.at[0], laid.at[2]) + TABLE;
    const spot = isOnTable && !spec.isPinned ? laid : (leaned ?? laid);
    if (!spot) return true;
    this.#ask({ type: "put_thing", id: held.id, ...this.#frame([spot], world), flight: null }, world);
    if (spec.isSolid) this.#stepAside(world, [...colliders, ...collideThing(spec, spot)]);
    spec.sound(this.#sounds().inHand, "put", 1);
    return true;
  }

  receive(id: string, world: HandsWorld): void {
    this.putDown(world);
    this.#take(this.#stage.loose.find((thing) => thing.id === id)!, world, false);
  }

  giftFor(friend: string, { selfId }: HandsWorld): string | null {
    const held = this.#held(selfId);
    return held && !held.isUsed && specOf(held.id)!.isGift && !this.#store.heldBy(friend) ? held.id : null;
  }

  give(id: string, friend: string, world: HandsWorld): void {
    this.#ask({ type: "give_thing", id, to: friend }, world);
    specOf(id)!.sound(this.#sounds().inHand, "take", 1);
  }

  lose(world: HandsWorld, { velocity, spin }: Toss): void {
    const held = this.#held(world.selfId);
    const carriage = held && this.#carriageOf(world.selfId, held.id);
    if (carriage) this.#letGo(held.id, letFly(specOf(held.id)!, { ...releasedFrom(carriage), velocity, spin }, world), world);
  }

  carries(name: string, { selfId }: HandsWorld): boolean {
    const held = this.#held(selfId);
    return held !== null && specOf(held.id)!.name === name;
  }

  useUp(world: HandsWorld): void {
    this.#finish(this.#held(world.selfId)!.id, world);
  }

  isWritable({ selfId }: HandsWorld): boolean {
    const held = this.#held(selfId);
    return held !== null && specOf(held.id)!.isPaper === true;
  }

  write(note: string, world: HandsWorld): void {
    if (this.isWritable(world)) this.#ask({ type: "write_thing", id: this.#held(world.selfId)!.id, note }, world);
  }

  print(jpeg: string, world: HandsWorld): void {
    const held = this.#held(world.selfId);
    const carriage = held && specOf(held.id)!.use.type === "snap" && this.#carriageOf(world.selfId, held.id);
    if (!carriage) return;
    const [at, ahead] = [new THREE.Vector3(...SLOT_AT).applyMatrix4(carriage.matrix), new THREE.Vector3(0, 0, 1).transformDirection(carriage.matrix)];
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-ahead.x, -ahead.z));
    const flight = letFly(photo, { at, turn, velocity: ahead.multiplyScalar(EJECTED.ahead).setY(EJECTED.up), spin: new THREE.Vector3(1, 0.6, 0) }, world);
    this.#ask({ type: "snap_thing", id: held.id, photo: `photo:${crypto.randomUUID().slice(0, 8)}`, jpeg, ...this.#frame(flight, world) }, world);
  }

  live(world: HandsWorld): void {
    this.#returnUnknown(world);
    const held = this.#held(world.selfId);
    const spec = held && specOf(held.id)!;
    const use = spec?.use;
    if (use?.type === "pour" && held!.isUsed) this.#water(held!, world);
    const seconds = held ? this.#store.secondsSinceStep(held.id) : 0;
    const isEaten = use?.type === "consume" && !use.leftover && held!.step >= use.portions && seconds > use.seconds;
    const isBurnt = use?.type === "raise" && use.burnsOut && held!.isUsed && seconds > use.seconds;
    if (isEaten || isBurnt) this.#finish(held!.id, world);
    else if (use?.type === "raise" && use.burnsOut && !held!.isUsed && this.#isNearFlame(held!, world)) this.pressUse(world, Infinity);
    else if (use?.type === "throw" && held!.isUsed && seconds > WIND_UP_SECONDS) this.#throw(held!, spec!, world);
    if (!held) this.#catch(world);
    this.#kick(world);
    this.#countBasket(world);
    this.#settleDown(held, world);
  }

  noteBasket(id: string, at: ThingSpot["at"]): void {
    this.#counting.noteBasket(id, at);
  }

  isWishingForSeat({ selfId }: HandsWorld): boolean {
    const held = this.#held(selfId);
    const use = held && !held.isUsed && specOf(held.id)!.use;
    if (!use) return false;
    return use.type === "read" || (use.type === "consume" && use.isMeal && held.step < use.portions);
  }

  noticed(world: HandsWorld, rivalDistance: number): string | null {
    const nearest = this.#held(world.selfId) ? null : this.#nearest(world, rivalDistance, this.#offered(world));
    return nearest && !nearest.isVacant ? nearest.id : null;
  }

  isUsable(world: HandsWorld, rivalDistance: number): boolean {
    const held = this.#held(world.selfId);
    if (!held) return this.#catching.incoming(world) !== null || this.#nearest(world, rivalDistance, this.#offered(world)) !== null;
    return specOf(held.id)!.use.type !== "spray" || this.#placeFor(held, world) !== null;
  }

  hint(world: HandsWorld, rivalDistance: number): ThingHint | null {
    const { self, selfId, elevation } = world;
    const held = this.#held(selfId);
    const isFresh = world.isByTouch || performance.now() - this.#changedAt < HINT_LINGERS_MS;
    const overhead = [self.x * WORLD_SCALE, elevation + 2.2, self.y * WORLD_SCALE] as const;
    const place = held && this.#placeFor(held, world);
    if (place) return { ...labelFor(place, this.#titleOf(place), world.sight, this.#offered(world)), keys: [["E", "Put back"]] };
    if (held) return isFresh || held.note ? { at: overhead, ...(held.isUsed && { title: this.#titleOf({ id: held.id, spec: specOf(held.id)! }) }), note: held.note, keys: isFresh ? hintHeld(held, specOf(held.id)!) : [] } : null;
    const incoming = this.#catching.incoming(world);
    if (incoming) return { at: overhead, keys: this.#catching.isAwaiting(incoming) ? [] : [["E", "Catch"]] };
    const nearest = this.#nearest(world, rivalDistance, this.#offered(world));
    if (nearest) return { ...labelFor(nearest, this.#titleOf(nearest), world.sight, this.#offered(world)), keys: nearest.isVacant ? [["E", "Take another"]] : nearest.press ? [["E", nearest.press.action]] : hintLoose(nearest.spec) };
    const worn = this.#worn(selfId);
    const use = worn && specOf(worn)!.use;
    return use && use.type === "wear" && isFresh ? { at: overhead, keys: [["Q", use.stop]] } : null;
  }

  #titleOf({ id, spec, press }: Pick<FoundThing, "id" | "spec" | "press">): string {
    return press?.title ?? spec.titled?.(this.#store.get(id)?.made ?? []) ?? spec.name;
  }

  #reachOut(world: HandsWorld): boolean {
    const isComing = this.#catching.reachOut(world);
    if (isComing) this.#catch(world);
    return isComing;
  }

  #catch(world: HandsWorld): void {
    const caught = this.#catching.caught(world);
    if (caught) this.#take(caught, world, false);
  }

  #nearest(world: HandsWorld, rivalDistance: number, among: readonly FoundThing[], isSeen = false): FoundThing | null {
    const { selfId, self, elevation, sight, isBusy } = world;
    if (isBusy || (this.#store.heldBy(selfId) && !this.#held(selfId))) return null;
    const isBelow = world.isDownstairs(self.x * WORLD_SCALE, self.y * WORLD_SCALE, elevation);
    let best: FoundThing | null = null;
    let least = Infinity;
    for (const thing of among) {
      const [x, y, z] = thing.spot.at;
      if (Math.abs(y - elevation) > SAME_STOREY || world.isDownstairs(x, z, y) !== isBelow || !world.isAhead({ x, z })) continue;
      const [dx, dy] = [x / WORLD_SCALE - self.x, z / WORLD_SCALE - self.y];
      const away = Math.hypot(dx, dy);
      if (away * WORLD_SCALE > SIGHT_REACH) continue;
      const off = sight ? offCentre(sight, thing) : Infinity;
      const gap = Math.min(away, ...thing.colliders.map((collider) => distanceToCollider(collider, self.x, self.y))) * WORLD_SCALE;
      if (off >= 1 && (isSeen || away > rivalDistance || gap > REACH || away * WORLD_SCALE > REACH + thing.spec.halfLength)) continue;
      const facing = (dx * Math.sin(self.angle) + dy * Math.cos(self.angle)) / Math.max(1, away);
      const score = off < 1 ? off - LOOKED_AT : gap - facing * FACING_COUNTS;
      if (score < least) [best, least] = [thing, score];
    }
    return best;
  }

  #held(avatarId: string): HeldThing | null {
    const held = this.#store.heldBy(avatarId);
    return held && specOf(held.id) ? held : null;
  }

  #worn(avatarId: string): string | null {
    const worn = this.#store.wornBy(avatarId);
    return worn && specOf(worn) ? worn : null;
  }

  #returnUnknown(world: HandsWorld): void {
    for (const id of [this.#store.heldBy(world.selfId)?.id, this.#store.wornBy(world.selfId)]) if (id && !specOf(id) && this.#stage.goods.isLost(id)) this.#ask({ type: "return_thing", id }, world);
  }

  #loose(): readonly FoundThing[] {
    return this.#stage.loose.filter(({ id }) => !isBehindGlass(id) || this.#store.get(id) !== null);
  }

  #offered({ self }: HandsWorld): readonly FoundThing[] {
    return [...this.#loose(), ...this.#stage.vacancies, ...this.#stage.uses.near(self.x * WORLD_SCALE, self.y * WORLD_SCALE), ...this.#stage.goods.near(self.x * WORLD_SCALE, self.y * WORLD_SCALE, SIGHT_REACH)];
  }

  #placeFor({ id }: HeldThing, world: HandsWorld, isSeen = false): FoundThing | null {
    const isSpare = id === spareOf(kindOf(id), world.selfId);
    return this.#nearest(world, Infinity, [...this.#stage.gapOf(id), ...this.#stage.vacancies.filter((vacancy) => vacancy.id === id || (isSpare && kindOf(vacancy.id) === kindOf(id)))], isSeen);
  }

  #putBack(held: HeldThing, world: HandsWorld, isSeen = false): boolean {
    if (!this.#placeFor(held, world, isSeen)) return false;
    this.#ask({ type: "return_thing", id: held.id }, world);
    specOf(held.id)!.sound(this.#sounds().inHand, "put", 1);
    return true;
  }

  #takeNearest(world: HandsWorld, rivalDistance: number, isUsed: boolean, isSeen = false): boolean {
    const thing = this.#nearest(world, rivalDistance, this.#offered(world), isSeen);
    if (!thing) return false;
    const request = thing.press?.request;
    const spare = thing.isVacant ? kindOf(thing.id) : request?.type === "lend" ? request.kind : null;
    if (spare) {
      const { x, y } = world.self;
      this.#ask({ type: "take_thing", id: spareOf(spare, world.selfId), x, y, isUsed: thing.spec.use.type === "ride" && isUsed }, world);
      thing.spec.sound(this.#sounds().inHand, "take", 1);
      if (request?.type === "lend" && request.told) this.#send(request.told);
    } else if (request && request.type !== "lend") this.#send(request);
    else this.#take(thing, world, isUsed);
    return true;
  }

  #take({ id, spec, spot }: Pick<FoundThing, "id" | "spec" | "spot">, world: HandsWorld, isUsed: boolean): void {
    const { self } = world;
    const [x, , z] = spot.at;
    const isRidden = spec.use.type === "ride" && isUsed;
    const isRacked = this.#stage.isRacked(id);
    this.#ask({ type: "take_thing", id, x: x / WORLD_SCALE, y: z / WORLD_SCALE, isUsed: isRidden }, world);
    spec.sound(this.#sounds().inHand, "take", 1);
    rehearseLean(spec, { x, z }, world);
    if (spec.carry.type === "held" && !isRidden) {
      if (!self.sittingOnId && !this.#store.rallyOf(id)) self.angle = Math.atan2(x / WORLD_SCALE - self.x, z / WORLD_SCALE - self.y);
      return;
    }
    if (isRacked) return;
    const [, qy, , qw] = spot.turn;
    [self.x, self.y, self.angle] = [x / WORLD_SCALE, z / WORLD_SCALE, 2 * Math.atan2(qy, qw)];
    if (spec.carry.type === "beside" && !isRidden) this.#shift(self, spec.carry.offset, -1);
  }

  #takeOff(world: HandsWorld): boolean {
    const id = this.#worn(world.selfId);
    if (!id || world.isBusy) return false;
    this.#ask({ type: "wear_thing", id, isWorn: false }, world);
    return true;
  }

  #wishFor({ isUsed }: HeldThing, { carry }: ThingSpec, { self }: HandsWorld): Wish {
    const from = { ...self };
    if (carry.type === "held") this.#shift(from, [0, IN_FRONT], 1);
    else if (!isUsed) this.#shift(from, carry.offset, 1);
    return { x: from.x * WORLD_SCALE, z: from.y * WORLD_SCALE, yaw: self.angle };
  }

  #seekPin(spec: ThingSpec, world: HandsWorld): Search {
    const { self: { x, y, angle } } = world;
    return seekPin({ x: x * WORLD_SCALE, z: y * WORLD_SCALE, yaw: angle }, this.#stage.loose.flatMap((thing) => (thing.spec === spec ? [thing.spot] : [])), world);
  }

  #settleDown(held: HeldThing | null, world: HandsWorld): void {
    if (this.#seeking && this.#seeking.id !== held?.id) this.#seeking = null;
    const step = this.#seeking && advance(this.#seeking.search);
    if (!step?.done) return;
    this.#seeking = null;
    this.putDown(world, step.value);
  }

  #shift(self: OwnBody, [side, ahead]: readonly [number, number], sign: 1 | -1): void {
    const [sin, cos] = [Math.sin(self.angle), Math.cos(self.angle)];
    self.x += (sign * (side * cos + ahead * sin)) / WORLD_SCALE;
    self.y += (sign * (ahead * cos - side * sin)) / WORLD_SCALE;
    self.vx = self.vy = 0;
  }

  #frame(path: readonly ThingSpot[], { areas }: HandsWorld) {
    const last = path.at(-1)!;
    const { frame, origin } = areas.frameAt(last.at[0], last.at[2]);
    const [spot, flight] = [moveSpot(last, origin, -1), path.map((point) => moveSpot(point, origin, -1))];
    return { frame, spot, flight };
  }

  #throw({ id, step, isUsed }: HeldThing, spec: ThingSpec, world: HandsWorld): void {
    const carriage = this.#carriageOf(world.selfId, id);
    const thrown = throwOf(spec, step);
    if (!thrown || !carriage || (!isUsed && this.#store.secondsSinceStep(id) < BETWEEN_USES)) return;
    this.#catching.noteThrow();
    const { path, isSwallowed } = throwFrom(releasedFrom(carriage), thrown, spec, world, this.#people(), this.#stage.goals);
    this.#letGo(id, path, world, isSwallowed);
  }

  #letGo(id: string, path: readonly ThingSpot[], world: HandsWorld, isSwallowed = false): void {
    const isGone = isSwallowed || ["light", "fragile"].includes(specOf(id)!.body.type);
    const { frame, spot, flight } = this.#frame(path, world);
    this.#ask(isGone ? { type: "finish_thing", id, departure: { frame, flight } } : { type: "put_thing", id, frame, spot, flight }, world);
  }

  make(making: Making, at: Vec, world: HandsWorld): void {
    this.#ask({ type: "make_thing", ...making, x: at[0] / WORLD_SCALE, y: at[2] / WORLD_SCALE, ...this.#standAt(at, world) }, world);
  }

  put(id: string, at: Vec, world: HandsWorld): void {
    this.#ask({ type: "put_thing", id, ...this.#standAt(at, world) }, world);
  }

  #standAt([x, y, z]: Vec, world: HandsWorld) {
    const { frame, spot } = this.#frame([{ at: [x, y, z], turn: [0, 0, 0, 1] }], world);
    return { frame, spot, flight: null };
  }

  #raise({ id, step }: HeldThing, world: HandsWorld): void {
    this.#ask({ type: "use_thing", id, step: (step % LAST_STEP) + 1, isUsed: true }, world);
  }

  #lower({ id, step }: HeldThing, { use }: ThingSpec, world: HandsWorld): void {
    if (use.type === "raise" && use.burnsOut) this.#finish(id, world);
    else this.#ask({ type: "use_thing", id, step, isUsed: false }, world);
  }

  #isNearFlame({ id }: HeldThing, { selfId }: HandsWorld): boolean {
    const own = this.#carriageOf(selfId, id);
    return this.#stage.carried.some(({ id: otherId, by, spec }) => {
      if (!own || by === selfId || spec !== specOf(id)) return false;
      const other = this.#carriageOf(by, otherId);
      return other !== null && other.motion.used > 0.5 && Math.hypot(...[12, 13, 14].map((i) => own.matrix.elements[i]! - other.matrix.elements[i]!)) < CATCHES_FIRE;
    });
  }

  #finish(id: string, world: HandsWorld): void {
    this.#ask({ type: "finish_thing", id, departure: null }, world);
  }

  #water({ id }: HeldThing, world: HandsWorld): void {
    const now = performance.now();
    if (now - this.#splashedAt < BETWEEN_SPLASHES_MS) return;
    this.#splashedAt = now;
    const { x, y, angle } = world.self;
    const [spotX, spotZ] = [x * WORLD_SCALE + Math.sin(angle) * SPLASHES.ahead, y * WORLD_SCALE + Math.cos(angle) * SPLASHES.ahead];
    const ids = this.#stage.eaten.filter((home) => GROWING.has(specOf(home.id)!) && Math.hypot(home.x - spotX, home.z - spotZ) < SPLASHES.reach).map((home) => home.id);
    if (ids.length > 0) this.#ask({ type: "water_things", id, ids }, world);
  }

  #kick(world: HandsWorld): void {
    const touched = this.#footwork.touch(this.#stage.loose, world, this.#catching.threwAt);
    if (touched) this.#sendOff(touched.thing, touched.push, world);
  }

  #strikeNearest(world: HandsWorld, rivalDistance: number): boolean {
    const thing = this.#nearest(world, rivalDistance, this.#loose());
    if (!thing || !isSpringy(thing.spec)) return false;
    this.#footwork.leave();
    this.#sendOff(thing, strike(world.self.angle, world.aim, runningOf(world.self)), world);
    return true;
  }

  #sendOff({ id, spec, spot }: FoundThing, velocity: THREE.Vector3, world: HandsWorld): void {
    const { x, y } = world.self;
    const launch = { at: new THREE.Vector3(...spot.at), turn: new THREE.Quaternion(...spot.turn), velocity, spin: spinOf(velocity, spec.body) };
    this.#catching.noteThrow();
    this.#ask({ type: "kick_thing", id, x, y, ...this.#frame(letFly(spec, launch, world), world) }, world);
  }

  #countBasket(world: HandsWorld): void {
    const tally = this.#counting.due(this.#stage.loose);
    if (!tally) return;
    const { x, y } = world.self;
    this.#ask({ type: "count_thing", id: tally.id, x, y, ...this.#frame([tally.spot], world), flight: null }, world);
    tally.spec.sound(this.#sounds().inHand, "step", 1);
  }

  #stepAside({ self, elevation }: HandsWorld, colliders: readonly Collider[]): void {
    const { x, y } = resolveCircleCollisions(self.x, self.y, PLAYER_COLLISION_RADIUS, colliders, elevation);
    self.x = x;
    self.y = y;
    self.vx = self.vy = 0;
  }

  #signal(id: string, signal: number, atMostEvery: number): void {
    const last = this.#store.lastSignal(id);
    if (!last || last.seconds > atMostEvery) this.#send({ type: "signal_thing", id, signal });
  }

  #ask(request: ThingRequest, { selfId }: HandsWorld): void {
    this.#changedAt = performance.now();
    this.#store.expect(request, selfId);
    this.#counting.note(request);
    this.#send(request);
  }
}
