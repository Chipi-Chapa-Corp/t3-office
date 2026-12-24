import * as THREE from "three";
import type { Vec } from "../world/sculptor.ts";
import { type BearerBody, isInsideHead, showHead } from "./bearerBody.ts";
import { BesideWalls, type Surroundings } from "./besideWalls.ts";
import { dance } from "./dancing.ts";
import type { Beat } from "./effects/boomboxes.ts";
import { specOf } from "./catalog.ts";
import { Dribbling } from "./dribbling.ts";
import { Handover } from "./handover.ts";
import { grasp, holdThing, wearThing } from "./holding.ts";
import { LegSwing } from "./legSwing.ts";
import { AT_REST, type Hold, type ThingCarry, type ThingMotion, type ThingSpec, type ThingUse } from "./thing.ts";
import { Reaching } from "./reaching.ts";
import { type Rider, standUp } from "./rider.ts";
import { riderFor } from "./riding.ts";
import { Sharing } from "./sharing.ts";
import { ShelterTilt } from "./shelterTilt.ts";
import { graspBackRest, isBehind, keepAhead, type Runner } from "./shoving.ts";
import type { Carriage, IncomingThing } from "./thingStage.ts";
import type { HeldThing, ThingStore } from "./thingStore.ts";
import type { Pull } from "./tugging.ts";

const GRASP_SECONDS = 0.18;
const RAISE_SPEED = 9;
const GLIDE_SPEED = 22;
const WORN: ThingMotion = { ...AT_REST, used: 1 };
const BEAT_SECONDS: Readonly<Record<Exclude<ThingUse["type"], "play" | "raise" | "consume" | "pour" | "snap" | "tug">, number>> = { ride: 0.3, throw: 0.3, tune: 0.3, release: 0.3, spray: 0.3, fixed: 0.3, wipe: 0.3, read: 0.65, wear: 0.3 };
const CATCH = { seconds: 0.42, give: 0.34 } as const;
const AT_THE_MOUTH = 0.6;
const LEAVES_TIME_TO_TALK: ReadonlySet<ThingUse["type"]> = new Set(["raise", "consume"]);
const PUSH_EASES = 12;
const STRIDE_SETTLES = 12;
const LEG_REACH = 1.8;
const KNEE = 0.6;
const STROLLS = 0.4;
const LEANS = { back: 0.26, heaving: 0.24 } as const;
const SWING = { perMetrePerSecond: 0.13, furthest: 0.8, stiffness: 42, damping: 4.6, longestStep: 1 / 30, fastest: 8 } as const;

export interface BearerStep {
  readonly body: BearerBody;
  readonly distance: number;
  readonly yaw: number;
  readonly slope: number;
  readonly isAloft: boolean;
  readonly dt: number;
  readonly view: THREE.Matrix4 | null;
  readonly isGesturing: boolean;
  readonly around: () => Surroundings;
}

interface Bearer {
  readonly id: string;
  readonly body: BearerBody;
  readonly rider: Rider | null;
  readonly hasSaddle: boolean;
  readonly matrix: THREE.Matrix4;
  readonly swing: Swing;
  readonly sharing: Sharing | null;
  readonly tilt: ShelterTilt | null;
  readonly besideWalls: BesideWalls;
  readonly dribbling: Dribbling | null;
  motion: ThingMotion;
  grasp: number;
  used: number;
  isFree: readonly [right: boolean, left: boolean];
  fretting: THREE.Vector3 | null;
  readonly caughtAt: THREE.Matrix4 | null;
  heldFor: number;
}

interface Swing {
  readonly from: THREE.Vector2;
  readonly at: THREE.Vector2;
  readonly speed: THREE.Vector2;
}

export interface Sky {
  readonly caughtAt: (id: string) => THREE.Matrix4 | null;
  readonly incomingTo: (person: THREE.Vector3) => IncomingThing | null;
  readonly beatAt: (person: THREE.Vector3) => Beat | null;
  readonly pullOn: (avatarId: string) => Pull | null;
}

interface Hat {
  readonly id: string;
  readonly body: BearerBody;
  readonly matrix: THREE.Matrix4;
  isSeen: boolean;
}

interface Stride {
  speed: number;
  yaw: number;
  pushing: number;
}

const fret = new THREE.Vector3();

function glide(bearer: Bearer, hold: Hold, dt: number): Hold {
  const [right, left] = hold.hands;
  if (!left) return hold;
  bearer.fretting = (bearer.fretting ?? new THREE.Vector3(...left.at)).lerp(fret.set(...left.at), 1 - Math.exp(-dt * GLIDE_SPEED));
  return { ...hold, hands: [right, { ...left, at: bearer.fretting.toArray() }] };
}

function drawnBy(use: ThingUse, { signal, seconds }: { readonly signal: number; readonly seconds: number }): { readonly hold: Hold; readonly isDown: boolean } | null {
  if (use.type !== "raise" || !use.draws || seconds >= use.draws.seconds) return null;
  const share = seconds / use.draws.seconds;
  return { hold: use.draws.hold(signal, share), isDown: use.draws.isDown(share) };
}

function usedHold(use: ThingUse, carry: Hold, signal: number, bearer: Bearer, dt: number): Hold {
  if (use.type === "consume" || use.type === "read" || use.type === "pour" || use.type === "tune" || use.type === "snap") return use.hold;
  if (use.type === "raise") return use.hold(bearer.motion.beat);
  if (use.type === "throw") return use.windUp ?? carry;
  return use.type === "play" ? glide(bearer, use.hold(signal, bearer.motion.beat), dt) : carry;
}

function settling(seconds: number): number {
  const beat = seconds / CATCH.seconds;
  return Math.max(0, beat - CATCH.give * Math.sin(Math.min(1, beat * 1.6) * Math.PI) * (1 - beat));
}

const pull = new THREE.Vector2();
const spot = new THREE.Vector3();

function swingBehind({ from, at, speed }: Swing, { body: { gait: { root: { position } } }, yaw, dt }: BearerStep): readonly [number, number] {
  const step = Math.min(dt, SWING.longestStep);
  pull.set(position.x, position.z).sub(from).divideScalar(Math.max(dt, 1e-3)).clampLength(0, SWING.fastest).multiplyScalar(-SWING.perMetrePerSecond);
  from.set(position.x, position.z);
  speed.addScaledVector(pull.sub(at), SWING.stiffness * step).multiplyScalar(Math.exp(-SWING.damping * step));
  at.addScaledVector(speed, step).clampLength(0, SWING.furthest);
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  return [at.x * cos - at.y * sin, at.x * sin + at.y * cos];
}

export class ThingBearers {
  readonly #store: ThingStore;
  readonly #sky: Sky;
  readonly #reaching = new Reaching();
  readonly #bearers = new Map<string, Bearer>();
  readonly #hats = new Map<string, Hat>();
  readonly #people = new Map<string, BearerBody>();
  readonly #strides = new Map<string, Stride>();
  readonly #handovers = new Map<string, Handover>();
  readonly #kicks = new Map<string, LegSwing>();
  readonly #onTap: (id: string, at: THREE.Vector3) => void;
  #eyesOf: string | null = null;

  constructor(store: ThingStore, sky: Sky, onTap: (id: string, at: THREE.Vector3) => void) {
    this.#store = store;
    this.#sky = sky;
    this.#onTap = onTap;
  }

  isRiding(avatarId: string): boolean {
    const held = this.#store.heldBy(avatarId);
    return Boolean(held?.isUsed) && specOf(held!.id)?.use.type === "ride";
  }

  isOccupied(avatarId: string): boolean {
    const held = this.#store.heldBy(avatarId);
    const spec = held?.isUsed ? specOf(held.id) : null;
    return this.#reaching.isReaching(avatarId) || (spec !== null && !LEAVES_TIME_TO_TALK.has(spec.use.type));
  }

  isPushing(avatarId: string): boolean {
    return (this.#strides.get(avatarId)?.pushing ?? 0) > 0;
  }

  *runners(): Iterable<Runner> {
    for (const [id, { yaw, speed }] of this.#strides) {
      const { x, z } = this.#people.get(id)!.gait.root.position;
      if (!this.isRiding(id)) yield { x, z, yaw, speed };
    }
  }

  keepAhead(avatarId: string, spot: THREE.Vector3): void {
    if (this.#isOnChair(avatarId)) keepAhead(spot, this.runners());
  }

  wearsHat(avatarId: string): boolean {
    const worn = this.#store.wornBy(avatarId);
    const use = worn === null ? null : specOf(worn)!.use;
    return use?.type === "wear" && use.coversHair;
  }

  hasHandsOut(avatarId: string): boolean {
    return this.#bearers.has(avatarId) || this.isPushing(avatarId) || this.#reaching.isReaching(avatarId);
  }

  isHandFree(avatarId: string, side: -1 | 1): boolean {
    const bearer = this.#bearers.get(avatarId);
    if (bearer) return bearer.isFree[side < 0 ? 0 : 1];
    return !this.isPushing(avatarId) && (side > 0 || !this.#reaching.isReaching(avatarId));
  }

  isSeenFromWithin(avatarId: string): boolean {
    return this.#eyesOf === avatarId;
  }

  poseForPhoto(lens: THREE.Vector3): void {
    for (const [avatarId, body] of this.#people) {
      const isShown = !isInsideHead(body, lens);
      showHead(body, isShown);
      const hat = this.#hats.get(avatarId);
      if (hat) hat.isSeen = isShown;
    }
  }

  *company(): Iterable<readonly [id: string, at: THREE.Vector3]> {
    for (const [id, { gait: { root } }] of this.#people) yield [id, root.position];
  }

  *whereabouts(): Iterable<THREE.Vector3> {
    for (const [, at] of this.company()) yield at;
  }

  kickFrom([x, y, z]: Vec, strength: number): void {
    const away = ({ position }: THREE.Object3D) => (y - position.y > KNEE ? Infinity : Math.hypot(position.x - x, position.z - z));
    let [kicker, least] = [null as string | null, LEG_REACH];
    for (const [avatarId, { gait: { root } }] of this.#people) if (away(root) < least && !this.isRiding(avatarId)) [kicker, least] = [avatarId, away(root)];
    if (kicker) this.#kicks.set(kicker, new LegSwing(strength));
  }

  pose(avatarId: string, step: BearerStep): void {
    this.#people.set(avatarId, step.body);
    if (step.view) this.#eyesOf = avatarId;
    else if (this.#eyesOf === avatarId) this.#eyesOf = null;
    this.#brace(avatarId, step);
    this.#poseHeld(avatarId, step);
    this.#push(avatarId, step);
    const kick = this.#kicks.get(avatarId);
    if (kick?.step(step.dt)) kick.pose(step.body);
    else this.#kicks.delete(avatarId);
    const handover = this.#handovers.get(avatarId);
    if (handover && (handover.body !== step.body || !handover.step(step.dt))) this.#handovers.delete(avatarId);
    this.#dance(avatarId, step);
    this.#poseHat(avatarId, step);
  }

  #brace(avatarId: string, { body: { gait: { bodyPivot } }, yaw }: BearerStep): void {
    const pull = this.#sky.pullOn(avatarId);
    if (!pull || pull.strain === 0) return;
    const turn = Math.atan2(Math.sin(pull.toward - yaw), Math.cos(pull.toward - yaw));
    bodyPivot.rotation.set(-LEANS.back * pull.strain - LEANS.heaving * pull.heave * pull.strain, yaw + turn * pull.strain, 0);
  }

  #isOnChair(avatarId: string): boolean {
    const held = this.#store.heldBy(avatarId);
    const use = held?.isUsed ? specOf(held.id)?.use : null;
    return use?.type === "ride" && use.on.type === "chair";
  }

  #push(avatarId: string, { body, distance, yaw, dt }: BearerStep): void {
    const stride = this.#strides.get(avatarId) ?? { speed: 0, yaw, pushing: 0 };
    this.#strides.set(avatarId, stride);
    stride.speed += (distance / dt - stride.speed) * (1 - Math.exp(-dt * STRIDE_SETTLES));
    stride.yaw = yaw;
    const chair = this.#store.heldBy(avatarId) ? null : this.#chairAhead({ ...stride, x: body.gait.root.position.x, z: body.gait.root.position.z });
    stride.pushing = chair ? Math.min(1, stride.pushing + dt * PUSH_EASES) : 0;
    if (chair) graspBackRest(body, chair.matrix, stride.pushing);
  }

  #chairAhead(runner: Runner): Bearer | null {
    for (const [id, bearer] of this.#bearers) if (this.#isOnChair(id) && isBehind(runner, bearer.body.gait.root.position, this.#strides.get(id)!.yaw)) return bearer;
    return null;
  }

  #dance(avatarId: string, { body, distance, yaw, dt, isGesturing }: BearerStep): void {
    const beat = distance < STROLLS * dt && !isGesturing ? this.#sky.beatAt(body.gait.root.position) : null;
    const held = this.#store.heldBy(avatarId);
    if (beat && (!held || specOf(held.id)?.use.type === "tune")) dance(body, yaw, beat, held === null);
  }

  #poseHeld(avatarId: string, step: BearerStep): void {
    const held = this.#store.heldBy(avatarId);
    const spec = held && specOf(held.id);
    const isRiding = this.isRiding(avatarId);
    let bearer = this.#bearers.get(avatarId);
    if (bearer && (!spec || bearer.id !== held.id || (bearer.rider !== null) !== isRiding || bearer.body !== step.body)) {
      if (bearer.rider) {
        bearer.rider.pose();
        this.#handovers.set(avatarId, new Handover(bearer.body, step.yaw, false, bearer.hasSaddle));
        standUp(bearer.body, step.yaw);
      }
      showHead(bearer.body, true);
      this.#bearers.delete(avatarId);
      if (!spec && this.#store.isAirborne(bearer.id)) this.#reaching.followThrough(avatarId, step.body, step.yaw);
      bearer = undefined;
    }
    if (!spec) {
      this.#reaching.pose(avatarId, step.body, this.#sky.incomingTo(step.body.gait.root.position), step.dt);
      showHead(step.body, step.view === null);
      return;
    }
    if (!bearer) {
      const { body } = step;
      const hasSaddle = spec.use.type === "ride" && spec.use.on.type === "bicycle";
      const rider = spec.use.type === "ride" && isRiding ? riderFor(spec.use.on, body, step.yaw) : null;
      const swing = { from: new THREE.Vector2(body.gait.root.position.x, body.gait.root.position.z), at: new THREE.Vector2(), speed: new THREE.Vector2() };
      if (rider) this.#handovers.set(avatarId, new Handover(body, step.yaw, true, hasSaddle));
      bearer = { id: held.id, body, rider, hasSaddle, matrix: new THREE.Matrix4(), swing, sharing: spec.isShelter ? new Sharing() : null, tilt: spec.isShelter ? new ShelterTilt() : null, besideWalls: new BesideWalls(), dribbling: spec.dribble ? new Dribbling(spec.dribble) : null, motion: AT_REST, grasp: 0, used: 0, isFree: [false, false], fretting: null, caughtAt: this.#sky.caughtAt(held.id), heldFor: 0 };
      if (bearer.caughtAt) bearer.grasp = 1;
      this.#reaching.forget(avatarId);
      this.#bearers.set(avatarId, bearer);
    }
    showHead(bearer.body, step.view === null);
    bearer.heldFor += step.dt;
    bearer.grasp = Math.min(1, bearer.grasp + step.dt / GRASP_SECONDS);
    if (bearer.rider) {
      bearer.rider.step({ ...step, signal: this.#store.lastSignal(held.id) });
      bearer.rider.pose();
      bearer.matrix.copy(bearer.rider.matrix);
      bearer.motion = bearer.rider.motion;
      if (bearer.rider.hasLanded) this.#onTap(held.id, spot.setFromMatrixPosition(bearer.matrix));
    } else if (spec.carry.type === "beside") this.#walkBeside(bearer, spec.carry, step);
    else this.#hold(bearer, held, spec, spec.carry, step);
  }

  carriageOf(avatarId: string, id: string): Carriage | null {
    const bearer = this.#bearers.get(avatarId);
    if (bearer?.id === id) return bearer;
    const hat = this.#hats.get(avatarId);
    return hat?.id === id && hat.isSeen ? { matrix: hat.matrix, motion: WORN } : null;
  }

  forget(isPresent: (avatarId: string) => boolean): void {
    for (const avatarId of this.#people.keys()) if (!isPresent(avatarId)) this.#reaching.forget(avatarId);
    for (const known of [this.#bearers, this.#hats, this.#people, this.#strides, this.#handovers, this.#kicks]) for (const avatarId of known.keys()) if (!isPresent(avatarId)) known.delete(avatarId);
  }

  #poseHat(avatarId: string, { body, view }: BearerStep): void {
    const id = this.#store.wornBy(avatarId);
    const spec = id && specOf(id);
    let hat = this.#hats.get(avatarId);
    if (hat && (hat.id !== id || hat.body !== body)) {
      this.#hats.delete(avatarId);
      hat = undefined;
    }
    if (!spec || spec.use.type !== "wear") return;
    if (!hat) {
      hat = { id, body, matrix: new THREE.Matrix4(), isSeen: true };
      this.#hats.set(avatarId, hat);
    }
    hat.isSeen = view === null;
    wearThing(hat.body, spec.use.on, hat.matrix);
  }

  #hold(bearer: Bearer, { id, step, isUsed }: HeldThing, spec: ThingSpec, carry: Hold, bearerStep: BearerStep): void {
    const { dt, view, yaw, distance, body } = bearerStep;
    const around = bearerStep.around();
    const { use } = spec;
    const { dribbling, sharing, tilt, besideWalls } = bearer;
    const hasBounced = dribbling?.step(distance, dt, !isUsed);
    const signal = this.#store.lastSignal(id);
    const seconds = use.type === "play" ? (signal?.seconds ?? Infinity) : this.#store.secondsSinceStep(id);
    const beat = use.type === "pour" ? (performance.now() / 1000 / use.seconds) % 1 : Math.min(1, seconds / ("seconds" in use ? use.seconds : BEAT_SECONDS[use.type]));
    const drawn = isUsed && signal ? drawnBy(use, signal) : null;
    const isUp = use.type === "consume" ? beat < AT_THE_MOUTH : use.type === "tune" ? step > 0 : isUsed;
    bearer.used += (Number(isUp || sharing?.isInOtherHand === true) - bearer.used) * (1 - Math.exp(-dt * RAISE_SPEED));
    bearer.motion = { ...AT_REST, step, beat, used: bearer.used, isDrawing: drawn?.isDown ?? false, swing: swingBehind(bearer.swing, bearerStep) };
    const own = { from: carry, to: drawn?.hold ?? usedHold(use, carry, signal?.signal ?? 0, bearer, dt), share: bearer.used };
    const { from, to, share } = sharing ? sharing.step(own, isUsed, body.gait.root.position, yaw, this.#unsheltered(body), dt) : own;
    bearer.isFree = [!from.hands[0] && !to.hands[0], !from.hands[1] && !to.hands[1]];
    const keepOut = (held: THREE.Matrix4, hold: Hold) => {
      besideWalls.keepOut(around, spec, held, hold, body, yaw, dt);
      tilt?.keepOut(around, isUsed, held, hold, body, yaw, dt);
    };
    holdThing(body, from, to, share, bearer.grasp * (1 - (dribbling?.share ?? 0)), view, bearer.caughtAt && bearer.heldFor < CATCH.seconds ? { from: bearer.caughtAt, share: settling(bearer.heldFor) } : null, keepOut, bearer.matrix);
    if (tilt) bearer.motion = { ...bearer.motion, used: bearer.used * tilt.open };
    dribbling?.pose(bearer.body, yaw, view !== null, bearer.matrix);
    if (hasBounced) this.#onTap(id, spot.setFromMatrixPosition(bearer.matrix));
    if (use.type !== "release") return;
    spot.setFromMatrixPosition(bearer.matrix);
    bearer.matrix.makeRotationY(yaw).setPosition(spot);
  }

  *#unsheltered(holder: BearerBody): Iterable<THREE.Vector3> {
    for (const [id, body] of this.#people) {
      const held = this.#store.heldBy(id);
      const hasOwn = Boolean(held?.isUsed) && specOf(held!.id)?.isShelter;
      if (body !== holder && !hasOwn && !this.isRiding(id)) yield body.gait.root.position;
    }
  }

  #walkBeside(bearer: Bearer, { offset: [side, ahead], grip }: Extract<ThingCarry, { type: "beside" }>, { yaw, distance }: BearerStep): void {
    const { matrix, body } = bearer;
    const { root } = body.gait;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    bearer.motion = { ...AT_REST, travel: bearer.motion.travel + distance };
    bearer.isFree = [true, false];
    matrix.makeRotationY(yaw).setPosition(root.position.x + side * cos + ahead * sin, root.position.y, root.position.z - side * sin + ahead * cos);
    grasp(body, 1, matrix, grip, 1);
  }
}
