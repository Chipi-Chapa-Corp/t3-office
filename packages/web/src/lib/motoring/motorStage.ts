import * as THREE from "three";
import { InTheWay } from "../world/inTheWay.ts";
import { KitBatch } from "../world/kitBatch.ts";
import type { PackedKit } from "../world/kitFormat.ts";
import { Kit } from "../world/kitMesh.ts";
import { ROAD_Y } from "../world/levels.ts";
import { openParcel, type Parcel } from "../world/parcel.ts";
import type { Placement } from "../world/plan.ts";
import { GROUND_SIZE, WHEEL_RADIUS, WHEEL_WIDTH } from "../world/vehicles/catalog.ts";
import { glazing, LIGHTS } from "../world/vehicles/fleet.ts";
import { placeHelm } from "./aboard.ts";
import { GATE, type Gate } from "./gate.ts";
import { isFlashing } from "./hire.ts";
import { coatOf } from "../world/vehicles/coat.ts";
import type { Mainspring } from "./mainspring.ts";
import type { Motor } from "./motor.ts";
import { WashStage } from "./wash/stage.ts";
import type { Wash } from "./wash/wash.ts";
import { type Dial, DIAL_FROM, DIAL_SWEEP, readDials } from "./models.ts";
import { PARTS } from "./parts.ts";

const TAU = Math.PI * 2;
const ORDERS_WITHIN = 70;
const DETAIL_REACH = 40;
const DETAIL_SLACK = 5;
const GROUND_LIFT = 0.03;
const DOOR_SWING = 1.15;
const INSIDE = 2;
const UNSEEN = 1e-5;
const [HELM, SPEED, REVS, WHEELS, DOORS] = [1, 2, 3, 4, 8] as const;
const CLEAR_PARTS = 2;
const CLOCKWORK_PARTS = [PARTS.key, PARTS.cover] as const;
const NOWHERE = { x: 0, y: 0, z: 0, rotY: 0, scale: 1, isShadowless: true } as const;

const PILE = { back: 2.05, narrower: 0.35, flat: 0.07, shorter: 0.72 } as const;

type Detail = "near" | "far" | "covered";

interface Shown {
  readonly first: number;
  readonly count: number;
  readonly inTheWay: InTheWay;
  detail: Detail | null;
  lights: number;
  dress: number;
  stance: readonly number[];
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
  #arm = 0;
  #raised: number | null = null;
  #wash: WashStage | null = null;

  constructor() {
    this.root.userData.staticWorld = true;
  }

  draw(motors: readonly Motor[], own: Motor | null, gate: Gate | null, wash: Wash | null, eye: THREE.Vector3, now: number, dt: number): void {
    if (!this.#isOrdered && [...motors.map(({ pose }) => pose), ...(wash ? [wash.at] : [])].some(({ x, z }) => Math.hypot(x - eye.x, z - eye.z) < ORDERS_WITHIN)) {
      this.#isOrdered = true;
      void order().then((parcel) => (this.#kit = new Kit(openParcel(parcel))));
    }
    if (!this.#kit) return;
    if (this.#motors !== motors) this.#stand(this.#kit, motors, gate);
    motors.forEach((motor, i) => this.#drawMotor(motor, i, motor === own, eye, now, dt));
    if (gate && this.#raised !== gate.lift) this.#raise(gate);
    if (this.#wash?.wash !== wash) this.#build(this.#kit, wash);
    this.#wash?.draw(eye, now);
  }

  dispose(): void {
    this.#clearAway();
    this.#wash?.dispose();
    this.#kit?.geometry.dispose();
  }

  #build(kit: Kit, wash: Wash | null): void {
    this.#wash?.dispose();
    this.#wash = wash && new WashStage(kit, wash);
    if (this.#wash) this.root.add(this.#wash.root);
  }

  #clearAway(): void {
    for (const batch of [this.#solid, this.#clear]) batch?.root.removeFromParent();
    this.#solid?.dispose();
    this.#clear?.dispose();
  }

  #stand(kit: Kit, motors: readonly Motor[], gate: Gate | null): void {
    this.#clearAway();
    this.#motors = motors;
    this.#raised = null;
    let parts = 0;
    this.#shown = motors.map(({ model }) => {
      const first = parts;
      const count = DOORS + model.doors.length + (model.clockwork ? CLOCKWORK_PARTS.length : 0);
      parts += count;
      return { first, count, inTheWay: new InTheWay(), detail: null, lights: -1, dress: -1, stance: [] };
    });
    this.#arm = parts;
    this.#solid = new KitBatch(
      kit,
      [...motors.flatMap(({ home, model }) => [
        place(home.model),
        place(home.model + PARTS.helm),
        place(PARTS.needle),
        place(PARTS.needle),
        ...Array.from({ length: 4 }, () => place(PARTS.wheel + model.wheels.style)),
        ...model.doors.map((_, door) => place(home.model + PARTS.door + door)),
        ...(model.clockwork ? CLOCKWORK_PARTS.map((part) => place(home.model + part)) : []),
      ]), ...(gate ? [place(PARTS.gateArm), { ...place(PARTS.gatePost), ...gate.at, y: ROAD_Y }] : [])],
      "street",
    );
    this.#clear = new KitBatch(kit, motors.flatMap(({ home }) => [place(home.model + PARTS.glass), place(PARTS.ground)]), glazing);
    this.root.add(this.#solid.root, this.#clear.root);
  }

  #raise({ at: { x, z, rotY }, lift }: Gate): void {
    this.#raised = lift;
    const angle = THREE.MathUtils.smoothstep(lift, 0, 1) * GATE.steepest;
    this.#solid!.pose(this.#arm, placed.makeRotationY(rotY).setPosition(x, ROAD_Y + GATE.up, z).multiply(local.makeRotationZ(angle)));
  }

  #drawMotor(motor: Motor, i: number, isOwn: boolean, eye: THREE.Vector3, now: number, dt: number): void {
    const [solid, clear, shown] = [this.#solid!, this.#clear!, this.#shown[i]!];
    const { ground, body, doors, steer, travelled, speed, gain, lamps, home, pose, model } = motor;
    const { wheels, handling } = model;
    const { first } = shown;
    const away = Math.hypot(pose.x - eye.x, pose.y - eye.y, pose.z - eye.z);
    const detail = away < DETAIL_REACH + (shown.detail === "near" ? DETAIL_SLACK : 0) ? "near" : "far";
    const before = shown.detail;
    this.#setDetail(shown, i, motor, motor.spring?.cover === 1 ? "covered" : detail, away < INSIDE);
    const lights = blinking(lamps, now);
    const dress = shown.inTheWay.step(this.#kit!.modelOf(home.model), body, eye, isOwn, dt) + coatOf(motor.grime.level, motor.lather);
    if (shown.lights !== lights || shown.dress !== dress) solid.signal(first, home.paint, dress + lights);
    if (shown.lights !== lights) clear.signal(i * CLEAR_PARTS + 1, 0xffffff, lights);
    if (shown.dress !== dress) {
      clear.signal(i * CLEAR_PARTS, 0xffffff, dress);
      for (let part = 1; part < shown.count; part += 1) solid.signal(first + part, part < DOORS + model.doors.length ? home.paint : 0xffffff, dress);
    }
    shown.lights = lights;
    shown.dress = dress;
    const stance = stanceOf(motor);
    if (before === shown.detail && stance.every((part, k) => Math.abs(part - shown.stance[k]!) < UNSEEN)) return;
    shown.stance = stance;
    if (motor.spring) this.#drawClockwork(motor, motor.spring, first + DOORS + model.doors.length);
    solid.pose(first, body);
    const { spread } = GROUND_SIZE;
    size.set((handling.halfWidth + spread) / (GROUND_SIZE.halfWidth + spread), 1, (handling.halfLength + spread) / (GROUND_SIZE.length / 2 + spread));
    clear.pose(i * CLEAR_PARTS + 1, placed.copy(ground).multiply(local.makeTranslation(0, GROUND_LIFT, 0)).scale(size));
    if (shown.detail !== "near") return;
    clear.pose(i * CLEAR_PARTS, body);
    for (const [door, { side, front }] of model.doors.entries()) {
      const hinge = side * (handling.halfWidth - 0.05);
      local.makeRotationY(-side * doors[door]! * DOOR_SWING).setPosition(hinge, 0, front);
      solid.pose(first + DOORS + door, placed.multiplyMatrices(body, local.multiply(spun.makeTranslation(-hinge, 0, -front))));
    }
    solid.pose(first + HELM, placeHelm(body, model.helm, placed).multiply(local.makeRotationY(steer * model.helm.perSteer)));
    const [pace, revs] = readDials(speed, gain, model);
    const readings = [pace, motor.spring ? motor.spring.coiled / motor.spring.clockwork.turns : revs] as const;
    [SPEED, REVS].forEach((part, dial) => solid.pose(first + part, placeNeedle(body, model.dials[dial as 0 | 1], readings[dial as 0 | 1])));
    [wheels.front, wheels.rear].forEach(({ at: ahead, track }, axle) => {
      for (const [k, side] of [1, -1].entries()) {
        spin.setFromEuler(turn.set((travelled / wheels.radius) * side, (axle === 0 ? steer : 0) + (side > 0 ? 0 : Math.PI), 0));
        local.compose(at.set(side * track, wheels.radius, ahead), spin, size.set(wheels.width / WHEEL_WIDTH, wheels.radius / WHEEL_RADIUS, wheels.radius / WHEEL_RADIUS));
        solid.pose(first + WHEELS + axle * 2 + k, placed.multiplyMatrices(ground, local));
      }
    });
  }

  #drawClockwork({ body, berth }: Motor, { clockwork: { key }, hasKey, cover, coiled }: Mainspring, first: number): void {
    const solid = this.#solid!;
    solid.setVisible(first, hasKey);
    solid.pose(first, placed.makeRotationX(-key.lean).setPosition(0, key.up, key.ahead).premultiply(body).multiply(local.makeRotationY(coiled * TAU)));
    const off = 1 - THREE.MathUtils.smoothstep(cover!, 0, 1);
    size.set(1 - off * PILE.narrower, 1 - off * (1 - PILE.flat), 1 - off * PILE.shorter);
    solid.pose(first + 1, placed.makeTranslation(0, 0, -off * PILE.back).premultiply(berth).scale(size));
  }

  #setDetail(shown: Shown, i: number, { home, model: { doors } }: Motor, detail: Detail, isInside: boolean): void {
    this.#clear!.setVisible(i * CLEAR_PARTS, detail === "near" && !isInside);
    if (shown.detail === detail) return;
    shown.detail = detail;
    const isNear = detail === "near";
    this.#solid!.setVisible(shown.first, detail !== "covered");
    this.#solid!.reshape(shown.first, isNear ? home.model : home.model + PARTS.far);
    for (let part = 1; part < DOORS + doors.length; part += 1) this.#solid!.setVisible(shown.first + part, isNear);
  }
}

function stanceOf({ body, ground, steer, travelled, gain, speed, doors, spring }: Motor): readonly number[] {
  return [...ground.elements, ...body.elements, steer, travelled, gain, speed, ...doors, ...(spring ? [spring.coiled, spring.cover!, Number(spring.hasKey)] : [])];
}

function blinking(lamps: number, now: number): number {
  return (lamps % 16) & (isFlashing(now) ? ~0 : ~(LIGHTS.left | LIGHTS.right));
}

function placeNeedle(body: THREE.Matrix4, { ahead, side, up, tilt, radius }: Dial, reading: number): THREE.Matrix4 {
  return placed.makeRotationX(tilt).setPosition(side, up, ahead).premultiply(body).multiply(local.makeRotationY(-(DIAL_FROM + DIAL_SWEEP * reading))).scale(size.setScalar(radius));
}
