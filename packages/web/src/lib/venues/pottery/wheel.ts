import * as THREE from "three";
import { reachTo } from "../../things/holding.ts";
import type { BearerBody } from "../../things/bearerBody.ts";
import { type Fixture, KitBatch } from "../../world/kitBatch.ts";
import { KIT_UNIT } from "../../world/kitFormat.ts";
import { Kit } from "../../world/kitMesh.ts";
import type { Placement } from "../../world/plan.ts";
import { type Clay, type Hands, heightOf, LUMP_OF_CLAY, radiusAt, RADIUS, shapeClay } from "./clay.ts";
import { turnPot } from "./pot.ts";
import { WHEEL } from "./sizes.ts";

const FULL_SPEED = 13;
const SPINS_UP = 1.6;
const HANDS_PER_SECOND = 0.5;
const TREMBLE = { still: 0.0008, pressed: 0.0035 } as const;
const PALM = 0.03;
const AHEAD = 0.2;
const FURTHEST = 0.5;
const SIDES = [-1, 1] as const;

export interface Pressing {
  readonly up: number;
  readonly out: number;
}

export const HANDS_OFF: Pressing = { up: 0, out: 0 };

const spot = new THREE.Vector3();
const place = new THREE.Matrix4();
const spin = new THREE.Matrix4();

function kitOf(clay: Clay): Kit {
  const geometry = turnPot({ clay, dips: [], state: "wet", heat: 0, seed: 0 });
  const reach = FURTHEST / KIT_UNIT;
  return new Kit({ ...geometry, models: [{ name: "clay", start: 0, count: geometry.index.length, low: [-reach, 0, -reach], high: [reach, reach, reach], radius: reach }] });
}

export class PottersWheel implements Fixture {
  readonly root = new THREE.Group();
  readonly #foot: THREE.Matrix4;
  readonly #kit: Kit;
  readonly #clayBatch: KitBatch;
  readonly #head: KitBatch;
  #clay: Clay = LUMP_OF_CLAY;
  #level = 0.5;
  #speed = 0;
  #turn = 0;
  #pressure = 0;

  constructor(pack: Kit, at: Placement) {
    this.#foot = new THREE.Matrix4().makeRotationY(at.rotY).setPosition(at.x, at.y, at.z);
    this.#kit = kitOf(this.#clay);
    this.#clayBatch = new KitBatch(this.#kit, [{ ...at, asset: "clay" }], "shop");
    this.#head = new KitBatch(pack, [{ ...at, asset: "wheel_head" }], "shop");
    this.root.add(this.#head.root, this.#clayBatch.root);
  }

  get clay(): Clay {
    return this.#clay;
  }

  work({ up, out }: Pressing, dt: number): void {
    const from = this.#level;
    this.#level = THREE.MathUtils.clamp(from + up * HANDS_PER_SECOND * dt, 0, 1);
    const hands: Hands = { level: this.#level, push: out, lift: (this.#level - from) / dt };
    this.show(shapeClay(this.#clay, hands, dt), this.#level, Math.abs(out));
  }

  show(clay: Clay, level: number, pressure: number): void {
    [this.#level, this.#pressure] = [level, pressure];
    if (clay === this.#clay) return;
    this.#clay = clay;
    const { position, normal, tone } = turnPot({ clay, dips: [], state: "wet", heat: 0, seed: 0 });
    for (const [name, values] of Object.entries({ position, facing: normal, tone })) {
      const attribute = this.#kit.geometry.getAttribute(name) as THREE.BufferAttribute;
      attribute.array.set(values);
      attribute.needsUpdate = true;
    }
  }

  turn(isWorked: boolean, dt: number): void {
    this.#speed = THREE.MathUtils.damp(this.#speed, isWorked ? FULL_SPEED : 0, SPINS_UP, dt);
    this.#turn = (this.#turn + this.#speed * dt) % (Math.PI * 2);
    place.multiplyMatrices(this.#foot, spin.makeRotationY(this.#turn));
    this.#head.pose(0, place);
    const tremble = THREE.MathUtils.lerp(TREMBLE.still, TREMBLE.pressed, this.#pressure) * (this.#speed / FULL_SPEED);
    this.#clayBatch.pose(0, place.multiply(spin.makeTranslation(tremble, WHEEL.head, 0)));
  }

  pose(body: BearerBody): void {
    const height = heightOf(this.#clay);
    const radius = Math.min(RADIUS.most, radiusAt(this.#clay, this.#level)) + PALM;
    for (const [i, side] of SIDES.entries()) {
      spot.set(side * radius * Math.cos(AHEAD), WHEEL.head + Math.max(0.03, this.#level * height), -radius * Math.sin(AHEAD)).applyMatrix4(this.#foot);
      reachTo(body.arms[i]!, spot, 1, side);
    }
  }

  dispose(): void {
    this.#head.dispose();
    this.#clayBatch.dispose();
  }
}
