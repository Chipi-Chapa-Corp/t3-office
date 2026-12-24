import * as THREE from "three";
import type { KitBatch } from "./kitBatch.ts";
import type { Placement } from "./plan.ts";
import type { TownSeat } from "./seats.ts";

const REST = 0.004;
const CHAIN = 1.8;
const SAME_SPOT = 0.5;

export interface Sway {
  readonly side: number;
  readonly ahead: number;
  readonly lift: number;
  readonly lean: number;
}

export const STILL: Sway = { side: 0, ahead: 0, lift: 0, lean: 0 };

interface Rope {
  readonly height: number;
  readonly width: number;
  readonly speed: number;
  readonly gathers: number;
  readonly carries: (angle: number) => Sway;
}

const ROPES: Readonly<Record<string, Rope>> = {
  hammock_sling: { height: 1.24, width: 0.17, speed: 1.55, gathers: 0.9, carries: (angle) => ({ ...STILL, side: angle * 0.7 }) },
  swing: { height: 2.4, width: 0.5, speed: Math.sqrt(9.8 / CHAIN), gathers: 0.45, carries: (angle) => ({ side: 0, ahead: -Math.sin(angle) * CHAIN, lift: (1 - Math.cos(angle)) * CHAIN, lean: angle }) },
};

interface Swaying {
  readonly at: Placement;
  readonly rope: Rope;
  swing: number;
  isUsed: boolean;
}

const place = new THREE.Matrix4();
const below = new THREE.Matrix4();
const turn = new THREE.Euler(0, 0, 0, "YXZ");

function angleOf({ swing, rope }: Swaying): number {
  return Math.sin(((Date.now() / 1000) * rope.speed) % (Math.PI * 2)) * rope.width * swing;
}

export class Sways {
  readonly placements: readonly Placement[];
  readonly #all: readonly Swaying[];
  #batch: { readonly kit: KitBatch; readonly own: number } | null = null;

  constructor(placements: readonly Placement[]) {
    this.placements = placements.filter(({ asset }) => asset in ROPES);
    this.#all = this.placements.map((at) => ({ at, rope: ROPES[at.asset]!, swing: 0, isUsed: false }));
  }

  attach(kit: KitBatch, own: number): void {
    this.#batch = { kit, own };
  }

  carry(seat: TownSeat): Sway {
    const under = this.#all.find(({ at }) => Math.hypot(at.x - seat.x, at.z - seat.z) < SAME_SPOT);
    if (!under) return STILL;
    under.isUsed = true;
    return under.rope.carries(angleOf(under));
  }

  live(dt: number): boolean {
    let isMoving = false;
    if (!this.#batch) return isMoving;
    for (const [i, swaying] of this.#all.entries()) {
      const { at, rope, isUsed, swing } = swaying;
      swaying.isUsed = false;
      if (!isUsed && swing === 0) continue;
      const eased = swing + ((isUsed ? 1 : 0) - swing) * Math.min(1, dt * rope.gathers);
      swaying.swing = !isUsed && eased < REST ? 0 : eased;
      place.makeRotationFromEuler(turn.set(angleOf(swaying), at.rotY, 0)).setPosition(at.x, at.y + rope.height, at.z);
      this.#batch.kit.pose(this.#batch.own + i, place.multiply(below.makeTranslation(0, -rope.height, 0)));
      isMoving = true;
    }
    return isMoving;
  }
}
