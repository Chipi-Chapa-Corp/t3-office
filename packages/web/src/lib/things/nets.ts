import * as THREE from "three";
import { Carver } from "../world/carver.ts";
import type { KitBatch } from "../world/kitBatch.ts";
import { PAINT } from "../world/paints.ts";
import type { Placement } from "../world/plan.ts";
import type { Vec } from "../world/sculptor.ts";
import { type Hoop, hoopAt, NET_LENGTH, RING } from "./hoop.ts";

const STRANDS = 10;
const WAIST = [RING.radius, 0.215, 0.175, 0.145] as const;
const SWISH = { seconds: 1.8, stretch: 0.55, stretching: 13, tightens: 4.2, swing: 0.6, swinging: 9.5, calms: 2.8 } as const;

const pulled = new THREE.Matrix4();
const hung = new THREE.Matrix4();
const turned = new THREE.Matrix4();

interface Swish {
  readonly since: number;
  readonly push: THREE.Vector2;
}

function dropsThrough({ ring }: Hoop, from: Vec, to: Vec): boolean {
  if (from[1] < ring.y || to[1] >= ring.y) return false;
  const share = (from[1] - ring.y) / (from[1] - to[1]);
  const [x, z] = [THREE.MathUtils.lerp(from[0], to[0], share), THREE.MathUtils.lerp(from[2], to[2], share)];
  return Math.hypot(x - ring.x, z - ring.z) < RING.radius;
}

export class Nets {
  readonly hoops: readonly Hoop[];
  readonly placements: readonly Placement[];
  readonly #swishes = new Map<Hoop, Swish>();
  #batch: { readonly kit: KitBatch; readonly own: number } | null = null;

  constructor(placements: readonly Placement[]) {
    this.hoops = placements.filter(({ asset }) => asset === "hoop").map(hoopAt);
    this.placements = this.hoops.map(({ ring: { x, y, z }, yaw }) => ({ asset: "hoop_net", x, y, z, rotY: yaw, scale: 1 }));
  }

  attach(kit: KitBatch, own: number): void {
    this.#batch = { kit, own };
  }

  catch(from: Vec, to: Vec): boolean {
    const hoop = this.hoops.find((candidate) => dropsThrough(candidate, from, to));
    if (hoop) this.#swishes.set(hoop, { since: performance.now(), push: new THREE.Vector2(to[0] - from[0], to[2] - from[2]).normalize() });
    return hoop !== undefined;
  }

  live(): boolean {
    if (!this.#batch || this.#swishes.size === 0) return false;
    for (const [hoop, { since, push }] of this.#swishes) {
      const seconds = Math.min(SWISH.seconds, (performance.now() - since) / 1000);
      const stretch = 1 + SWISH.stretch * Math.sin(seconds * SWISH.stretching) * Math.exp(-seconds * SWISH.tightens);
      const swing = -SWISH.swing * Math.sin(seconds * SWISH.swinging) * Math.exp(-seconds * SWISH.calms);
      pulled.set(1, push.x * swing, 0, 0, 0, stretch, 0, 0, 0, push.y * swing, 1, 0, 0, 0, 0, 1);
      hung.makeTranslation(hoop.ring).multiply(pulled).multiply(turned.makeRotationY(hoop.yaw));
      this.#batch.kit.pose(this.#batch.own + this.hoops.indexOf(hoop), hung);
      if (seconds === SWISH.seconds) this.#swishes.delete(hoop);
    }
    return true;
  }
}

function knot(strand: number, row: number): Vec {
  const angle = (strand / STRANDS) * Math.PI * 2;
  return [Math.cos(angle) * WAIST[row]!, Math.sin(angle) * WAIST[row]!, (-row / (WAIST.length - 1)) * NET_LENGTH];
}

export const carveNet = () => ({
  hoop_net: () => {
    const a = new Carver(58);
    for (let i = 0; i < STRANDS; i += 1) {
      for (const lean of [-0.5, 0.5]) a.tube(WAIST.map((_, row) => knot(i + lean * (row % 2), row)), 0.009, PAINT.white, 3, { sway: 0.12 });
    }
    return a;
  },
});
