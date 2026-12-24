import * as THREE from "three";
import { createGlazingMaterial } from "../glazing.ts";
import type { Kit } from "../kit.ts";
import { KitBatch } from "../kitBatch.ts";
import type { Placement } from "../plan.ts";
import { FAR, GLAZING, GROUND, type Undercarriage, WHEEL, WHEEL_RADIUS, WHEEL_WIDTH } from "./catalog.ts";

const DETAIL_REACH = 34;
const DETAIL_SLACK = 4;
const GROUND_LIFT = 0.03;

export const LIGHTS = { on: 1, brake: 2, left: 4, right: 8 } as const;

export interface Ride {
  readonly asset: string;
  readonly tint: number;
  readonly wheels: Undercarriage;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
  readonly steer: number;
  readonly travelled: number;
  readonly lights: number;
}

const glazing = createGlazingMaterial();
const NOWHERE = { x: 0, y: 0, z: 0, rotY: 0, scale: 1, isShadowless: true } as const;
const PARTS = 5;
const PANES = 2;

export class Fleet {
  readonly root = new THREE.Group();
  readonly #solid: KitBatch;
  readonly #clear: KitBatch;
  readonly #isClose: boolean[];
  readonly #shown: number[];
  readonly #count: number;

  constructor(kit: Kit, rides: readonly Ride[], extras: readonly Placement[]) {
    const place = (asset: string): Placement => ({ ...NOWHERE, asset });
    const bodies = rides.map(({ asset }) => asset);
    this.#count = rides.length;
    this.#solid = new KitBatch(
      kit,
      [...rides.flatMap(({ asset, wheels }) => [place(asset), ...Array.from({ length: PARTS - 1 }, () => place(WHEEL + wheels.style))]), ...extras],
      "street",
      [...new Set(bodies)].map((asset) => asset + FAR),
    );
    this.#clear = new KitBatch(kit, rides.flatMap(({ asset }) => [place(asset + GLAZING), place(asset + GROUND)]), glazing);
    this.#isClose = rides.map(() => true);
    this.#shown = rides.map(() => -1);
    this.root.add(this.#solid.root, this.#clear.root);
    this.root.traverse((part) => {
      part.frustumCulled = false;
    });
  }

  moveExtra(index: number, placement: Placement): void {
    this.#solid.move(this.#count * PARTS + index, placement);
  }

  draw(rides: readonly Ride[], eye: THREE.Vector3): void {
    rides.forEach((ride, i) => {
      const distance = Math.hypot(ride.x - eye.x, ride.y - eye.y, ride.z - eye.z);
      this.#setDetail(i, ride, distance < DETAIL_REACH + (this.#isClose[i] ? DETAIL_SLACK : 0));
      if (this.#shown[i] !== ride.lights) this.#light(i, ride);
      const body = { ...NOWHERE, asset: ride.asset, x: ride.x, y: ride.y, z: ride.z, rotY: ride.yaw, pitch: ride.pitch, roll: ride.roll };
      this.#solid.move(i * PARTS, body);
      this.#clear.move(i * PANES + 1, { ...body, y: ride.y + GROUND_LIFT, pitch: 0, roll: 0 });
      if (!this.#isClose[i]) return;
      this.#clear.move(i * PANES, body);
      this.#rollWheels(i, ride);
    });
  }

  dispose(): void {
    this.#solid.dispose();
    this.#clear.dispose();
  }

  #setDetail(i: number, ride: Ride, isClose: boolean): void {
    if (this.#isClose[i] === isClose) return;
    this.#isClose[i] = isClose;
    this.#solid.reshape(i * PARTS, isClose ? ride.asset : ride.asset + FAR);
    for (let part = 1; part < PARTS; part += 1) this.#solid.setVisible(i * PARTS + part, isClose);
    this.#clear.setVisible(i * PANES, isClose);
  }

  #light(i: number, { tint, lights }: Ride): void {
    if (this.#shown[i] === -1) for (let part = 1; part < PARTS; part += 1) this.#solid.signal(i * PARTS + part, tint, 0);
    this.#shown[i] = lights;
    this.#solid.signal(i * PARTS, tint, lights);
    this.#clear.signal(i * PANES + 1, 0xffffff, lights);
  }

  #rollWheels(i: number, { asset, wheels, x, y, z, yaw, steer, travelled }: Ride): void {
    const { front, rear, radius, width } = wheels;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const spin = travelled / radius;
    const scale = [width / WHEEL_WIDTH, radius / WHEEL_RADIUS, radius / WHEEL_RADIUS] as const;
    [front, rear].forEach(({ at, track }, k) => {
      for (const side of [1, -1]) {
        this.#solid.move(i * PARTS + 1 + k * 2 + (side > 0 ? 0 : 1), {
          asset,
          x: x + sin * at + cos * track * side,
          y: y + radius,
          z: z + cos * at - sin * track * side,
          rotY: yaw + (k === 0 ? steer : 0) + (side > 0 ? 0 : Math.PI),
          pitch: spin * side,
          scale,
        });
      }
    });
  }
}
