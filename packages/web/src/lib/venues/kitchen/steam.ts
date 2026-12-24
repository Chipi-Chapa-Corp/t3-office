import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Piece } from "../venue.ts";

const TAU = Math.PI * 2;
const GOLDEN = 0.618034;
const RISES_FOR = 3.4;
const SIDES = 5;
const WISP = { height: 0.3, thickness: 0.017, bend: 0.036 } as const;

export interface Source {
  readonly at: Vec;
  readonly size: number;
  readonly reach: number;
}

export type Wisp = `steam${number}`;

export const wisp = (): Carver => {
  const a = new Carver(1501, 0);
  const rings = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    const radius = WISP.thickness * Math.sin(Math.PI * (0.04 + t * 0.95)) ** 0.8;
    const [x, y] = [Math.sin(t * 5.2) * WISP.bend * (0.4 + t), Math.sin(t * 3.4 + 1) * WISP.bend * 0.4];
    return Array.from({ length: SIDES + 1 }, (__, k): Vec => [x + Math.cos((k / SIDES) * TAU) * radius, y + Math.sin((k / SIDES) * TAU) * radius, t * WISP.height]);
  });
  a.sheet(rings, [0, 0, WISP.height / 2], () => ({ color: 0xfffaf0 }), 90);
  return a;
};

export function steam(sources: readonly Source[], clock: number): (readonly [Wisp, Piece])[] {
  return sources.map(({ at: [across, up, out], size, reach }, i) => {
    const age = clock / RISES_FOR + i * GOLDEN;
    const [turn, risen] = [Math.floor(age) * 2.4 + i, age % 1];
    const grown = size * Math.sin(Math.PI * risen) ** 0.7;
    return [
      `steam${i}`,
      {
        asset: "wisp",
        at: [across + Math.cos(turn) * reach * (1 - risen * 0.5), up + risen * size * 0.5, out + Math.sin(turn) * reach * (1 - risen * 0.5)],
        turn: turn + risen * 1.6,
        scale: [grown, grown * (0.7 + risen * 0.6), grown],
      },
    ];
  });
}
