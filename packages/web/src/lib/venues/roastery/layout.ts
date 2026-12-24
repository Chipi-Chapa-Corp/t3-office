import { on, stand } from "../kitchen/stand.ts";
import type { Piece, Room } from "../venue.ts";
import { BAR, bar, chart, DRIPPER, operatorMat, OUTLOOK, PLACES, QUARTER, ROASTER } from "./places.ts";
import { SACK } from "./store.ts";

const PLACE_TURN = -QUARTER;
const LABELS = [0x3f6148, 0xa8352b, 0x35507a] as const;
const GLAZES = [0xf1e9da, 0x9fb8ae, 0xd9a07a, 0x7d93a8, 0xe4c27a] as const;
const ROASTS = [0x8a5a34, 0x5b3421, 0x3a2318] as const;
const ORIGINS = ["sack_brasil", "sack_kenya", "sack_java"] as const;
const SMALL = [0.25, 0.25, 0.25] as const;

const layPlace = (deep: number): Piece[] => [
  stand("stool", BAR.front - 0.24, deep, 0, PLACE_TURN),
  stand("bar_mat", BAR.front + 0.25, deep - 0.06, BAR.top, PLACE_TURN),
  stand("drip_stand", BAR.front + DRIPPER.away, deep, BAR.top + 0.004, PLACE_TURN, { scale: SMALL }),
];

function wallShelf(across: number, deep: number, up: number, isLow: boolean): Piece[] {
  const board = stand("wall_shelf", across, deep, up, -QUARTER);
  const lay = (asset: string, x: number, back: number, tint: number, i: number) => on(board, asset, x, back, 0.018, { turn: -QUARTER + (((i * 5) % 7) - 3) * 0.05, tint });
  return [
    board,
    ...(isLow
      ? Array.from({ length: 10 }, (_, i) => lay("coffee_bag", -0.72 + i * 0.16, (i % 2) * 0.012, LABELS[Math.floor(i / 4) % 3]!, i))
      : [
          ...Array.from({ length: 5 }, (_, i) => lay("bean_jar", -0.7 + i * 0.16, 0, ROASTS[(i * 2) % 3]!, i)),
          ...Array.from({ length: 6 }, (_, i) => lay("house_mug", 0.14 + (i % 6) * 0.115, (i % 2) * 0.03, GLAZES[i % GLAZES.length]!, i * 3)),
        ]),
  ];
}

const behindTheBar = ({ halfWidth }: Room): Piece[] => [
  ...[2.6, 4.45].flatMap((deep, i) => [wallShelf(halfWidth - 0.13, deep, 1.24, i === 0), wallShelf(halfWidth - 0.13, deep, 1.62, i === 1)].flat()),
  stand("slate", halfWidth - 0.03, 3.52, 2.24, -QUARTER),
];

const onTheBar = (): Piece[] => {
  const lay = (asset: string, x: number, back: number, turn: number, finish: Pick<Piece, "tint" | "scale"> = {}) => on(bar, asset, x, back, BAR.top, { turn, ...finish });
  return [
    lay("till", 1.62, 0.1, QUARTER),
    lay("scale", 0.05, 0.19, QUARTER + 0.12, { scale: SMALL }),
    lay("scale", -0.88, 0.18, QUARTER - 0.1, { scale: SMALL }),
    ...[0, 1, 2].map((i) => lay("coffee_bag", -1.72 + i * 0.03, -0.13 + i * 0.13, -QUARTER + 0.3 - i * 0.2, { tint: LABELS[i]! })),
    lay("bean_jar", 0.86, 0.2, 1, { tint: ROASTS[1] }),
    lay("house_mug", 0.72, 0.16, 2.2, { tint: GLAZES[4] }),
  ];
};

function sacks(across: number, deep: number, origin: number, tiers: readonly number[]): Piece[] {
  const pallet = stand("pallet", across, deep, 0, QUARTER);
  return [
    pallet,
    ...tiers.flatMap((count, tier) => Array.from({ length: count }, (_, i) => {
      const lean = (((origin * 5 + tier * 3 + i * 7) % 5) - 2) * 0.03;
      return on(pallet, ORIGINS[(origin + (tier === 2 ? 1 : 0)) % 3]!, (i - (count - 1) / 2) * (SACK.deep + 0.015) + lean * 0.3, lean * 0.6, 0.117 + tier * (SACK.high - 0.022), { turn: QUARTER + (i + tier) % 2 * Math.PI + QUARTER + lean });
    })),
  ];
}

function packing({ halfWidth }: Room): Piece[] {
  const table = stand("packing_bench", halfWidth - 0.34, 7.5, 0, -QUARTER);
  const lay = (asset: string, x: number, back: number, up: number, turn: number, finish: Pick<Piece, "tint" | "scale"> = {}) => on(table, asset, x, back, up, { turn: turn - QUARTER, ...finish });
  return [
    table,
    lay("coffee_mill", -0.62, 0.02, 0.89, 0.15),
    ...Array.from({ length: 5 }, (_, i) => lay("coffee_bag", -0.18 + i * 0.128, 0.14 - (i % 2) * 0.02, 0.89, (i % 3 - 1) * 0.08, { tint: LABELS[1] })),
    lay("coffee_bag", 0.12, -0.13, 0.89, 0.5, { tint: LABELS[1] }),
    lay("twine", 0.3, -0.16, 0.89, 0.4, { scale: SMALL }),
    lay("scale", -0.18, -0.14, 0.89, -0.1, { scale: SMALL }),
    ...Array.from({ length: 9 }, (_, i) => lay("coffee_bag", -0.7 + i * 0.17, (i % 2) * 0.04, 0.251, (((i * 3) % 5) - 2) * 0.05, { tint: LABELS[Math.floor(i / 3)]! })),
  ];
}

const gallery = ({ halfWidth }: Room): Piece[] =>
  ["recipe_brasil", "recipe_kenya", "recipe_java", "photograph"].map((asset, i) => stand(asset, halfWidth - 0.025, 6.55 + i * 0.86 + (i === 3 ? 0.5 : 0), i === 3 ? 1.6 : 1.72, -QUARTER, { roll: [0.008, -0.012, 0.006, -0.02][i]! }));

export const furnishRoastery = (room: Room): Piece[] => [
  ROASTER,
  stand("chimney", ROASTER.at[0], -ROASTER.at[2], 0, QUARTER),
  chart,
  operatorMat,
  stand("open_sack", -3.62, 3.18, 0, 0.7),
  stand("open_sack", -3.05, 2.86, 0, 2.1, { scale: [0.94, 0.9, 0.94] }),
  stand("sack_brasil", -3.62, 5.75, 0, 0.12 + QUARTER),
  stand("sack_kenya", -3.66, 6.42, 0, QUARTER - 0.1),
  stand("sack_kenya", -3.63, 6.08, SACK.high - 0.03, QUARTER + 0.08),
  bar,
  ...PLACES.flatMap(layPlace),
  ...onTheBar(),
  ...behindTheBar(room),
  ...sacks(-3.45, 8, 0, [3, 3, 2]),
  ...sacks(-3.45, 9.7, 1, [3, 2]),
  ...sacks(-3.45, 11.4, 2, [3, 3, 1]),
  stand("platform_scale", -2.2, 9.7, 0, QUARTER),
  ...packing(room),
  ...gallery(room),
  stand("farm_bench", 0, OUTLOOK.deep - 1.75, 0),
  stand("coffee_plant", 2.35, OUTLOOK.deep - 0.42, 0, 0.4),
  stand("coffee_plant", -2.3, OUTLOOK.deep - 0.4, 0, 2.2, { scale: [0.9, 0.88, 0.9] }),
  stand("screen", 0, OUTLOOK.deep),
  stand("valley", 0, OUTLOOK.deep + 0.02),
  ...PLACES.filter((_, i) => i % 2 === 0).map((deep) => stand("lamp", BAR.front + 0.28, deep + 0.45, room.height)),
  stand("lamp", -2.2, 5.5, room.height),
  stand("lamp", 1.2, 8.6, room.height),
];
