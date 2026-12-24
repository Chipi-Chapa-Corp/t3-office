import * as THREE from "three";
import { findGaitBody } from "../gait3d.ts";
import { type CyclistBody, Cyclist, findCyclistBody, reachWithArm } from "./cyclist3d.ts";
import { specOf } from "./catalog.ts";
import { AT_REST, type ThingSpec } from "./thing.ts";
import type { Carriage } from "./thingStage.ts";
import type { ThingStore } from "./thingStore.ts";

const HAND_OUT = 0.25;

export interface BearerStep {
  readonly root: THREE.Object3D;
  readonly distance: number;
  readonly yaw: number;
  readonly slope: number;
  readonly dt: number;
}

interface Bearer {
  readonly id: string;
  readonly isUsed: boolean;
  readonly body: CyclistBody;
  readonly cyclist: Cyclist | null;
  readonly matrix: THREE.Matrix4;
  travel: number;
}

const grip = new THREE.Vector3();

export class ThingBearers {
  readonly #store: ThingStore;
  readonly #bearers = new Map<string, Bearer>();

  constructor(store: ThingStore) {
    this.#store = store;
  }

  isRiding(avatarId: string): boolean {
    return this.#store.heldBy(avatarId)?.isUsed ?? false;
  }

  pose(avatarId: string, { root, distance, yaw, slope, dt }: BearerStep): void {
    const held = this.#store.heldBy(avatarId);
    const spec = held && specOf(held.id);
    let bearer = this.#bearers.get(avatarId);
    if (bearer && (!spec || bearer.id !== held.id || bearer.isUsed !== held.isUsed || bearer.body.gait.root !== root)) {
      bearer.cyclist?.getOff();
      this.#bearers.delete(avatarId);
      bearer = undefined;
    }
    if (!spec) return;
    if (!bearer) {
      const gait = findGaitBody(root);
      if (!gait) return;
      const body = findCyclistBody(gait);
      bearer = { id: held.id, isUsed: held.isUsed, body, cyclist: held.isUsed ? new Cyclist(body, spec.use.seat, yaw) : null, matrix: new THREE.Matrix4(), travel: 0 };
      this.#bearers.set(avatarId, bearer);
    }
    bearer.travel += distance;
    if (bearer.cyclist) {
      bearer.cyclist.step(distance, yaw, dt);
      bearer.cyclist.sit(slope);
      bearer.matrix.copy(bearer.cyclist.matrix);
    } else this.#walkBeside(bearer, spec, root, yaw);
  }

  carriageOf(avatarId: string): Carriage | null {
    const bearer = this.#bearers.get(avatarId);
    if (!bearer) return null;
    return { matrix: bearer.matrix, motion: bearer.cyclist?.motion ?? { ...AT_REST, travel: bearer.travel } };
  }

  forget(isPresent: (avatarId: string) => boolean): void {
    for (const avatarId of this.#bearers.keys()) if (!isPresent(avatarId)) this.#bearers.delete(avatarId);
  }

  #walkBeside({ matrix, body }: Bearer, { beside: [side, ahead], use }: ThingSpec, root: THREE.Object3D, yaw: number): void {
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    matrix.makeRotationY(yaw).setPosition(root.position.x + side * cos + ahead * sin, root.position.y, root.position.z - side * sin + ahead * cos);
    const [forward, height, spread] = use.seat.grips;
    const arm = body.arms[1];
    arm.shoulder.parent!.updateWorldMatrix(true, false);
    arm.shoulder.parent!.worldToLocal(grip.set(-spread, height, forward).applyMatrix4(matrix)).sub(arm.shoulder.position);
    reachWithArm(arm, grip, HAND_OUT);
  }
}
