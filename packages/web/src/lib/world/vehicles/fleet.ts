import * as THREE from "three";
import { createGlazingMaterial } from "../glazing.ts";
import type { Kit } from "../kit.ts";
import { KitBatch } from "../kitBatch.ts";
import type { Placement } from "../plan.ts";
import { FAR, GLAZING, GROUND } from "./catalog.ts";
import { type Motion, type Rig, rigOf } from "./rigs.ts";

const DETAIL_REACH = 34;
const DETAIL_SLACK = 4;
const GROUND_LIFT = 0.03;

export const LIGHTS = { on: 1, brake: 2, left: 4, right: 8 } as const;

export interface Ride extends Motion {
  readonly asset: string;
  readonly isAway: boolean;
  readonly isParked: boolean;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
  readonly lights: number;
}

export type MovingRide = { -readonly [Key in keyof Ride]: Ride[Key] };

const glazing = createGlazingMaterial();
const NOWHERE = { x: 0, y: 0, z: 0, rotY: 0, scale: 1, isShadowless: true } as const;
const place = (asset: string): Placement => ({ ...NOWHERE, asset });
const PANES = 2;

type Detail = "near" | "far" | "away";

interface Slot {
  readonly first: number;
  readonly rig: Rig;
  readonly asset: string;
  readonly hasGlass: boolean;
  detail: Detail;
  lights: number;
}

const ground = new THREE.Matrix4();
const body = new THREE.Matrix4();
const turn = new THREE.Euler(0, 0, 0, "YXZ");
const spin = new THREE.Quaternion();
const spot = new THREE.Vector3();
const whole = new THREE.Vector3(1, 1, 1);

export class Fleet {
  readonly root = new THREE.Group();
  readonly #solid: KitBatch;
  readonly #clear: KitBatch;
  readonly #slots: readonly Slot[];
  readonly #firstExtra: number;

  constructor(kit: Kit, rides: readonly Ride[], extras: readonly Placement[], spares: readonly string[]) {
    let first = 0;
    this.#slots = rides.map(({ asset, isParked }) => {
      const rig = rigOf(asset, isParked);
      const slot: Slot = { first, rig, asset, hasGlass: kit.has(asset + GLAZING), detail: "near", lights: -1 };
      first += 1 + rig.parts.length;
      return slot;
    });
    this.#firstExtra = first;
    this.#solid = new KitBatch(
      kit,
      [...this.#slots.flatMap(({ asset, rig }) => [place(asset), ...rig.parts.map((part) => place(part.asset))]), ...extras],
      "street",
      [...new Set(this.#slots.map(({ asset }) => asset + FAR)), ...spares],
    );
    this.#clear = new KitBatch(kit, this.#slots.flatMap(({ asset, hasGlass }) => [place(asset + (hasGlass ? GLAZING : GROUND)), place(asset + GROUND)]), glazing);
    this.#slots.forEach(({ hasGlass, rig, first: slot }, i) => {
      if (!hasGlass) this.#clear.setVisible(i * PANES, false);
      rig.parts.forEach(({ tint }, part) => this.#solid.signal(slot + 1 + part, tint ?? rides[i]!.tint, 0));
    });
    this.root.add(this.#solid.root, this.#clear.root);
  }

  moveExtra(index: number, placement: Placement): void {
    this.#solid.move(this.#firstExtra + index, placement);
  }

  showExtra(index: number, isShown: boolean): void {
    this.#solid.setVisible(this.#firstExtra + index, isShown);
  }

  reshapeExtra(index: number, asset: string): void {
    this.#solid.reshape(this.#firstExtra + index, asset);
  }

  draw(rides: readonly Ride[], eye: THREE.Vector3): void {
    this.#slots.forEach((slot, i) => {
      const ride = rides[i]!;
      const { x, y, z, yaw, pitch, roll } = ride;
      const reach = DETAIL_REACH + (slot.detail === "near" ? DETAIL_SLACK : 0);
      this.#setDetail(slot, i, ride.isAway ? "away" : Math.hypot(x - eye.x, y - eye.y, z - eye.z) < reach ? "near" : "far");
      if (ride.isAway) return;
      if (slot.lights !== ride.lights) {
        slot.lights = ride.lights;
        this.#solid.signal(slot.first, ride.tint, ride.lights);
        this.#clear.signal(i * PANES + 1, 0xffffff, ride.lights);
      }
      body.compose(spot.set(x, y, z), spin.setFromEuler(turn.set(pitch, yaw, roll)), whole);
      this.#solid.pose(slot.first, body);
      ground.compose(spot.set(x, y + GROUND_LIFT, z), spin.setFromEuler(turn.set(0, yaw, 0)), whole);
      this.#clear.pose(i * PANES + 1, ground);
      if (slot.detail === "far") return;
      if (slot.hasGlass) this.#clear.pose(i * PANES, body);
      ground.setPosition(x, y, z);
      slot.rig.pose(ground, body, ride, (part, matrix) => this.#solid.pose(slot.first + 1 + part, matrix));
    });
  }

  dispose(): void {
    this.#solid.dispose();
    this.#clear.dispose();
  }

  #setDetail(slot: Slot, i: number, detail: Detail): void {
    if (slot.detail === detail) return;
    slot.detail = detail;
    const isNear = detail === "near";
    this.#solid.setVisible(slot.first, detail !== "away");
    if (detail !== "away") this.#solid.reshape(slot.first, isNear ? slot.asset : slot.asset + FAR);
    slot.rig.parts.forEach((_, part) => this.#solid.setVisible(slot.first + 1 + part, isNear));
    this.#clear.setVisible(i * PANES + 1, detail !== "away");
    if (slot.hasGlass) this.#clear.setVisible(i * PANES, isNear);
  }
}
