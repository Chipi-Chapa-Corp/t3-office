import type { Building, HouseStyle } from "./plan.ts";

export const HOUSE_DEPTH = 6.6;
export const CIVIC_DEPTH = 8;
export const SIGNS = ["CINEMA", "BAKERY", "BOOKS", "RAMEN", "CAFÉ", "RECORDS", "FLOWERS", "PIZZA", "HOTEL", "DELI", "BARBER", "TEA HOUSE", "TOYS", "PHARMACY", "GELATO", "GUITARS", "BICYCLES", "ARCADE", "ANTIQUES"] as const;
export const FILM_TITLE = "MOON CAT";
export const BOARDS = [...SIGNS, FILM_TITLE] as const;
const BRICKS = [0xa8674f, 0xb98767, 0x8d5f52, 0xc39a7a, 0x9c7a68] as const;
const STONES = [0xcfc5b3, 0xbfb6a6] as const;
const GLASSES = [0x8d9aa8, 0xa8adb0, 0x7c8b98] as const;
type Range = readonly [number, number];
type Shell = Pick<Building, "wall" | "roof"> & { readonly colors: readonly number[]; readonly width: Range; readonly floors: Range };
const HOUSES: Readonly<Record<HouseStyle, readonly Shell[]>> = {
  terrace: [
    { wall: "brick", roof: "gable", colors: BRICKS, width: [5, 6.4], floors: [2, 3] },
    { wall: "stucco", roof: "flat", colors: [0xe3d3b4, 0xc9d3c6, 0xdfb9a2], width: [5.6, 7.4], floors: [3, 4] },
    { wall: "brick", roof: "mansard", colors: BRICKS, width: [5.6, 7.4], floors: [3, 4] },
  ],
  boulevard: [{ wall: "stone", roof: "mansard", colors: [0xd8d0c4, 0xcbc3b6, 0xddd5c9], width: [7, 8.7], floors: [4, 5] }],
  canal: [
    { wall: "brick", roof: "step", colors: [0x8c4a3a, 0x6f4036, 0x9a5b42], width: [4.8, 5.8], floors: [3, 4] },
    { wall: "brick", roof: "bell", colors: [0x7a4438, 0x4f4a48, 0xa06848], width: [4.8, 5.6], floors: [3, 4] },
  ],
  painted: [{ wall: "clapboard", roof: "gable", colors: [0x8fb0ba, 0xd9a7a0, 0xa9b98d, 0xe0c27a, 0x9d93b8], width: [5.4, 6.6], floors: [3, 4] }],
  deco: [{ wall: "stucco", roof: "crown", colors: [0xe9c9b4, 0xbfd6cc, 0xefe0bf, 0xc9d4e0], width: [6.6, 8.4], floors: [3, 4] }],
  loft: [{ wall: "brick", roof: "flat", colors: [0x8d5545, 0x74493f, 0xa3694f], width: [7.2, 8.7], floors: [3, 5] }],
  timber: [{ wall: "stucco", roof: "gable", colors: [0xeadfc6, 0xe3cfa6, 0xd9b48f], width: [5, 6.4], floors: [2, 3] }],
};

export type Trade = Exclude<(typeof SIGNS)[number], "CINEMA">;
export type Plot = HouseStyle | `${HouseStyle}:${Trade}` | "civic" | "cinema" | "tower" | "far" | "gap";
export type Design = Omit<Building, "x" | "z" | "rotY">;

export function designPlot(plot: Exclude<Plot, "gap">, rnd: () => number): Design {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
  const seed = 1 + Math.floor(rnd() * 99991);
  if (plot === "civic" || plot === "cinema" || plot === "tower" || plot === "far") {
    const roll = rnd();
    const wall = roll < 0.5 ? "curtain" : roll < 0.75 ? "stone" : "brick";
    const plain = { kind: plot, style: "deco", seed, wall, color: pick({ brick: BRICKS, stone: STONES, curtain: GLASSES }[wall]), roof: "flat", sign: -1 } as const;
    if (plot === "civic") return { ...plain, w: 12, d: CIVIC_DEPTH, floors: 3, wall: "stone", color: STONES[0] };
    if (plot === "cinema") return { ...plain, w: 9.6, d: 8, floors: 3, wall: "stucco", color: 0xd8cbb3, sign: SIGNS.indexOf("CINEMA") };
    if (plot === "tower") return { ...plain, w: 8 + rnd() * 2, d: 8 + rnd(), floors: 6 + Math.floor(rnd() * 5) };
    return { ...plain, w: 8 + rnd() * 5, d: 8, floors: 9 + Math.floor(rnd() * 11) };
  }
  const [style, trade] = plot.split(":") as [HouseStyle, Trade | undefined];
  const { colors, width, floors, ...shell } = pick(HOUSES[style]);
  return {
    ...shell,
    kind: "shop",
    style,
    seed,
    color: pick(colors),
    w: width[0] + rnd() * (width[1] - width[0]),
    d: HOUSE_DEPTH,
    floors: floors[0] + Math.round(rnd() * (floors[1] - floors[0])),
    sign: trade ? SIGNS.indexOf(trade) : -1,
  };
}
