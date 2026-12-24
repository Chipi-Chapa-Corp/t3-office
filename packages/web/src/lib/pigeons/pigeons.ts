import * as THREE from "three";
import type { PlacingWorld } from "../things/placing.ts";
import type { Kit } from "../world/kitMesh.ts";
import { KitBatch } from "../world/kitBatch.ts";
import type { Placement } from "../world/plan.ts";
import { crumbAt, Flock, type FlockEvents, MOST_CRUMBS, type Pigeon } from "./flock.ts";
import { PIGEON } from "./pigeonModel.ts";

const COUNT = 16;
const ROOST = { nearest: 3.4, furthest: 7.5 } as const;
const SEEN_WITHIN = 75;
const PAINTS = [0x9aa5b8, 0x8794ab, 0xa9b0bd, 0x7f8ba0, 0xf1efea, 0xb58a6c] as const;
const PARTS = ["pigeon", "pigeon#head", "pigeon#folded", "pigeon#right", "pigeon#left", "pigeon#leg", "pigeon#leg"] as const;
const CRUMBS_FROM = COUNT * PARTS.length;
const FLAPS_PER_SECOND = 6.5;
const STEP_LENGTH = 0.11;
const NODDING = 0.028;

const [body, part, offset] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()];
const angles = new THREE.Euler();
const spot = new THREE.Vector3();
const lay = (asset: string, tint: number): Placement => ({ asset, x: 0, y: 0, z: 0, rotY: 0, scale: 1, tint });

export class Pigeons {
  readonly #batch: KitBatch;
  readonly #flock: Flock;
  readonly home: THREE.Vector3;

  constructor(kit: Kit, home: THREE.Vector3, world: PlacingWorld, events: FlockEvents) {
    this.home = home;
    this.#flock = new Flock(COUNT, { at: home, ...ROOST }, world, events);
    this.#batch = new KitBatch(
      kit,
      [
        ...Array.from({ length: COUNT }, (_, i) => PARTS.map((asset) => lay(asset, PAINTS[(i * 5 + (i >> 2)) % PAINTS.length]!))).flat(),
        ...Array.from({ length: MOST_CRUMBS }, () => lay("crumb", 0xffffff)),
      ],
      "street",
    );
  }

  get root(): THREE.Object3D {
    return this.#batch.root;
  }

  scatter(seed: number, hand: THREE.Vector3, yaw: number, world: PlacingWorld): void {
    this.#flock.scatter(seed, hand, yaw, world);
  }

  update(dt: number, eye: THREE.Vector3, people: Iterable<readonly [id: string, at: THREE.Vector3]>, world: PlacingWorld): boolean {
    const { pigeons, crumbs } = this.#flock;
    const isSeen = crumbs.length > 0 || pigeons.some(({ at }) => at.distanceTo(eye) < SEEN_WITHIN);
    this.#batch.root.visible = isSeen;
    if (!isSeen) return false;
    this.#flock.update(dt, people, world);
    pigeons.forEach((pigeon, i) => this.#pose(pigeon, i * PARTS.length));
    for (let i = 0; i < MOST_CRUMBS; i += 1) {
      const crumb = this.#flock.crumbs[i];
      const isFlying = crumb !== undefined && this.#flock.now >= crumb.bornAt;
      this.#batch.setVisible(CRUMBS_FROM + i, isFlying);
      if (isFlying) this.#batch.pose(CRUMBS_FROM + i, part.makeRotationY(i * 2.4).setPosition(crumbAt(crumb, this.#flock.now, spot)));
    }
    return true;
  }

  dispose(): void {
    this.#batch.dispose();
  }

  #pose({ at, yaw, mood, spent, lasts, walked }: Pigeon, first: number): void {
    const isFlying = mood.type === "fly";
    const share = isFlying ? spent / lasts : 0;
    const stride = Math.sin((walked / STEP_LENGTH) * Math.PI);
    const peck = mood.type === "peck" ? Math.max(0, Math.sin((spent / 0.42) * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5) : 0;
    const pitch = isFlying ? -0.75 * (1 - share) ** 2 - 0.9 * Math.max(0, share - 0.72) : peck * 0.42;
    body.makeRotationFromEuler(angles.set(pitch, yaw, mood.type === "walk" ? stride * 0.05 : 0, "YXZ")).setPosition(at);
    const attach = (index: number, [x, y, z]: readonly [number, number, number], [rx, ry, rz]: readonly [number, number, number]) =>
      this.#batch.pose(first + index, part.copy(body).multiply(offset.makeRotationFromEuler(angles.set(rx, ry, rz, "XYZ")).setPosition(x, y, z)));
    this.#batch.pose(first, body);
    const [nx, ny, nz] = PIGEON.neck;
    const nod = mood.type === "walk" ? Math.abs(stride) * NODDING - NODDING / 2 : 0;
    const glance = mood.type === "stand" ? Math.sign(Math.sin(walked * 9 + lasts * 7)) * Math.min(1, spent * 8) * 0.6 : 0;
    attach(1, [nx, ny - peck * 0.035, nz + nod + peck * 0.02], [isFlying ? 0.55 : peck * 1.35, glance, 0]);
    this.#batch.pose(first + 2, body);
    const beat = Math.sin(spent * FLAPS_PER_SECOND * Math.PI * 2) * (share > 0.85 ? 0.5 : 0.95) + 0.25;
    const [sx, sy, sz] = PIGEON.shoulder;
    attach(3, [-sx, sy, sz], [0, 0, -beat]);
    attach(4, [sx, sy, sz], [0, 0, beat]);
    this.#batch.setVisible(first + 2, !isFlying);
    for (const index of [3, 4]) this.#batch.setVisible(first + index, isFlying);
    const [hx, hy, hz] = PIGEON.hip;
    for (const [index, side] of [[5, -1], [6, 1]] as const) {
      const swing = isFlying ? 1.1 : (mood.type === "walk" ? side * Math.cos((walked / STEP_LENGTH) * Math.PI) * 0.55 : 0) - pitch;
      attach(index, [side * hx, hy, hz], [swing, 0, 0]);
    }
  }
}
