import { DISH_SCALE, SMALL } from "../kitchen/ingredients.ts";
import type { Piece } from "../venue.ts";
import { LOG } from "./wood.ts";

const BARK = [0x8a6446, 0x77553c, 0x9a7250] as const;
const RIPE = [0xd63a22, 0xea5a30, 0xc8301e] as const;
export const HEAPS = [null, { asset: "mozzarella_ball", count: 14 }, { asset: "salami_round", count: 16 }, { asset: "mushroom_cut", count: 16 }, { asset: "olive_ring", count: 32 }] as const;

export const stand = (asset: string, across: number, deep: number, up = 0, turn = 0, finish: Pick<Piece, "tint" | "pitch" | "roll" | "scale"> = {}): Piece => ({ asset, at: [across, up, -deep], turn, ...finish });

export const on = ({ at: [across, up, out], turn = 0 }: Piece, asset: string, x: number, deep: number, rise: number, finish: Pick<Piece, "tint" | "pitch" | "roll" | "scale" | "turn">): Piece => ({
  asset,
  at: [across + x * Math.cos(turn) - deep * Math.sin(turn), up + rise, out - x * Math.sin(turn) - deep * Math.cos(turn)],
  ...finish,
});

interface Pile {
  readonly lines: number;
  readonly step: number;
  readonly rise: number;
  readonly length: number;
}

export function pile(across: number, deep: number, up: number, { lines, step, rise, length }: Pile): Piece[] {
  const thick = step / 2 / LOG.radius;
  return Array.from({ length: lines }, (_, line) => Array.from({ length: 6 - (line % 2) }, (__, i) => {
    const which = line * 6 + i;
    return stand("log", across + (i - 2.5 + (line % 2) / 2) * step, deep + ((which * 5) % 7) * 0.007, up + line * rise, 0, { roll: which * 2.3, tint: BARK[(which * 2 + line) % 3]!, scale: [thick * (0.92 + ((which * 3) % 5) * 0.02), thick * (0.92 + ((which * 3) % 5) * 0.02), length / LOG.length] });
  })).flat();
}

export const crateful = (crate: Piece): Piece[] => [
  crate,
  ...Array.from({ length: 28 }, (_, i) => {
    const size = 0.92 + ((i * 5) % 7) * 0.024;
    return on(crate, "tomato", -0.215 + (i % 7) * 0.072, -0.12 + Math.floor(i / 7) * 0.079, 0.112 + ((i * 3) % 4) * 0.007, { turn: i * 1.7, tint: RIPE[(i * 4) % 3]!, scale: [size, size, size] });
  }),
];

export const fillTub = (tub: Piece, heap: (typeof HEAPS)[number]): Piece[] => [
  tub,
  ...(heap === null ? [{ ...tub, asset: "tub_sauce" }] : Array.from({ length: heap.count }, (_, i) => {
    const [around, away] = [i * 2.4, Math.sqrt((i + 0.4) / heap.count) * 0.3];
    const rise = 0.36 - away * 0.35 + ((i * 5) % 7) * 0.007;
    return on(tub, heap.asset, Math.cos(around) * away * DISH_SCALE, Math.sin(around) * away * DISH_SCALE, rise * DISH_SCALE, { turn: i * 1.9, pitch: (((i * 3) % 7) - 3) * 0.13, roll: (((i * 5) % 7) - 3) * 0.13, scale: SMALL });
  })),
];
