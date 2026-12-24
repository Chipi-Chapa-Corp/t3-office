import type { Vec } from "../../world/sculptor.ts";
import { seeded } from "../../world/random.ts";
import { DISH_SCALE } from "../kitchen/ingredients.ts";
import type { Piece } from "../venue.ts";
import { type DISHES, SURFACE } from "./bowl.ts";

const FINE: Vec = [DISH_SCALE, DISH_SCALE, DISH_SCALE];
const GOLDEN = 2.39996;
const TRAY_FLOOR = 0.17;

interface Lump {
  readonly asset: keyof typeof DISHES | "noodle_nest";
  readonly at: Vec;
  readonly turn: Vec;
  readonly tint?: number;
}

export interface Ground {
  readonly across: number;
  readonly deep: number;
  readonly up: number;
  readonly turn: number;
}

const lump = (asset: Lump["asset"], at: Vec, turn: Vec = [0, 0, 0], tint?: number): Lump => ({ asset, at, turn, ...(tint === undefined ? {} : { tint }) });

export function lay(lumps: readonly Lump[], { across, deep, up, turn }: Ground): Piece[] {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return lumps.map(({ at: [x, y, z], turn: [pitch, roll, yaw], ...rest }) => ({
    ...rest,
    at: [across + (x * cos - y * sin) * DISH_SCALE, up + z * DISH_SCALE, -deep - (x * sin + y * cos) * DISH_SCALE],
    turn: turn + yaw,
    pitch,
    roll: -roll,
    scale: FINE,
  }));
}

export const BROTHS = { shoyu: 0xa84f1a, miso: 0xdb7f26, tonkotsu: 0xf2dcb4 } as const;
export const FILLINGS = {
  noodles: [lump("noodles", [0, 0, 0])],
  pork: [lump("pork_slice", [-0.24, 0.08, SURFACE + 0.045], [0.2, -0.34, 0.5]), lump("pork_slice", [-0.13, 0.19, SURFACE + 0.062], [0.34, -0.2, 1.9]), lump("pork_slice", [0.03, 0.235, SURFACE + 0.07], [0.42, -0.02, 3.1])],
  egg: [lump("egg_half", [-0.23, -0.17, SURFACE + 0.075], [0.18, -0.2, 0.7]), lump("egg_half", [-0.07, -0.265, SURFACE + 0.07], [0.3, 0.02, -0.25])],
  seaweed: [lump("seaweed_sheet", [0.17, 0.31, SURFACE - 0.06], [-0.3, 0.06, -0.42]), lump("seaweed_sheet", [0.27, 0.23, SURFACE - 0.06], [-0.36, 0.14, -0.72]), lump("seaweed_sheet", [0.345, 0.13, SURFACE - 0.06], [-0.42, 0.18, -1.02])],
  naruto: [lump("fish_cake", [0.27, -0.03, SURFACE + 0.045], [0.12, 0.42, 0.3]), lump("fish_cake", [0.24, -0.16, SURFACE + 0.05], [0.42, 0.3, 1.1])],
  bamboo: [0, 1, 2, 3, 4, 5].map((i) => lump("bamboo_shoot", [0.12 + i * 0.012, 0.03 + i * 0.022, SURFACE + 0.046 + i * 0.013], [0.1 * (i % 2), 0.1 - i * 0.03, 0.75 + (((i * 3) % 5) - 2) * 0.1])),
  scallions: [lump("scallion_pinch", [-0.02, -0.01, SURFACE + 0.085]), lump("scallion_pinch", [0.05, 0.05, SURFACE + 0.075], [0, 0, 2])],
  corn: [lump("corn_pinch", [0.03, -0.25, SURFACE + 0.04]), lump("corn_pinch", [0.16, -0.23, SURFACE + 0.04], [0, 0, 1.4]), lump("corn_pinch", [0.1, -0.3, SURFACE + 0.05], [0, 0, 3])],
  butter: [lump("butter", [-0.2, -0.17, SURFACE + 0.03], [0.1, -0.06, 0.3])],
  chili: [lump("chili_threads", [0, 0, SURFACE + 0.11])],
} as const satisfies Readonly<Record<string, readonly Lump[]>>;
export type Broth = keyof typeof BROTHS;
export type Filling = keyof typeof FILLINGS;

export function serve(bowl: number, broth: Broth | null, fillings: readonly Filling[]): readonly Lump[] {
  return [lump("bowl", [0, 0, 0], [0, 0, 0], bowl), ...(broth ? [lump("broth", [0, 0, 0], [0, 0, 0], BROTHS[broth])] : []), ...fillings.flatMap((filling) => FILLINGS[filling])];
}

const heap = (asset: Lump["asset"], count: number, spread: Vec, seed: number): Lump[] => {
  const random = seeded(seed);
  return Array.from({ length: count }, (_, i) => {
    const [turn, away] = [i * GOLDEN, Math.sqrt((i + 0.4) / count)];
    const [x, y] = [Math.cos(turn) * away * spread[0], Math.sin(turn) * away * spread[1]];
    return lump(asset, [x, y, TRAY_FLOOR + 0.03 + spread[2] * (1 - away * away)], [(random() - 0.5) * 0.3, (random() - 0.5) * 0.3, random() * 6]);
  });
};

const rows = (asset: Lump["asset"], [columns, lines]: readonly [number, number], [stepX, stepY]: readonly [number, number], turn: Vec, spin: number): Lump[] =>
  Array.from({ length: columns * lines }, (_, i) => {
    const [column, line] = [i % columns, Math.floor(i / columns)];
    return lump(asset, [(column - (columns - 1) / 2) * stepX, (line - (lines - 1) / 2) * stepY, TRAY_FLOOR + 0.1 + (column % 2) * 0.012], [turn[0], turn[1], turn[2] + i * spin]);
  });

export const TRAYS: readonly (readonly Lump[])[] = [
  heap("scallion_pinch", 11, [0.29, 0.22, 0.13], 11),
  rows("egg_half", [3, 3], [0.262, 0.21], [0.06, -0.05, 0], 0.21),
  rows("pork_slice", [4, 2], [0.14, 0.27], [0.08, -0.34, 0.4], 1.3),
  rows("fish_cake", [4, 3], [0.17, 0.2], [0.34, 0, 0], 0.9),
  heap("corn_pinch", 11, [0.29, 0.22, 0.12], 12),
  heap("bamboo_shoot", 24, [0.17, 0.2, 0.12], 13).map(({ turn: [pitch, roll, yaw], ...rest }) => ({ ...rest, turn: [pitch, roll, yaw * 0.12 - 0.3] as const })),
  Array.from({ length: 7 }, (_, i) => [-1, 1].map((side) => lump("seaweed_sheet", [side * 0.17, 0.22 - i * 0.075, 0.1], [-0.16 - (i % 3) * 0.05, 0, (i % 2) * 0.1]))).flat(),
].map((lumps) => [lump("tray", [0, 0, 0]), ...lumps]);

export const HOUSE_BOWLS = [
  serve(0x23365c, "shoyu", ["noodles", "pork", "egg", "seaweed", "naruto", "bamboo", "scallions"]),
  serve(0xb23a2a, "miso", ["noodles", "pork", "corn", "butter", "seaweed", "scallions"]),
  serve(0x26262a, "tonkotsu", ["noodles", "egg", "pork", "seaweed", "chili"]),
] as const;
