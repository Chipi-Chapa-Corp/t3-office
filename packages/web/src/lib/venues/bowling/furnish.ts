import { LANE } from "@t3-office/protocol/bowling";
import type { Vec } from "../../world/sculptor.ts";
import type { Piece } from "../venue.ts";
import { AISLE, FOUL_LINE, HALL, LANES, MASK, PAIRS, RIBS, STEPS } from "./hall.ts";
import { TONE } from "./palette.ts";
import { RETURN } from "./loungeModels.ts";
import { BOARD } from "./roomModels.ts";

const SHOE_TONES = [TONE.coral, TONE.navy, TONE.mustard, TONE.teal] as const;
const SOFA_TONES = [TONE.coral, TONE.teal] as const;
export const BALL_TONES = [TONE.mustard, TONE.teal, 0x7a2f4b] as const;
export const RACK_OUT = FOUL_LINE + 1.1 + RETURN.length / 2;
const NEON_OFF = 0.13;
const LOUNGE = HALL.gallery - 0.62;
const TABLE_ASIDE = 1.02;
const BOARD_OUT = FOUL_LINE - 4.6;

export function furnishHall(): readonly Piece[] {
  const { halfWidth: w, drop, front, gallery, height } = HALL;
  const railX = (STEPS.from + STEPS.width + w) / 2;
  const shoeX = 1.9;
  const kept = (across: number, out: number): Vec => [across, drop, out];
  return [
    ...LANES.map((across): Piece => ({ asset: "lane", at: [across, 0, FOUL_LINE] })),
    ...[AISLE, ...LANES.map((across) => across + LANE.halfReach + 0.15)].flatMap((across): Piece[] => [
      { asset: "capping", at: [across, 0, FOUL_LINE] },
      { asset: "kickback", at: [across, 0, FOUL_LINE] },
    ]),
    ...PAIRS.flatMap((across, i): Piece[] => [
      { asset: "approach", at: [across, 0.006, FOUL_LINE] },
      { asset: "ball_return", at: [across, 0, RACK_OUT] },
      { asset: "sofa", at: [across + 0.1, 0, LOUNGE], turn: Math.PI, tint: SOFA_TONES[i] },
      { asset: "score_table", at: [across + TABLE_ASIDE, 0, LOUNGE - 0.95] },
      { asset: "soda", at: [across + TABLE_ASIDE - 0.15, 0.74, LOUNGE - 0.88], turn: 0.6, tint: TONE.coral },
      { asset: "soda", at: [across + TABLE_ASIDE + 0.15, 0.74, LOUNGE - 1.05], turn: 2.1, tint: TONE.mustard },
      { asset: "scoreboard", at: [across, BOARD.up, BOARD_OUT] },
      { asset: "pendant", at: [across + TABLE_ASIDE, height - 0.05, LOUNGE - 0.45] },
    ]),
    { asset: "mask", at: [(LANES[0]! + LANES[3]!) / 2, MASK.foot, MASK.out] },
    { asset: "stairs", at: [STEPS.from + STEPS.width / 2, 0, gallery] },
    { asset: "railing", at: [railX, drop, gallery + 0.12] },
    { asset: "shoe_wall", at: kept(w - 0.2, front - 1.75), turn: -Math.PI / 2 },
    { asset: "shoe_counter", at: kept(w - 1.25, front - 1.75), turn: -Math.PI / 2 },
    { asset: "soda_bar", at: kept(shoeX - 2.15, front - 0.62), turn: Math.PI },
    ...Array.from({ length: 48 }, (_, i): Piece[] => {
      const [column, row] = [i % 8, Math.floor(i / 8)];
      if ((column * 5 + row * 3) % 7 === 0) return [];
      return [{ asset: "shoes", at: [w - 0.22, drop + 0.712 + row * 0.235, front - 1.75 + (column - 3.5) * 0.3], turn: -Math.PI / 2, tint: SHOE_TONES[(column + row * 3) % 4] }];
    }).flat(),
    ...PAIRS.flatMap((across, pair) => [0, 1].map((i): Piece => ({ asset: "shoes", at: [across + 0.5, 0.012, RACK_OUT + 0.3 + i * 0.32], turn: 2.8 - i * 0.5, tint: SHOE_TONES[pair * 2 + i] }))),
    ...RIBS.slice(0, -1).flatMap((out, bay) =>
      [-1, 1].flatMap((side): Piece[] => {
        const [wall, turn, middle] = [side * (w - 0.02), (-side * Math.PI) / 2, out - 1.025];
        const hasNeon = bay >= 2 && bay < 6;
        const photos = hasNeon ? [[-0.72, 2.32], [0.72, 1.62]] as const : bay > 5 ? [[-0.45, 1.75], [0.12, 1.95], [0.62, 1.62]] as const : [];
        return [
          { asset: "pennants", at: [wall, 3.05, middle], turn },
          ...photos.map(([aside, up], i): Piece => ({ asset: (bay + i) % 2 ? "league_photo" : "champion_photo", at: [wall, up, middle + aside], turn })),
        ];
      }),
    ),
    ...RIBS.slice(2, 6).flatMap((out, i) =>
      [-1, 1].flatMap((side): Piece[] => {
        const spot: Pick<Piece, "at" | "turn"> = { at: [side * (w - NEON_OFF), 1.95, out - 1.02], turn: (-side * Math.PI) / 2 };
        return [{ asset: "neon_disc", ...spot }, { asset: (i % 2 === 1) === side < 0 ? "neon_star" : "neon_pin", ...spot }];
      }),
    ),
    { asset: "trophies", at: [-w + 0.14, 2.05, (RIBS[0]! + RIBS[1]!) / 2], turn: Math.PI / 2 },
    { asset: "clock", at: [-w + 0.02, 2.5, (RIBS[1]! + RIBS[2]!) / 2], turn: Math.PI / 2 },
  ];
}

export const RIB_PIECES: readonly Piece[] = RIBS.map((out) => ({ asset: "rib", at: [0, 0, out] }));
export const SCREENS: readonly Vec[] = PAIRS.map((across) => [across, BOARD.up, BOARD_OUT + 0.016]);
