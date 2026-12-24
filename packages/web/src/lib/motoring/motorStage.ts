import * as THREE from "three";
import { InTheWay } from "../world/inTheWay.ts";
import { KitBatch } from "../world/kitBatch.ts";
import type { PackedKit } from "../world/kitFormat.ts";
import { Kit } from "../world/kitMesh.ts";
import { openParcel, type Parcel } from "../world/parcel.ts";
import type { Placement } from "../world/plan.ts";
import { GROUND_SIZE, WHEEL_RADIUS, WHEEL_WIDTH } from "../world/vehicles/catalog.ts";
import { glazing, LIGHTS } from "../world/vehicles/fleet.ts";
import { placeHelm } from "./aboard.ts";
import type { Motor } from "./motor.ts";
import { type Dial, DIAL_FROM, DIAL_SWEEP, readDials } from "./models.ts";
import { PARTS } from "./parts.ts";

const ORDERS_WITHIN = 70;
const DETAIL_REACH = 40;
const DETAIL_SLACK = 5;
const GROUND_LIFT = 0.03;
const DOOR_SWING = 1.15;
const BLINK_MS = 740;
const INSIDE = 2;
const [HELM, SPEED, REVS, WHEELS, DOORS] = [1, 2, 3, 4, 8] as const;
const CLEAR_PARTS = 2;
const NOWHERE = { x: 0, y: 0, z: 0, rotY: 0, scale: 1, isShadowless: true } as const;

type Detail = "near" | "far" | "away";

interface Shown {
  readonly first: number;
  readonly inTheWay: InTheWay;
  detail: Detail | null;
  lights: number;
  whole: number;
}

const local = new THREE.Matrix4();
const placed = new THREE.Matrix4();
const turn = new THREE.Euler(0, 0, 0, "YXZ");
const spin = new THREE.Quaternion();
const at = new THREE.Vector3();
const size = new THREE.Vector3();
const spun = new THREE.Matrix4();

const place = (asset: string): Placement => ({ ...NOWHERE, asset });

function order(): Promise<Parcel<PackedKit>> {
  const worker = new Worker(new URL("./motors.worker.ts", import.meta.url), { type: "module" });
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<Parcel<PackedKit>>) => resolve(data);
    worker.onerror = ({ message }) => reject(new Error(`The cars were not built: ${message}`));
    worker.postMessage(null);
  });
}

export class MotorStage {
  readonly root = new THREE.Group();
  #kit: Kit | null = null;
  #isOrdered = false;
  #motors: readonly Motor[] = [];
  #solid: KitBatch | null = null;
  #clear: KitBatch | null = null;
  #shown: Shown[] = [];

  constructor() {
    this.root.userData.staticWorld = true;
  }

  draw(motors: readonly Motor[], own: Motor | null, eye: THREE.Vector3, now: number, dt: number): void {
    if (!this.#isOrdered && motors.some(({ pose }) => Math.hypot(pose.x - eye.x, pose.z - eye.z) < ORDERS_WITHIN)) {
      this.#isOrdered = true;
      void order().then((parcel) => (this.#kit = new Kit(openParcel(parcel))));
    }
    if (!this.#kit) return;
    if (this.#motors !== motors) this.#stand(this.#kit, motors);
    motors.forEach((motor, i) => this.#drawMotor(motor, i, motor === own, eye, now, dt));
  }

  dispose(): void {
    this.#clearAway();
    this.#kit?.geometry.dispose();
  }

  #clearAway(): void {
    this.root.clear();
    this.#solid?.dispose();
    this.#clear?.dispose();
  }

  #stand(kit: Kit, motors: readonly Motor[]): void {
    this.#clearAway();
    this.#motors = motors;
    let parts = 0;
    this.#shown = motors.map(({ model }) => {
      const first = parts;
      parts += DOORS + model.doors.length;
      return { first, inTheWay: new InTheWay(), detail: null, lights: -1, whole: -1 };
    });
    this.#solid = new KitBatch(
      kit,
      motors.flatMap(({ home, model }) => [
        place(home.model),
        place(home.model + PARTS.helm),
        place(PARTS.needle),
        place(PARTS.needle),
        ...Array.from({ length: 4 }, () => place(PARTS.wheel + model.wheels.style)),
        ...model.doors.map((_, door) => place(home.model + PARTS.door + door)),
      ]),
      "street",
    );
    this.#clear = new KitBatch(kit, motors.flatMap(({ home }) => [place(home.model + PARTS.glass), place(PARTS.ground)]), glazing);
    this.root.add(this.#solid.root, this.#clear.root);
  }

  #drawMotor(motor: Motor, i: number, isOwn: boolean, eye: THREE.Vector3, now: number, dt: number): void {
    const [solid, clear, shown] = [this.#solid!, this.#clear!, this.#shown[i]!];
    const { ground, body, doors, steer, travelled, speed, gain, lamps, home, pose, model } = motor;
    const { wheels, handling } = model;
    const { first } = shown;
    const away = Math.hypot(pose.x - eye.x, pose.y - eye.y, pose.z - eye.z);
    this.#setDetail(shown, i, motor, away < DETAIL_REACH + (shown.detail === "near" ? DETAIL_SLACK : 0) ? "near" : "far", away < INSIDE);
    const lights = blinking(lamps, now);
    const whole = shown.inTheWay.step(this.#kit!.modelOf(home.model), body, eye, isOwn, dt);
    if (shown.lights !== lights || shown.whole !== whole) solid.signal(first, home.paint, whole + lights);
    if (shown.lights !== lights) clear.signal(i * CLEAR_PARTS + 1, 0xffffff, lights);
    if (shown.whole !== whole) {
      clear.signal(i * CLEAR_PARTS, 0xffffff, whole);
      for (let part = 1; part < DOORS + model.doors.length; part += 1) solid.signal(first + part, part < WHEELS ? 0xffffff : home.paint, whole);
    }
    shown.lights = lights;
    shown.whole = whole;
    solid.pose(first, body);
    const { spread } = GROUND_SIZE;
    size.set((handling.halfWidth + spread) / (GROUND_SIZE.halfWidth + spread), 1, (handling.halfLength + spread) / (GROUND_SIZE.length / 2 + spread));
    clear.pose(i * CLEAR_PARTS + 1, placed.copy(ground).multiply(local.makeTranslation(0, GROUND_LIFT, 0)).scale(size));
    if (shown.detail === "far") return;
    clear.pose(i * CLEAR_PARTS, body);
    for (const [door, { side, front }] of model.doors.entries()) {
      const hinge = side * (handling.halfWidth - 0.05);
      local.makeRotationY(-side * doors[door]! * DOOR_SWING).setPosition(hinge, 0, front);
      solid.pose(first + DOORS + door, placed.multiplyMatrices(body, local.multiply(spun.makeTranslation(-hinge, 0, -front))));
    }
    solid.pose(first + HELM, placeHelm(body, model.helm, placed).multiply(local.makeRotationY(steer * model.helm.perSteer)));
    const readings = readDials(speed, gain, model);
    [SPEED, REVS].forEach((part, dial) => solid.pose(first + part, placeNeedle(body, model.dials[dial as 0 | 1], readings[dial as 0 | 1])));
    [wheels.front, wheels.rear].forEach(({ at: ahead, track }, axle) => {
      for (const [k, side] of [1, -1].entries()) {
        spin.setFromEuler(turn.set((travelled / wheels.radius) * side, (axle === 0 ? steer : 0) + (side > 0 ? 0 : Math.PI), 0));
        local.compose(at.set(side * track, wheels.radius, ahead), spin, size.set(wheels.width / WHEEL_WIDTH, wheels.radius / WHEEL_RADIUS, wheels.radius / WHEEL_RADIUS));
        solid.pose(first + WHEELS + axle * 2 + k, placed.multiplyMatrices(ground, local));
      }
    });
  }

  #setDetail(shown: Shown, i: number, { home, model: { doors } }: Motor, detail: Detail, isInside: boolean): void {
    this.#clear!.setVisible(i * CLEAR_PARTS, detail === "near" && !isInside);
    if (shown.detail === detail) return;
    shown.detail = detail;
    const isNear = detail === "near";
    this.#solid!.reshape(shown.first, isNear ? home.model : home.model + PARTS.far);
    for (let part = 1; part < DOORS + doors.length; part += 1) this.#solid!.setVisible(shown.first + part, isNear);
  }
}

function blinking(lamps: number, now: number): number {
  const isDark = now % BLINK_MS > BLINK_MS / 2;
  return (lamps % 16) & (isDark ? ~(LIGHTS.left | LIGHTS.right) : ~0);
}

function placeNeedle(body: THREE.Matrix4, { ahead, side, up, tilt, radius }: Dial, reading: number): THREE.Matrix4 {
  return placed.makeRotationX(tilt).setPosition(side, up, ahead).premultiply(body).multiply(local.makeRotationY(-(DIAL_FROM + DIAL_SWEEP * reading))).scale(size.setScalar(radius));
}
