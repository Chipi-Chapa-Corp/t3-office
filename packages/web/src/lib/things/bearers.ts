import * as THREE from "three";
import type { Vec } from "../world/sculptor.ts";
import { type BearerBody, reachWithArm, showHead } from "./bearerBody.ts";
import { Cyclist } from "./cyclist3d.ts";
import { specOf } from "./catalog.ts";
import { Dribbling } from "./dribbling.ts";
import { Handover } from "./handover.ts";
import { holdThing, wearThing } from "./holding.ts";
import { LegSwing } from "./legSwing.ts";
import { AT_REST, type Hold, type ThingCarry, type ThingMotion, type ThingSpec, type ThingUse } from "./thing.ts";
import type { Carriage } from "./thingStage.ts";
import type { HeldThing, ThingStore } from "./thingStore.ts";

const HAND_OUT = 0.25;
const GRASP_SECONDS = 0.18;
const RAISE_SPEED = 9;
const GLIDE_SPEED = 22;
const WORN: ThingMotion = { ...AT_REST, used: 1 };
const BEAT_SECONDS: Readonly<Record<Exclude<ThingUse["type"], "ride" | "play" | "raise" | "eat" | "feed" | "pour">, number>> = { throw: 0.3, release: 0.3, read: 0.65, wear: 0.3 };
const AT_THE_MOUTH = 0.6;
const LEG_REACH = 1.8;
const KNEE = 0.6;
const SWING = { perMetrePerSecond: 0.13, furthest: 0.8, stiffness: 42, damping: 4.6, longestStep: 1 / 30, fastest: 8 } as const;

export interface BearerStep {
  readonly body: BearerBody;
  readonly distance: number;
  readonly yaw: number;
  readonly slope: number;
  readonly dt: number;
  readonly view: THREE.Matrix4 | null;
}

interface Bearer {
  readonly id: string;
  readonly body: BearerBody;
  readonly cyclist: Cyclist | null;
  readonly matrix: THREE.Matrix4;
  readonly swing: Swing;
  readonly dribbling: Dribbling | null;
  motion: ThingMotion;
  grasp: number;
  used: number;
  fretting: THREE.Vector3 | null;
}

interface Swing {
  readonly from: THREE.Vector2;
  readonly at: THREE.Vector2;
  readonly speed: THREE.Vector2;
}

interface Hat {
  readonly id: string;
  readonly body: BearerBody;
  readonly matrix: THREE.Matrix4;
  isSeen: boolean;
}

const grip = new THREE.Vector3();

function glide(bearer: Bearer, hold: Hold, dt: number): Hold {
  const [right, left] = hold.hands;
  if (!left) return hold;
  bearer.fretting = (bearer.fretting ?? new THREE.Vector3(...left)).lerp(grip.set(...left), 1 - Math.exp(-dt * GLIDE_SPEED));
  return { ...hold, hands: [right, bearer.fretting.toArray()] };
}

function usedHold(use: ThingUse, carry: Hold, signal: number, bearer: Bearer, dt: number): Hold {
  if (use.type === "eat" || use.type === "read" || use.type === "feed" || use.type === "pour") return use.hold;
  if (use.type === "raise") return use.hold(bearer.motion.beat);
  if (use.type === "throw") return use.windUp ?? carry;
  return use.type === "play" ? glide(bearer, use.hold(signal, bearer.motion.beat), dt) : carry;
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
  readonly #bearers = new Map<string, Bearer>();
  readonly #hats = new Map<string, Hat>();
  readonly #people = new Map<string, THREE.Object3D>();
  readonly #handovers = new Map<string, Handover>();
  readonly #kicks = new Map<string, LegSwing>();
  readonly #onDribble: (id: string, at: THREE.Vector3) => void;

  constructor(store: ThingStore, onDribble: (id: string, at: THREE.Vector3) => void) {
    this.#store = store;
    this.#onDribble = onDribble;
  }

  isRiding(avatarId: string): boolean {
    const held = this.#store.heldBy(avatarId);
    return Boolean(held?.isUsed) && specOf(held!.id)?.use.type === "ride";
  }

  wearsHat(avatarId: string): boolean {
    const worn = this.#store.wornBy(avatarId);
    const use = worn === null ? null : specOf(worn)!.use;
    return use?.type === "wear" && use.coversHair;
  }

  isHolding(avatarId: string): boolean {
    return this.#bearers.has(avatarId);
  }

  *whereabouts(): Iterable<THREE.Vector3> {
    for (const { position } of this.#people.values()) yield position;
  }

  kickFrom([x, y, z]: Vec, strength: number): void {
    const away = ({ position }: THREE.Object3D) => (y - position.y > KNEE ? Infinity : Math.hypot(position.x - x, position.z - z));
    let [kicker, least] = [null as string | null, LEG_REACH];
    for (const [avatarId, root] of this.#people) if (away(root) < least && !this.isRiding(avatarId)) [kicker, least] = [avatarId, away(root)];
    if (kicker) this.#kicks.set(kicker, new LegSwing(strength));
  }

  pose(avatarId: string, step: BearerStep): void {
    this.#people.set(avatarId, step.body.gait.root);
    this.#poseHeld(avatarId, step);
    const kick = this.#kicks.get(avatarId);
    if (kick?.step(step.dt)) kick.pose(step.body);
    else this.#kicks.delete(avatarId);
    const handover = this.#handovers.get(avatarId);
    if (handover && (handover.body !== step.body || !handover.step(step.dt))) this.#handovers.delete(avatarId);
    this.#poseHat(avatarId, step);
  }

  #poseHeld(avatarId: string, step: BearerStep): void {
    const held = this.#store.heldBy(avatarId);
    const spec = held && specOf(held.id);
    const isRiding = this.isRiding(avatarId);
    let bearer = this.#bearers.get(avatarId);
    if (bearer && (!spec || bearer.id !== held.id || (bearer.cyclist !== null) !== isRiding || bearer.body !== step.body)) {
      if (bearer.cyclist) {
        bearer.cyclist.sit(step.slope);
        this.#handovers.set(avatarId, new Handover(bearer.body, step.yaw, false));
        bearer.cyclist.getOff();
      }
      showHead(bearer.body, true);
      this.#bearers.delete(avatarId);
      bearer = undefined;
    }
    if (!spec) return;
    if (!bearer) {
      const { body } = step;
      const cyclist = isRiding && spec.use.type === "ride" ? new Cyclist(body, spec.use.seat, step.yaw) : null;
      const swing = { from: new THREE.Vector2(body.gait.root.position.x, body.gait.root.position.z), at: new THREE.Vector2(), speed: new THREE.Vector2() };
      if (cyclist) this.#handovers.set(avatarId, new Handover(body, step.yaw, true));
      const dribbling = spec.dribble ? new Dribbling(spec.dribble) : null;
      bearer = { id: held.id, body, cyclist, matrix: new THREE.Matrix4(), swing, dribbling, motion: AT_REST, grasp: 0, used: 0, fretting: null };
      this.#bearers.set(avatarId, bearer);
    }
    showHead(bearer.body, step.view === null);
    bearer.grasp = Math.min(1, bearer.grasp + step.dt / GRASP_SECONDS);
    if (bearer.cyclist) {
      bearer.cyclist.step(step.distance, step.yaw, step.dt);
      bearer.cyclist.sit(step.slope);
      bearer.matrix.copy(bearer.cyclist.matrix);
      bearer.motion = bearer.cyclist.motion;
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
    for (const known of [this.#bearers, this.#hats, this.#people, this.#handovers, this.#kicks]) for (const avatarId of known.keys()) if (!isPresent(avatarId)) known.delete(avatarId);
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

  #hold(bearer: Bearer, { id, step, isUsed }: HeldThing, { use }: ThingSpec, carry: Hold, bearerStep: BearerStep): void {
    if (use.type === "ride") return;
    const { dt, view, yaw, distance } = bearerStep;
    const { dribbling } = bearer;
    const hasBounced = dribbling?.step(distance, dt, !isUsed);
    const signal = this.#store.lastSignal(id);
    const seconds = use.type === "play" ? (signal?.seconds ?? Infinity) : this.#store.secondsSinceStep(id);
    const beat = use.type === "pour" ? (performance.now() / 1000 / use.seconds) % 1 : Math.min(1, seconds / ("seconds" in use ? use.seconds : BEAT_SECONDS[use.type]));
    const isUp = use.type === "eat" || use.type === "feed" ? beat < AT_THE_MOUTH : isUsed;
    bearer.used += (Number(isUp) - bearer.used) * (1 - Math.exp(-dt * RAISE_SPEED));
    bearer.motion = { ...AT_REST, step, beat, used: bearer.used, swing: swingBehind(bearer.swing, bearerStep) };
    holdThing(bearer.body, carry, usedHold(use, carry, signal?.signal ?? 0, bearer, dt), bearer.used, bearer.grasp * (1 - (dribbling?.share ?? 0)), view, bearer.matrix);
    dribbling?.pose(bearer.body, yaw, view !== null, bearer.matrix);
    if (hasBounced) this.#onDribble(id, spot.setFromMatrixPosition(bearer.matrix));
    if (use.type !== "release") return;
    spot.setFromMatrixPosition(bearer.matrix);
    bearer.matrix.makeRotationY(yaw).setPosition(spot);
  }

  #walkBeside(bearer: Bearer, { offset: [side, ahead], grip: [spread, height, forward] }: Extract<ThingCarry, { type: "beside" }>, { yaw, distance }: BearerStep): void {
    const { matrix, body } = bearer;
    const { root } = body.gait;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    bearer.motion = { ...AT_REST, travel: bearer.motion.travel + distance };
    matrix.makeRotationY(yaw).setPosition(root.position.x + side * cos + ahead * sin, root.position.y, root.position.z - side * sin + ahead * cos);
    const arm = body.arms[1];
    arm.shoulder.parent!.updateWorldMatrix(true, false);
    arm.shoulder.parent!.worldToLocal(grip.set(spread, height, forward).applyMatrix4(matrix)).sub(arm.shoulder.position);
    reachWithArm(arm, grip, HAND_OUT);
  }
}
