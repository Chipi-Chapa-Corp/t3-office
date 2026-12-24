import type { KitBatch } from "../world/kitBatch.ts";
import { type Disc, inQuad, type Placement, type Quad } from "../world/plan.ts";

const FLIES = 60;
const COME_OUT = 0.45;
const ALL_OUT = 0.85;
const SEEN_FROM = 30;

type Fly = Omit<{ -readonly [K in keyof Placement]: Placement[K] }, "scale"> & { scale: number };

interface Home extends Disc {
  readonly y: number;
}

export function flyAt(home: Home, i: number, seconds: number, fly: Fly): void {
  const [slow, quick] = [seconds * (0.11 + (i % 5) * 0.02) + i * 2.4, seconds * 0.7 + i * 1.7];
  const reach = home.r * (0.55 + 0.35 * Math.sin(slow * 1.7 + i));
  fly.x = home.x + Math.cos(slow) * reach + Math.sin(quick) * 0.18;
  fly.z = home.z + Math.sin(slow) * reach + Math.cos(quick * 0.83) * 0.18;
  fly.y = home.y + 0.75 + 0.4 * Math.sin(slow * 2.3 + i) + 0.07 * Math.sin(quick * 1.9);
  fly.scale = Math.max(0, Math.sin(seconds * (0.9 + (i % 7) * 0.09) + i * 2.9)) ** 0.7;
}

export class Fireflies {
  readonly placements: readonly Placement[];
  readonly #garden: Quad;
  readonly #flies: readonly { readonly home: Home; readonly fly: Fly }[];
  #batch: { readonly kit: KitBatch; readonly first: number } | null = null;
  #isOut = true;

  constructor(garden: Quad, tallGrass: readonly Disc[], y: number) {
    this.#garden = garden;
    this.#flies = Array.from({ length: FLIES }, (_, i) => ({ home: { ...tallGrass[Math.floor((i / FLIES) * tallGrass.length)]!, y }, fly: { asset: "firefly", x: 0, y: -4, z: 0, rotY: 0, scale: 1, isShadowless: true } }));
    this.placements = this.#flies.map(({ fly }) => fly);
  }

  attach(kit: KitBatch, first: number): void {
    this.#batch = { kit, first };
    this.#isOut = true;
  }

  live(night: number, eye: { readonly x: number; readonly z: number }): void {
    if (!this.#batch) return;
    const { kit, first } = this.#batch;
    const seconds = Date.now() / 1000;
    const isInSight = inQuad(this.#garden, eye.x, eye.z, SEEN_FROM);
    const out = isInSight ? Math.min(1, Math.max(0, (night - COME_OUT) / (ALL_OUT - COME_OUT))) * this.#flies.length : 0;
    if (out === 0 && !this.#isOut) return;
    this.#isOut = out > 0;
    for (const [i, { home, fly }] of this.#flies.entries()) {
      kit.setVisible(first + i, i < out);
      if (i >= out) continue;
      flyAt(home, i, seconds, fly);
      kit.move(first + i, fly);
    }
  }
}
