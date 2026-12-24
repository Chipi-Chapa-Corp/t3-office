import type { Piece } from "../../venues/venue.ts";
import type { Vec } from "../../world/sculptor.ts";
import { ROOM } from "./sizes.ts";

export type Thing = "table" | "chair_a" | "chair_b" | "chair_c" | "candle" | "flame" | "boiler" | "boiler_eye" | "pipe" | "shelf" | "jam_a" | "jam_b" | "jam_c" | "jam_d" | "jam_e" | "jam_f" | "calendar" | "clock" | "hand" | "mop" | "sign" | "photo" | "visitor" | "cupboard";
export type Furniture = Readonly<Record<Thing, Piece | null>>;

const { halfWidth, halfDepth, height } = ROOM;
const LEFT = -Math.PI / 2;
const RIGHT = Math.PI / 2;
const BACK = Math.PI;
const JARS = ["jam_a", "jam_b", "jam_c", "jam_d", "jam_e", "jam_f"] as const;
const [SHELF_X, SHELF_Z] = [halfWidth - 0.2, 0.75];
const jarAt = (i: number): Vec => [SHELF_X - 0.02, i < 3 ? 0.98 : 1.4, SHELF_Z - 0.42 + (i % 3) * 0.42];
const RASPBERRY = 0xa8283a;

export const USUAL: Furniture = {
  table: { asset: "crate_table", at: [-0.5, 0, 0.1], turn: 0.08 },
  chair_a: { asset: "chair", at: [-1.35, 0, 0.2], turn: RIGHT + 0.1 },
  chair_b: { asset: "chair", at: [0.32, 0, 0.35], turn: LEFT - 0.2 },
  chair_c: { asset: "chair", at: [-0.4, 0, 1.08], turn: BACK - 0.1 },
  candle: { asset: "candle", at: [-0.5, 0.74, 0.1] },
  flame: { asset: "flame", at: [-0.5, 0.955, 0.1] },
  boiler: { asset: "boiler", at: [-halfWidth + 0.5, 0, -1.35], turn: RIGHT },
  boiler_eye: { asset: "ember", at: [-halfWidth + 0.93, 0.52, -1.35], turn: RIGHT },
  pipe: { asset: "pipe", at: [-halfWidth + 0.5, 1.62, -1.35] },
  shelf: { asset: "jam_shelf", at: [SHELF_X, 0, SHELF_Z], turn: LEFT },
  ...(Object.fromEntries(JARS.map((jar, i) => [jar, { asset: "jam", at: jarAt(i), turn: LEFT, tint: RASPBERRY }])) as Record<(typeof JARS)[number], Piece>),
  calendar: { asset: "calendar", at: [1.55, 1.55, -halfDepth + 0.03] },
  clock: { asset: "clock", at: [-1.75, 1.82, halfDepth - 0.04], turn: BACK },
  hand: { asset: "clock_hand", at: [-1.75, 1.82, halfDepth - 0.075], turn: BACK },
  mop: { asset: "mop", at: [halfWidth - 0.28, 0, -1.8], turn: -0.5 },
  sign: { asset: "sign", at: [-1.62, 1.62, -halfDepth + 0.03] },
  photo: { asset: "photo", at: [-halfWidth + 0.03, 1.5, 0.85], turn: RIGHT },
  visitor: null,
  cupboard: null,
};

export const FIRST_ROOM: Partial<Furniture> = { sign: null, cupboard: { asset: "cupboard", at: [0, 0, -halfDepth + 0.24] } };

export interface Glance {
  readonly clock: number;
  readonly you: Vec;
}

export type Change = (usual: Furniture, glance: Glance) => Partial<Furniture>;

const moved = (piece: Piece | null, change: Partial<Piece>): Piece => ({ ...piece!, ...change });
const facing = (from: Vec, to: Vec): number => Math.atan2(to[0] - from[0], to[2] - from[2]);

export const ODDITIES = {
  chairs_above: (usual) => ({
    chair_a: moved(usual.chair_a, { at: [-1.35, height, 0.2], roll: Math.PI }),
    chair_b: moved(usual.chair_b, { at: [0.32, height, 0.35], roll: Math.PI }),
    chair_c: moved(usual.chair_c, { at: [-0.4, height, 1.08], roll: Math.PI }),
  }),
  no_boiler: () => ({ boiler: null, boiler_eye: null }),
  boiler_looks: (usual, { you }) => ({ boiler_eye: moved(usual.boiler_eye, { asset: "eye", turn: facing(usual.boiler_eye!.at, you) }) }),
  one_jar_glows: (usual) => ({ jam_e: moved(usual.jam_e, { asset: "jam_lit" }) }),
  jam_is_gone: () => Object.fromEntries(JARS.map((jar) => [jar, null])),
  green_jam: (usual) => ({ jam_b: moved(usual.jam_b, { tint: 0x4f9a3c }) }),
  two_mops: (usual) => ({ visitor: moved(usual.mop, { at: [halfWidth - 0.72, 0, -1.92], turn: 0.3 }) }),
  no_mop: () => ({ mop: null }),
  calendar_turned: (usual) => ({ calendar: moved(usual.calendar, { roll: Math.PI }) }),
  sign_lies: (usual) => ({ sign: moved(usual.sign, { asset: "sign_wrong" }) }),
  clock_runs_back: (usual, { clock }) => ({ hand: moved(usual.hand, { roll: clock * 1.4 }) }),
  chairs_watch: (usual, { you }) =>
    Object.fromEntries((["chair_a", "chair_b", "chair_c"] as const).map((chair) => [chair, moved(usual[chair], { turn: facing(usual[chair]!.at, you) })])),
  one_chair_less: () => ({ chair_c: null }),
  tiny_table: (usual) => ({
    table: moved(usual.table, { scale: [0.4, 0.4, 0.4] }),
    candle: moved(usual.candle, { at: [-0.5, 0.296, 0.1] }),
    flame: moved(usual.flame, { at: [-0.5, 0.511, 0.1] }),
  }),
  flame_below: (usual) => ({ candle: moved(usual.candle, { at: [-0.5, height, 0.1], roll: Math.PI }), flame: moved(usual.flame, { at: [-0.5, height - 0.215, 0.1], roll: Math.PI }) }),
  photo_empty: (usual) => ({ photo: moved(usual.photo, { asset: "photo_empty" }) }),
  somebody_typed: () => ({ visitor: { asset: "typewriter", at: [-0.18, 0.74, 0.12], turn: 0.2 } }),
} satisfies Record<string, Change>;

export type Oddity = keyof typeof ODDITIES;
export const ALL_ODDITIES = Object.keys(ODDITIES) as Oddity[];
export const OBVIOUS: readonly Oddity[] = ["chairs_above", "tiny_table", "flame_below"];

const HAND_USUAL: Change = (usual, { clock }) => ({ hand: moved(usual.hand, { roll: -Math.floor(clock) * (Math.PI / 30) }) });

export function furnish(oddity: Oddity | null, glance: Glance): Furniture {
  const usual = { ...USUAL, ...HAND_USUAL(USUAL, glance) };
  return oddity ? { ...usual, ...ODDITIES[oddity](usual, glance) } : usual;
}
