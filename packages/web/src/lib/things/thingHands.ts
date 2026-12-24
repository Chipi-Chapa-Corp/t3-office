import { type Collider, distanceToCollider, type Facing, LAST_STEP, type ThingRequest, type ThingSignal, type ThingSpot, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { resolveCircleCollisions } from "../collisions.ts";
import { PLAYER_COLLISION_RADIUS } from "../playerMotion.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { moveSpot, type ThingAreas } from "./areas.ts";
import { GROWING, specOf } from "./catalog.ts";
import type { Toss } from "./crash.ts";
import { letFly } from "./falling.ts";
import type { Launch } from "./flight.ts";
import { findAim } from "./goals.ts";
import { type LeaningWorld, rehearseLean, seekLean } from "./leaning.ts";
import { arcTo, lob } from "./lob.ts";
import { findFriend, passTo } from "./pass.ts";
import { findSpot, type Wish } from "./placing.ts";
import { collideThing } from "./spots.ts";
import { type ThingSpec, throwOf } from "./thing.ts";
import type { Carriage, FoundThing, IncomingThing, ThingStage } from "./thingStage.ts";
import type { HeldThing, ThingStore } from "./thingStore.ts";

const REACH = 1.3;
const FACING_COUNTS = 0.6;
const HINT_LINGERS_MS = 5_000;
const IN_FRONT = 0.55;
const TABLE = 0.2;
const HIGHEST_THROW = 1.2;
const SEEKS_MS = 2;
const FOOT_REACH = 0.24;
const KICK_SHARE = 1.25;
const KICK_LIFT = 0.28;
const SLOWEST_KICK = 1.5;
const BETWEEN_KICKS_MS = 260;
const BETWEEN_USES = 0.45;
const JUST_THROWN_MS = 700;
const BETWEEN_SPLASHES_MS = 500;
const SPLASHES = { ahead: 0.75, reach: 1.3 } as const;
const AS_IT_IS: Toss = { velocity: new THREE.Vector3(), spin: new THREE.Vector3() };
const CATCHES_FIRE = 0.65;
const CATCH = { reach: 1.25, foreseen: 1.2, atHand: 0.035 } as const;

export interface OwnBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  readonly facing: Facing;
  readonly sittingOnId: string | null;
}

export interface HandsWorld extends LeaningWorld {
  readonly selfId: string;
  readonly self: OwnBody;
  readonly elevation: number;
  readonly aim: number;
  readonly areas: ThingAreas;
  readonly isBusy: boolean;
}

type HintKeys = readonly (readonly [key: string, action: string])[];

export interface ThingHint {
  readonly keys: HintKeys;
  readonly note?: string | undefined;
  readonly at: readonly [number, number, number];
}

function hintHeld({ step, isUsed }: HeldThing, spec: ThingSpec): HintKeys {
  const { use } = spec;
  const down = ["Q", "Put down"] as const;
  const thrown = throwOf(spec, step);
  if (thrown) return [["E", thrown.start], ...(spec.isPaper ? [["R", "Write on it"] as const] : []), down];
  if (use.type === "tune") return [["E", step === 0 ? use.start : step < use.tunes.length ? use.next : use.stop], down];
  if (!isUsed) return [["E", use.start], down];
  if (use.type === "read") return [["E", use.next], ["Q", use.stop]];
  if (use.type === "raise") return use.again ? [["E", use.again], ["Q", use.stop]] : [["E", use.stop]];
  if (use.type === "ride" || use.type === "play") return [["E", use.stop], use.signals.hint];
  if (use.type === "pour") return [["E", use.stop]];
  return [down];
}

function spinOf(velocity: THREE.Vector3, body: ThingSpec["body"]): THREE.Vector3 {
  return new THREE.Vector3(velocity.z, 0, -velocity.x).multiplyScalar(body.type === "round" ? 0.6 / body.radius : 0.5);
}

function releasedFrom({ matrix }: Carriage): Pick<Launch, "at" | "turn"> {
  const [at, turn] = [new THREE.Vector3(), new THREE.Quaternion()];
  matrix.decompose(at, turn, new THREE.Vector3());
  return { at, turn };
}

export class ThingHands {
  readonly #store: ThingStore;
  readonly #stage: ThingStage;
  readonly #carriageOf: (avatarId: string, id: string) => Carriage | null;
  readonly #send: (request: ThingRequest | ThingSignal) => void;
  readonly #sounds: () => OfficeSoundEngine;
  readonly #people: () => Iterable<THREE.Vector3>;
  #changedAt = 0;
  #kickedAt = -Infinity;
  #awaited: string | null = null;
  #splashedAt = 0;
  #seeking: { readonly id: string; readonly steps: ReturnType<typeof seekLean> } | null = null;

  constructor(
    store: ThingStore,
    stage: ThingStage,
    carriageOf: (avatarId: string, id: string) => Carriage | null,
    send: (request: ThingRequest | ThingSignal) => void,
    sounds: () => OfficeSoundEngine,
    people: () => Iterable<THREE.Vector3>,
  ) {
    this.#store = store;
    this.#stage = stage;
    this.#carriageOf = carriageOf;
    this.#send = send;
    this.#sounds = sounds;
    this.#people = people;
  }

  pressUse(world: HandsWorld, rivalDistance: number): boolean {
    const held = this.#store.heldBy(world.selfId);
    if (!held) return this.#awaitCatch(world) || this.#takeNearest(world, rivalDistance, true);
    const spec = specOf(held.id)!;
    const { use, carry } = spec;
    const { id, step, isUsed } = held;
    if (throwOf(spec, step)) this.#throw(held, spec, world);
    else if (use.type === "ride") {
      if (isUsed) return this.putDown(world);
      if (carry.type === "beside") this.#shift(world.self, carry.offset, 1);
      this.#ask({ type: "use_thing", id, step, isUsed: true }, world);
    } else if (use.type === "tune") this.#ask({ type: "use_thing", id, step: (step + 1) % (use.tunes.length + 1), isUsed: false }, world);
    else if (use.type === "wear") this.#ask({ type: "wear_thing", id, isWorn: true }, world);
    else if (use.type === "release") this.lose(world, AS_IT_IS);
    else if (use.type === "raise" && (use.again || !isUsed)) this.#ask({ type: "use_thing", id, step: (step % LAST_STEP) + 1, isUsed: true }, world);
    else if (use.type === "consume") {
      if (step < use.portions) this.#ask({ type: "use_thing", id, step: step + 1, isUsed: false }, world);
    } else if (use.type === "read") this.#ask({ type: "use_thing", id, step: isUsed ? (step + 1) % use.pages : step, isUsed: true }, world);
    else if (isUsed) this.#lower(held, spec, world);
    else this.#ask({ type: "use_thing", id, step, isUsed: true }, world);
    return true;
  }

  pressCarry(world: HandsWorld, rivalDistance: number): boolean {
    const held = this.#store.heldBy(world.selfId);
    if (!held) return this.#takeNearest(world, rivalDistance, false) || this.#takeOff(world);
    const spec = specOf(held.id)!;
    if (held.isUsed && spec.use.type !== "ride") this.#lower(held, spec, world);
    else this.#seeking = { id: held.id, steps: seekLean(spec, this.#wishFor(held, spec, world), world) };
    return true;
  }

  pressSignal(code: string, { selfId }: HandsWorld): boolean {
    const held = this.#store.heldBy(selfId);
    const use = held?.isUsed && specOf(held.id)!.use;
    if (!use || (use.type !== "ride" && use.type !== "play")) return false;
    const signal = use.signals.keys[code];
    if (signal === undefined) return false;
    this.#send({ type: "signal_thing", id: held.id, signal });
    return true;
  }

  putDown(world: HandsWorld, leaned: ThingSpot | null = null): boolean {
    const { self, selfId, colliders } = world;
    const held = this.#store.heldBy(selfId);
    if (!held) return false;
    const spec = specOf(held.id)!;
    const laid = findSpot(spec, spec.rests.put, this.#wishFor(held, spec, world), world);
    const isOnTable = laid !== null && laid.at[1] > world.groundAt(laid.at[0], laid.at[2]) + TABLE;
    const spot = isOnTable ? laid : (leaned ?? laid);
    if (!spot) return true;
    this.#ask({ type: "put_thing", id: held.id, ...this.#frame([spot], world), flight: null }, world);
    if (spec.isSolid) this.#stepAside(self, [...colliders, ...collideThing(spec.model, spot)]);
    spec.sound(this.#sounds(), "put", 1);
    return true;
  }

  lose(world: HandsWorld, { velocity, spin }: Toss): void {
    const held = this.#store.heldBy(world.selfId);
    const carriage = held && this.#carriageOf(world.selfId, held.id);
    if (carriage) this.#letGo(held.id, letFly(specOf(held.id)!, { ...releasedFrom(carriage), velocity, spin }, world), world);
  }

  isWritable({ selfId }: HandsWorld): boolean {
    const held = this.#store.heldBy(selfId);
    return held !== null && specOf(held.id)!.isPaper === true;
  }

  write(note: string, world: HandsWorld): void {
    if (this.isWritable(world)) this.#ask({ type: "write_thing", id: this.#store.heldBy(world.selfId)!.id, note }, world);
  }

  live(world: HandsWorld): void {
    const held = this.#store.heldBy(world.selfId);
    const use = held && specOf(held.id)!.use;
    if (use?.type === "pour" && held!.isUsed) this.#water(held!, world);
    const seconds = held ? this.#store.secondsSinceStep(held.id) : 0;
    const isEaten = use?.type === "consume" && !use.leftover && held!.step >= use.portions && seconds > use.seconds;
    const isBurnt = use?.type === "raise" && use.burnsOut && held!.isUsed && seconds > use.seconds;
    if (isEaten || isBurnt) this.#finish(held!.id, world);
    else if (use?.type === "raise" && use.burnsOut && !held!.isUsed && this.#isNearFlame(held!, world)) this.pressUse(world, Infinity);
    if (!held) this.#catch(world);
    this.#kick(world);
    this.#settleDown(held, world);
  }

  isWishingForSeat({ selfId }: HandsWorld): boolean {
    const held = this.#store.heldBy(selfId);
    const use = held && !held.isUsed && specOf(held.id)!.use;
    if (!use) return false;
    return use.type === "read" || (use.type === "consume" && use.isMeal && held.step < use.portions);
  }

  hint(world: HandsWorld, rivalDistance: number): ThingHint | null {
    const { self, selfId, elevation } = world;
    const held = this.#store.heldBy(selfId);
    const isFresh = performance.now() - this.#changedAt < HINT_LINGERS_MS;
    const overhead = [self.x * WORLD_SCALE, elevation + 2.2, self.y * WORLD_SCALE] as const;
    if (held) return isFresh || held.note ? { at: overhead, note: held.note, keys: isFresh ? hintHeld(held, specOf(held.id)!) : [] } : null;
    const incoming = this.#incoming(world);
    if (incoming) return { at: overhead, keys: this.#awaited === incoming.id ? [] : [["E", "Catch"]] };
    const nearest = this.#nearest(world, rivalDistance);
    if (nearest) {
      const { spec, spot } = nearest;
      const above = spec.isSolid ? 1.35 : 0.45;
      return { at: [spot.at[0], spot.at[1] + above, spot.at[2]], keys: spec.use.type === "ride" ? [["E", spec.use.start], ["Q", "Take"]] : [["E", `Take the ${spec.name.toLowerCase()}`]] };
    }
    const worn = this.#store.wornBy(selfId);
    const use = worn && specOf(worn)!.use;
    return use && use.type === "wear" && isFresh ? { at: overhead, keys: [["Q", use.stop]] } : null;
  }

  #incoming({ self, elevation, isBusy }: HandsWorld): IncomingThing | null {
    if (isBusy || performance.now() - this.#kickedAt < JUST_THROWN_MS) return null;
    const incoming = this.#stage.incomingTo(new THREE.Vector3(self.x * WORLD_SCALE, elevation, self.y * WORLD_SCALE));
    return incoming && incoming.gap < CATCH.reach && incoming.seconds < CATCH.foreseen ? incoming : null;
  }

  #awaitCatch(world: HandsWorld): boolean {
    const incoming = this.#incoming(world);
    if (!incoming) return false;
    this.#awaited = incoming.id;
    this.#catch(world);
    return true;
  }

  #catch(world: HandsWorld): void {
    if (this.#awaited === null) return;
    const incoming = this.#incoming(world);
    if (incoming?.id !== this.#awaited) this.#awaited = null;
    else if (incoming.seconds <= CATCH.atHand) {
      this.#awaited = null;
      this.#take(incoming, world, false);
    }
  }

  #nearest({ self, isBusy }: HandsWorld, rivalDistance: number): FoundThing | null {
    if (isBusy) return null;
    let best: FoundThing | null = null;
    let least = Infinity;
    for (const thing of this.#stage.loose) {
      const [dx, dy] = [thing.spot.at[0] / WORLD_SCALE - self.x, thing.spot.at[2] / WORLD_SCALE - self.y];
      const away = Math.hypot(dx, dy);
      if (away * WORLD_SCALE > REACH + thing.spec.halfLength || away > rivalDistance) continue;
      const gap = Math.min(away, ...thing.colliders.map((collider) => distanceToCollider(collider, self.x, self.y))) * WORLD_SCALE;
      if (gap > REACH) continue;
      const facing = (dx * Math.sin(self.angle) + dy * Math.cos(self.angle)) / Math.max(1, away);
      const score = gap - facing * FACING_COUNTS;
      if (score < least) [best, least] = [thing, score];
    }
    return best;
  }

  #takeNearest(world: HandsWorld, rivalDistance: number, isUsed: boolean): boolean {
    const thing = this.#nearest(world, rivalDistance);
    if (thing) this.#take(thing, world, isUsed);
    return thing !== null;
  }

  #take({ id, spec, spot }: Pick<FoundThing, "id" | "spec" | "spot">, world: HandsWorld, isUsed: boolean): void {
    const { self } = world;
    const [x, , z] = spot.at;
    const isRidden = spec.use.type === "ride" && isUsed;
    this.#ask({ type: "take_thing", id, x: x / WORLD_SCALE, y: z / WORLD_SCALE, isUsed: isRidden }, world);
    spec.sound(this.#sounds(), "take", 1);
    rehearseLean(spec, { x, z }, world);
    if (spec.carry.type === "held") {
      if (!self.sittingOnId && !this.#store.rallyOf(id)) self.angle = Math.atan2(x / WORLD_SCALE - self.x, z / WORLD_SCALE - self.y);
      return;
    }
    const [, qy, , qw] = spot.turn;
    [self.x, self.y, self.angle] = [x / WORLD_SCALE, z / WORLD_SCALE, 2 * Math.atan2(qy, qw)];
    if (!isRidden) this.#shift(self, spec.carry.offset, -1);
  }

  #takeOff(world: HandsWorld): boolean {
    const id = this.#store.wornBy(world.selfId);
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

  #settleDown(held: HeldThing | null, world: HandsWorld): void {
    if (this.#seeking && this.#seeking.id !== held?.id) this.#seeking = null;
    if (!this.#seeking) return;
    const from = performance.now();
    let step = this.#seeking.steps.next();
    while (!step.done && performance.now() - from < SEEKS_MS) step = this.#seeking.steps.next();
    if (!step.done) return;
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

  #throw({ id, step }: HeldThing, spec: ThingSpec, world: HandsWorld): void {
    const { self, selfId, aim } = world;
    const carriage = this.#carriageOf(selfId, id);
    const thrown = throwOf(spec, step);
    if (!thrown || !carriage || this.#store.secondsSinceStep(id) < BETWEEN_USES) return;
    this.#kickedAt = performance.now();
    const from = releasedFrom(carriage);
    const { aims, speed, loft } = thrown;
    if (aims === "people") {
      const friend = findFriend(this.#people(), from.at, self.angle);
      if (friend) return this.#letGo(id, letFly(spec, passTo(friend, spec, from, (velocity) => spinOf(velocity, spec.body), world), world), world);
    } else if (aims) {
      const goal = findAim(this.#stage.goals, aims, from.at, self.angle);
      if (goal?.isIn) return this.#letGo(id, lob(from, goal), world, goal.goal.kind === "bin");
      if (goal) return this.#fling(id, from, arcTo(from.at, goal.at).velocity, world);
    }
    const up = Math.min(HIGHEST_THROW, aim) * loft;
    const [forward, rise] = [Math.cos(up) * speed, Math.sin(up) * speed];
    this.#fling(id, from, new THREE.Vector3(Math.sin(self.angle) * forward + self.vx * WORLD_SCALE, rise, Math.cos(self.angle) * forward + self.vy * WORLD_SCALE), world);
  }

  #fling(id: string, from: Pick<Launch, "at" | "turn">, velocity: THREE.Vector3, world: HandsWorld): void {
    const spec = specOf(id)!;
    this.#letGo(id, letFly(spec, { ...from, velocity, spin: spinOf(velocity, spec.body) }, world), world);
  }

  #letGo(id: string, path: readonly ThingSpot[], world: HandsWorld, isGone = ["light", "fragile"].includes(specOf(id)!.body.type)): void {
    const { frame, spot, flight } = this.#frame(path, world);
    this.#ask(isGone ? { type: "finish_thing", id, departure: { frame, flight } } : { type: "put_thing", id, frame, spot, flight }, world);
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
    const { self, elevation } = world;
    const velocity = new THREE.Vector3(self.vx * WORLD_SCALE, 0, self.vy * WORLD_SCALE);
    const pace = velocity.length();
    if (pace < SLOWEST_KICK || performance.now() - this.#kickedAt < BETWEEN_KICKS_MS) return;
    for (const { id, spec, spot } of this.#stage.loose) {
      if (spec.use.type !== "throw" || spec.body.type === "fragile" || spec.isPaper) continue;
      const away = new THREE.Vector3(spot.at[0] - self.x * WORLD_SCALE, 0, spot.at[2] - self.y * WORLD_SCALE);
      if (away.length() > FOOT_REACH + spec.halfLength || spot.at[1] - elevation > 0.6 || away.dot(velocity) < 0) continue;
      const push = velocity.clone().normalize().add(away.normalize()).normalize().multiplyScalar(pace * KICK_SHARE);
      push.y = pace * KICK_LIFT;
      const launch = { at: new THREE.Vector3(...spot.at), turn: new THREE.Quaternion(...spot.turn), velocity: push, spin: spinOf(push, spec.body) };
      this.#kickedAt = performance.now();
      this.#ask({ type: "kick_thing", id, x: self.x, y: self.y, ...this.#frame(letFly(spec, launch, world), world) }, world);
      return;
    }
  }

  #stepAside(self: OwnBody, colliders: readonly Collider[]): void {
    const { x, y } = resolveCircleCollisions(self.x, self.y, PLAYER_COLLISION_RADIUS, colliders);
    self.x = x;
    self.y = y;
    self.vx = self.vy = 0;
  }

  #ask(request: ThingRequest, { selfId }: HandsWorld): void {
    this.#changedAt = performance.now();
    this.#store.expect(request, selfId);
    this.#send(request);
  }
}
