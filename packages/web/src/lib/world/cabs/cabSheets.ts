import * as THREE from "three";
import type { CityPlan } from "../cityPlan.ts";
import { KitBatch } from "../kitBatch.ts";
import { Kit } from "../kitMesh.ts";
import type { Placement } from "../plan.ts";
import type { Spot } from "../townPlan.ts";
import type { Vehicle } from "../vehicles/roofWalk.ts";
import { SHEET_HANGS } from "./cabPlaces.ts";
import { bodyOf, type CabRides } from "./cabRides.ts";
import { carveSheet, SHEET_PARTS, SHEET_SCALE } from "./carveSheet.ts";
import { ontoChart } from "./landmarks.ts";

const SEEN_WITHIN = 7;
const PARTS = [SHEET_PARTS.board, SHEET_PARTS.pointer, SHEET_PARTS.flag, SHEET_PARTS.ring] as const;
const [BOARD, POINTER, FLAG, RING] = [0, 1, 2, 3] as const;
const RAISED = { [POINTER]: 0.002, [FLAG]: 0.002, [RING]: 0 } as const;

const body = new THREE.Matrix4();
const hung = new THREE.Matrix4();
const local = new THREE.Matrix4();
const shrunk = new THREE.Matrix4().makeScale(SHEET_SCALE, SHEET_SCALE, SHEET_SCALE);

export class CabSheets {
  readonly root = new THREE.Group();
  readonly #plan: CityPlan;
  readonly #cabs: CabRides;
  #batch: KitBatch | null = null;
  #whole = 0;

  constructor(plan: CityPlan, cabs: CabRides) {
    this.#plan = plan;
    this.#cabs = cabs;
    this.root.userData.staticWorld = true;
    this.root.visible = false;
  }

  draw(eye: THREE.Vector3, wholenessOf: (ride: Vehicle) => number): void {
    const cab = this.#cabs.hiredNear(eye, SEEN_WITHIN);
    this.root.visible = cab !== null;
    if (!cab) return;
    this.#batch ??= this.#hang();
    const whole = wholenessOf(cab.ride);
    if (whole !== this.#whole) for (let part = 0; part < SHEET_HANGS.length * PARTS.length; part += 1) this.#batch.signal(part, 0xffffff, whole);
    this.#whole = whole;
    const { ride, goal, pointed } = cab;
    bodyOf(ride, body);
    SHEET_HANGS.forEach((hang, i) => {
      hung.multiplyMatrices(body, hang);
      this.#batch!.pose(i * PARTS.length + BOARD, local.multiplyMatrices(hung, shrunk));
      this.#stick(i, POINTER, [ride.x, ride.z], Math.PI - ride.yaw);
      this.#stick(i, FLAG, goal, 0);
      this.#stick(i, RING, pointed?.place === i ? pointed.pin : null, 0);
    });
  }

  dispose(): void {
    this.#batch?.dispose();
  }

  #stick(sheet: number, part: keyof typeof RAISED, spot: Spot | null, turn: number): void {
    const index = sheet * PARTS.length + part;
    const [across, up] = spot ? ontoChart(this.#cabs.chart, spot) : [0, 0];
    const isOnSheet = spot !== null && Math.abs(across) < this.#cabs.chart.halfWidth && Math.abs(up) < this.#cabs.chart.halfHeight;
    this.#batch!.setVisible(index, isOnSheet);
    if (isOnSheet) this.#batch!.pose(index, local.makeRotationZ(turn).setPosition(across, up, RAISED[part]).premultiply(hung).multiply(shrunk));
  }

  #hang(): KitBatch {
    const kit = new Kit(carveSheet(this.#plan, this.#cabs.chart, this.#cabs.landmarks));
    const batch = new KitBatch(kit, SHEET_HANGS.flatMap(() => PARTS.map((asset): Placement => ({ asset, x: 0, y: 0, z: 0, rotY: 0, scale: 1, isShadowless: true }))), "street");
    this.root.add(batch.root);
    return batch;
  }
}
