import type { Address, Building, HallKind, HouseStyle } from "./plan.ts";

export const HOUSE_DEPTH = 6.6;
const BACKDROP_DEPTH = 9;
export const SIGNS = ["CINEMA", "BAKERY", "BOOKS", "RAMEN", "CAFÉ", "RECORDS", "FLOWERS", "PIZZA", "HOTEL", "DELI", "BARBER", "TEA HOUSE", "TOYS", "PHARMACY", "GELATO", "GUITARS", "BICYCLES", "ARCADE", "ANTIQUES", "BOWLING", "CAR RENTAL", "POTTERY", "THE LANTERN", "PETS", "LAUNDRY"] as const;
export const FILM_TITLE = "MOON CAT";
export const CENTRE_NAME = "THE LANTERN";
export const MARKET_NAME = "MARKET HALL";
const GATES = ["WEST GATE", "OLD TOWN", "SOUTH END"] as const;
export type Gate = (typeof GATES)[number];
export const BOARDS = [...SIGNS, FILM_TITLE, MARKET_NAME, ...GATES] as const;
const BRICKS = [0xa8674f, 0xb98767, 0x8d5f52, 0xc39a7a, 0x9c7a68] as const;
const STONES = [0xcfc5b3, 0xbfb6a6] as const;
const PLASTERS = [0xd8cbb3, 0xe3d3b4] as const;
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
const BACKDROPS: readonly Shell[] = [
  { wall: "stucco", roof: "gable", colors: [0xe3d3b4, 0xdfb9a2, 0xc9d3c6, 0xe8dcc0, 0xd9a98c], width: [7, 11], floors: [3, 5] },
  { wall: "brick", roof: "gable", colors: BRICKS, width: [7, 10], floors: [3, 5] },
  { wall: "brick", roof: "step", colors: BRICKS, width: [6.4, 8], floors: [3, 4] },
  { wall: "stone", roof: "mansard", colors: STONES, width: [8, 12], floors: [4, 5] },
];

export type Trade = Exclude<(typeof SIGNS)[number], "CINEMA">;
const HALL_SIZES = { BOWLING: { w: 10, d: 26 }, POTTERY: { w: 8.4, d: 9.6 }, "THE LANTERN": { w: 40, d: 30 } } as const satisfies Partial<Record<Trade, Pick<Building, "w" | "d">>>;
type LargeTrade = keyof typeof HALL_SIZES;
const HALLS_IN_HOUSES: ReadonlySet<Trade> = new Set(["PETS", "RECORDS"]);
export type Plot = HouseStyle | `${HouseStyle}:${Trade}` | `hall:${LargeTrade}` | "civic" | "cinema" | "backdrop" | Address | "gap" | "cellar";
export type Design = Omit<Building, "x" | "z" | "rotY">;

export const OPEN_HOUSES: Readonly<Record<Address, Design>> = {
  second_hand: { kind: "shop", style: "timber", wall: "stucco", roof: "gable", color: 0xe8dcc0, w: 10, d: 13, floors: 3, seed: 4243, sign: SIGNS.indexOf("ANTIQUES"), address: "second_hand" },
  south_street_63: { kind: "shop", style: "terrace", wall: "brick", roof: "mansard", color: BRICKS[0], w: 7.3, d: HOUSE_DEPTH, floors: 3, seed: 95094, sign: -1, address: "south_street_63" },
};

export const LARGE_HOUSES: Readonly<Record<HallKind, Pick<Building, "kind" | "wall" | "color">>> = {
  market_hall: { kind: "market_hall", wall: "brick", color: BRICKS[0] },
};

export function isAddress(plot: Plot): plot is Address {
  return plot in OPEN_HOUSES;
}

export function plotOf(style: HouseStyle, trade: Trade | null): Exclude<Plot, "gap" | "cellar"> {
  if (!trade) return style;
  return isLarge(trade) ? `hall:${trade}` : `${style}:${trade}`;
}

function isLarge(trade: Trade): trade is LargeTrade {
  return trade in HALL_SIZES;
}

function isHall(plot: Plot): plot is `hall:${LargeTrade}` {
  return plot.startsWith("hall:");
}

export function designPlot(plot: Exclude<Plot, "gap" | "cellar">, rnd: () => number): Design {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
  if (isAddress(plot)) return OPEN_HOUSES[plot];
  const seed = 1 + Math.floor(rnd() * 99991);
  if (plot === "civic" || plot === "cinema") {
    const hall = { kind: plot, style: "deco", seed, d: 7.8 + rnd() * 0.4, floors: 3, roof: "flat", address: null } as const;
    if (plot === "civic") return { ...hall, w: 12, wall: "stone", color: pick(STONES), sign: -1 };
    return { ...hall, w: 9.6, wall: "stucco", color: pick(PLASTERS), sign: SIGNS.indexOf("CINEMA") };
  }
  if (isHall(plot)) {
    const trade = plot.slice("hall:".length) as LargeTrade;
    return { ...HALL_SIZES[trade], kind: "hall", style: "deco", seed, floors: 2, wall: "stucco", roof: "flat", color: pick(PLASTERS), sign: SIGNS.indexOf(trade), address: null };
  }
  const isBackdrop = plot === "backdrop";
  const [style, trade] = isBackdrop ? (["terrace"] as const) : (plot.split(":") as [HouseStyle, Trade | undefined]);
  const { colors, width, floors, ...shell } = pick(isBackdrop ? BACKDROPS : HOUSES[style]);
  return {
    ...shell,
    kind: isBackdrop ? "backdrop" : trade && HALLS_IN_HOUSES.has(trade) ? "hall" : "shop",
    style,
    seed,
    color: pick(colors),
    w: width[0] + rnd() * (width[1] - width[0]),
    d: isBackdrop ? BACKDROP_DEPTH : HOUSE_DEPTH,
    floors: floors[0] + Math.round(rnd() * (floors[1] - floors[0])),
    sign: trade ? SIGNS.indexOf(trade) : -1,
    address: null,
  };
}
