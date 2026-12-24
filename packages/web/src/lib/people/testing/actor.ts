import { type Collider, type Look, type Stance, encodeLook } from "@t3-office/protocol";
import * as THREE from "three";
import { vi } from "vitest";
import type { Gestured } from "../../avatarStore.ts";
import { createGait, hangArms, planArmSwing } from "../../gait3d.ts";
import { bendLegs, lowerOnto } from "../../sitting3d.ts";
import { ThingBearers } from "../../things/bearers.ts";
import type { BearerBody } from "../../things/bearerBody.ts";
import { ThingStore } from "../../things/thingStore.ts";
import type { Seated } from "../../world/seats.ts";
import { STILL } from "../../world/sways.ts";
import { SIDES } from "../anatomy.ts";
import { ownBeat } from "../dancing.ts";
import { Gesturing } from "../gesturing.ts";
import { Idle } from "../idle.ts";
import { type Skeleton, bearerBodyOf, createSkeleton, gaitBodyOf } from "../skeleton.ts";
import { Standing } from "../stance.ts";

const DT = 1 / 30;
const JOINTS_FOLLOW = 14;

export interface Act {
  readonly pace: number;
  readonly turning?: number;
  readonly seat?: Seated;
  readonly stance?: Stance;
  readonly gesture?: Gestured["gesture"];
}

export class Actor {
  readonly skeleton: Skeleton;
  readonly body: BearerBody;
  readonly root = new THREE.Group();
  readonly store = new ThingStore();
  walls: readonly Collider[] = [];
  readonly bearers = new ThingBearers(this.store, { caughtAt: () => null, incomingTo: () => null, beatAt: () => null, pullOn: () => null }, () => undefined);
  readonly #gait;
  readonly #idle: Idle;
  readonly #standing = new Standing();
  readonly #gesturing = new Gesturing();
  readonly #lookCode: string;
  #seconds = 0;
  #yaw = 0;
  #gestured: Gestured | null = null;

  constructor(look: Look) {
    this.#lookCode = encodeLook(look);
    this.skeleton = createSkeleton(this.#lookCode);
    this.root.add(this.skeleton.root);
    this.root.updateMatrixWorld(true);
    const gaitBody = gaitBodyOf(this.root, this.skeleton);
    this.body = bearerBodyOf(gaitBody, this.skeleton);
    this.#gait = createGait(gaitBody);
    this.#idle = new Idle("actor", this.#lookCode);
  }

  hold(kind: string, isUsed: boolean, step = 0): string {
    const id = `${kind}:one`;
    this.store.update({ id, step, place: { type: "held", by: "me", isUsed } });
    return id;
  }

  *play({ pace, turning = 0, seat, stance, gesture }: Act, seconds: number): Generator<number> {
    this.#gestured = gesture ? { gesture, partnerId: null, at: this.#seconds * 1000 } as Gestured : null;
    for (let time = 0; time < seconds; time += DT) {
      vi.advanceTimersByTime(DT * 1000);
      this.#seconds += DT;
      this.#step(pace, turning, seat ?? null, stance ?? null);
      yield time;
    }
  }

  #step(pace: number, turning: number, seat: Seated | null, stance: Stance | null): void {
    const { root, skeleton, body, bearers } = this;
    const pivot = skeleton.body;
    this.#gesturing.step(this.#gestured, this.#seconds * 1000);
    this.#yaw += turning * DT;
    root.position.x += Math.sin(this.#yaw) * pace * DT;
    root.position.z += Math.cos(this.#yaw) * pace * DT;
    [pivot.rotation.y, pivot.rotation.z] = [this.#yaw, 0];
    const isRiding = bearers.isRiding("me");
    const usesLegs = !seat && !isRiding;
    if (!usesLegs) this.#gait.release();
    const follow = Math.min(1, DT * JOINTS_FOLLOW);
    const turnTo = ({ rotation }: THREE.Object3D, x: number, z = 0) => rotation.set(rotation.x + (x - rotation.x) * follow, rotation.y * (1 - follow), rotation.z + (z - rotation.z) * follow);
    pivot.position.y = seat || pace > 0 ? 0 : Math.sin(this.#seconds * 2.2) * 0.016;
    const arms = (() => {
      if (seat) return SIDES.map(() => ({ arm: seat.posture.arm, elbow: seat.posture.elbow, spread: 0 }));
      if (pace === 0) return hangArms(this.#seconds);
      return SIDES.map((side) => ({ ...planArmSwing(-side * this.#frame.leftLead, this.#frame.running), spread: 0 }));
    })();
    pivot.rotation.x = 0;
    if (seat) lowerOnto(seat, skeleton, this.#yaw, STILL);
    else [pivot.position.x, pivot.position.z] = [0, 0];
    body.arms.forEach(({ shoulder, elbow }, i) => {
      turnTo(shoulder, arms[i]!.arm, arms[i]!.spread);
      turnTo(elbow, arms[i]!.elbow);
    });
    this.#idle.step(this.#lookCode, this.#seconds, false, DT);
    if (usesLegs) {
      this.#frame = this.#gait.step(DT, true, this.#standing.isActive ? this.#standing.posture : this.#idle.idling);
      this.#standing.step(stance, pace > 0, ownBeat(this.#seconds), DT);
    } else {
      this.#standing.getUp();
      const { leg, knee } = seat ? bendLegs(seat, STILL) : { leg: 0, knee: 0 };
      for (const { hip, knee: joint } of body.legs) {
        turnTo(hip, leg);
        turnTo(joint, knee);
      }
    }
    this.#idle.reach(body);
    const freeSides = SIDES.filter((side) => bearers.isHandFree("me", side));
    this.#standing.pose(body, freeSides, null);
    this.#gesturing.reach(body, freeSides, null, null);
    bearers.pose("me", { body, distance: pace * DT, yaw: this.#yaw, slope: 0, isAloft: false, dt: DT, view: null, isGesturing: this.#gesturing.isActive || this.#standing.isActive, around: { walls: this.walls, rise: 0 } });
    root.updateMatrixWorld(true);
  }

  #frame = { leftLead: 0, running: 0 };
}
