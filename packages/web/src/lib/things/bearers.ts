import * as THREE from "three";
import { type BearerBody, reachWithArm, showHead } from "./bearerBody.ts";
import { Cyclist } from "./cyclist3d.ts";
import { specOf } from "./catalog.ts";
import { holdThing, wearThing } from "./holding.ts";
import { AT_REST, type Hold, type ThingCarry, type ThingMotion, type ThingSpec, type ThingUse } from "./thing.ts";
import type { Carriage } from "./thingStage.ts";
import type { HeldThing, ThingStore } from "./thingStore.ts";

const HAND_OUT = 0.25;
const GRASP_SECONDS = 0.18;
const RAISE_SPEED = 9;
const GLIDE_SPEED = 22;
const WORN: ThingMotion = { ...AT_REST, used: 1 };
const BEAT_SECONDS: Readonly<Record<Exclude<ThingUse["type"], "ride" | "play">, number>> = { throw: 0.3, eat: 0.75, feed: 0.6, pour: 0.4, read: 0.65, wear: 0.3 };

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
  motion: ThingMotion;
  grasp: number;
  used: number;
  fretting: THREE.Vector3 | null;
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
  return use.type === "play" ? glide(bearer, use.hold(signal, bearer.motion.beat), dt) : carry;
}

export class ThingBearers {
  readonly #store: ThingStore;
  readonly #bearers = new Map<string, Bearer>();
  readonly #hats = new Map<string, Hat>();

  constructor(store: ThingStore) {
    this.#store = store;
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

  pose(avatarId: string, step: BearerStep): void {
    this.#poseHat(avatarId, step);
    const held = this.#store.heldBy(avatarId);
    const spec = held && specOf(held.id);
    const isRiding = this.isRiding(avatarId);
    let bearer = this.#bearers.get(avatarId);
    if (bearer && (!spec || bearer.id !== held.id || (bearer.cyclist !== null) !== isRiding || bearer.body !== step.body)) {
      bearer.cyclist?.getOff();
      showHead(bearer.body, true);
      this.#bearers.delete(avatarId);
      bearer = undefined;
    }
    if (!spec) return;
    if (!bearer) {
      const { body } = step;
      const cyclist = isRiding && spec.use.type === "ride" ? new Cyclist(body, spec.use.seat, step.yaw) : null;
      bearer = { id: held.id, body, cyclist, matrix: new THREE.Matrix4(), motion: AT_REST, grasp: 0, used: 0, fretting: null };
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
    for (const known of [this.#bearers, this.#hats]) for (const avatarId of known.keys()) if (!isPresent(avatarId)) known.delete(avatarId);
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

  #hold(bearer: Bearer, { id, step, isUsed }: HeldThing, { use }: ThingSpec, carry: Hold, { dt, view }: BearerStep): void {
    if (use.type === "ride") return;
    const signal = this.#store.lastSignal(id);
    const seconds = use.type === "play" ? (signal?.seconds ?? Infinity) : this.#store.secondsSinceStep(id);
    const beat = use.type === "pour" ? (performance.now() / 1000 / BEAT_SECONDS.pour) % 1 : Math.min(1, seconds / (use.type === "play" ? use.seconds : BEAT_SECONDS[use.type]));
    const isStroke = use.type === "eat" || use.type === "feed";
    const wish = isStroke ? Math.sin(Math.PI * beat) : isUsed ? 1 : 0;
    bearer.used = isStroke ? wish : bearer.used + (wish - bearer.used) * (1 - Math.exp(-dt * RAISE_SPEED));
    bearer.motion = { ...AT_REST, step, beat, used: bearer.used };
    holdThing(bearer.body, carry, usedHold(use, carry, signal?.signal ?? 0, bearer, dt), bearer.used, bearer.grasp, view, bearer.matrix);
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
