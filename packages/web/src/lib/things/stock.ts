import type { Placement } from "../world/plan.ts";
import type { Vec } from "../world/sculptor.ts";
import type { ThingHome } from "./thing.ts";

interface Good {
  readonly kind: string;
  readonly at: Vec;
  readonly rotY?: number;
}

const ON_FRUIT = 0.976;
const ON_CRAFTS = 1.034;
const FRONT_ROW = 0.25;
const BLANKET = 0.04;
const crate = (i: number) => -1 + i * 0.4;

const STOCK: Readonly<Record<string, readonly Good[]>> = {
  stall_fruit: [0, 1, 2, 3, 4, 5].map((i) => ({ kind: "apple", at: [crate(i), ON_FRUIT, FRONT_ROW], rotY: i * 1.7 })),
  stall_craft: [
    ...[0, 2, 4].map((i): Good => ({ kind: "book", at: [crate(i) + 0.085, ON_CRAFTS, FRONT_ROW], rotY: (i - 2) * 0.12 })),
    ...[1, 3].map((i): Good => ({ kind: "straw_hat", at: [crate(i), ON_CRAFTS, FRONT_ROW + 0.02] })),
  ],
  hoop: [{ kind: "ball", at: [1.1, 0, 1.4] }],
  book_box: [
    { kind: "book", at: [-0.12, 1.29, 0.02], rotY: 0.12 },
    { kind: "book", at: [0.12, 1.29, 0.02], rotY: -0.2 },
    { kind: "book", at: [0, 1.33, 0.02], rotY: 1.5 },
  ],
  boule_rack: [
    ...[0, 1, 2, 3, 4, 5].map((i): Good => ({ kind: "boule", at: [-0.32 + (i % 3) * 0.15, 0.44, i < 3 ? 0.08 : -0.08] })),
    { kind: "jack", at: [0.3, 0.03, 5.4] },
  ],
  duck_feed: [
    { kind: "bread", at: [-0.02, 1.05, 0.07], rotY: 0.15 },
    { kind: "bread", at: [0.02, 1.05, -0.07], rotY: -0.1 },
  ],
  vegetable_bed: [0, 1, 2].flatMap((i) => [-1, 1].map((side): Good => ({ kind: "tomato", at: [0.39 + i * 0.3, 0.5 + ((i + side) % 2) * 0.2, side * 0.24] }))),
  picnic_blanket: [
    { kind: "ball", at: [1.4, 0, 0.5] },
    { kind: "book", at: [0.72, BLANKET, 0.5], rotY: 0.5 },
    { kind: "apple", at: [0.34, BLANKET, 0.62] },
  ],
};

export function stockOn(placements: readonly Placement[]): ThingHome[] {
  const seen = new Map<string, number>();
  return placements.flatMap(({ asset, x, y, z, rotY }) => {
    const goods = STOCK[asset];
    if (!goods) return [];
    const nth = (seen.get(asset) ?? 0) + 1;
    seen.set(asset, nth);
    const [sin, cos] = [Math.sin(rotY), Math.cos(rotY)];
    return goods.map(({ kind, at: [side, up, ahead], rotY: turn = 0 }, i) => ({
      id: `${kind}:${asset}-${nth}-${i + 1}`,
      x: x + side * cos + ahead * sin,
      y: y + up,
      z: z - side * sin + ahead * cos,
      rotY: rotY + turn,
    }));
  });
}
