import * as THREE from "three";
import { reachTo } from "../../things/holding.ts";
import type { BearerBody } from "../../things/bearerBody.ts";
import { type Fixture, KitBatch } from "../../world/kitBatch.ts";
import { KIT_UNIT } from "../../world/kitFormat.ts";
import { Kit } from "../../world/kitMesh.ts";
import type { Placement } from "../../world/plan.ts";
import { type Clay, heightOf, LUMP_OF_CLAY, radiusAt, shapeClay } from "./clay.ts";
import { turnPot } from "./pot.ts";
import { WHEEL } from "./sizes.ts";
import type { Pressing, WheelWork } from "./wheelWork.ts";

const FULL_SPEED = 13;
const SPINS_UP = 1.6;
const HANDS_PER_SECOND = 0.5;
const TREMBLE = { still: 0.0008, pressed: 0.0035 } as const;
const PALM = 0.03;
const AHEAD = 0.2;
const FURTHEST = 0.5;
const SIDES = [-1, 1] as const;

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
  #work: WheelWork = { clay: LUMP_OF_CLAY, level: 0.5, pressure: 0 };
  #speed = 0;
  #turn = 0;

  constructor(pack: Kit, at: Placement) {
    this.#foot = new THREE.Matrix4().makeRotationY(at.rotY).setPosition(at.x, at.y, at.z);
    this.#kit = kitOf(this.#work.clay);
    this.#clayBatch = new KitBatch(this.#kit, [{ ...at, asset: "clay" }], "shop");
    this.#head = new KitBatch(pack, [{ ...at, asset: "wheel_head" }], "shop");
    this.root.add(this.#head.root, this.#clayBatch.root);
  }

  get work(): WheelWork {
    return this.#work;
  }

  press({ up, out }: Pressing, dt: number): void {
    const { clay, level: from } = this.#work;
    const level = THREE.MathUtils.clamp(from + up * HANDS_PER_SECOND * dt, 0, 1);
    this.show({ clay: shapeClay(clay, { level, push: out, lift: (level - from) / dt }, dt), level, pressure: Math.abs(out) });
  }

  show(work: WheelWork): void {
    const { clay } = this.#work;
    this.#work = work;
    if (work.clay === clay) return;
    const { position, normal, tone } = turnPot({ clay: work.clay, dips: [], state: "wet", heat: 0, seed: 0 });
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
    const tremble = THREE.MathUtils.lerp(TREMBLE.still, TREMBLE.pressed, this.#work.pressure) * (this.#speed / FULL_SPEED);
    this.#clayBatch.pose(0, place.multiply(spin.makeTranslation(tremble, WHEEL.head, 0)));
  }

  pose(body: BearerBody): void {
    const { clay, level } = this.#work;
    const height = heightOf(clay);
    const radius = radiusAt(clay, level) + PALM;
    for (const [i, side] of SIDES.entries()) {
      spot.set(side * radius * Math.cos(AHEAD), WHEEL.head + Math.max(0.03, level * height), -radius * Math.sin(AHEAD)).applyMatrix4(this.#foot);
      reachTo(body.arms[i]!, spot, 1, side);
    }
  }

  dispose(): void {
    this.#head.dispose();
    this.#clayBatch.dispose();
  }
}
