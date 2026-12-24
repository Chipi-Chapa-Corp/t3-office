import type { Vec } from "../../world/sculptor.ts";
import { GROUNDED, pose } from "../../world/seatPoses.ts";
import { SIDES, UP } from "../../world/shopJoinery.ts";
import type { Furnishing, Piece } from "../venue.ts";
import { BULB, DEN_LIGHT } from "./backroom.ts";
import { chanceOf } from "./clockwork.ts";
import { TERMINI } from "./express.ts";
import { ON_THE_BAR } from "./hands.ts";
import { BOWL } from "./moss.ts";
import { HIDEOUT } from "./pigs.ts";
import { BEAMS, CAGE, DEN, HURDLES, MEADOW, RING, ROOM, RUN, SHELF, TREE } from "./sizes.ts";
import { STAND, WHISTLES } from "./songbird.ts";
import { furnishTank, glazeTank } from "./tank.ts";
import { BELL_POST, SEATS } from "./warren.ts";

const [LEFT, RIGHT, BACK] = [-ROOM.w / 2, ROOM.w / 2, -ROOM.d];
const SAGE = 0x5a9684;
const TERRACOTTA = 0xd9784e;
const MUSTARD = 0xe6b04a;
const DUSK = 0x5b87a8;
const TILL: Vec = [3.4, 0, -1.4];
export const REGISTER: Vec = [TILL[0] - 0.2, 1.15, TILL[2] + 0.45];
export const JAR: Vec = [TILL[0] + 0.05, 1.02, TILL[2] - 0.52];
const PENDANTS = [[-3.1, -2, TERRACOTTA], [2.3, -2.1, SAGE], [-3.3, -8, MUSTARD], [3.7, -7.6, TERRACOTTA]] as const;
const PORTRAITS = [[-4.1, 0xb5703c], [-5.35, 0xe9b777], [-6.6, 0x5a4638]] as const;
const SOCKETS = [[LEFT + 0.04, -2.45, UP], [RIGHT - 0.04, -4.1, -UP], [RIGHT - 0.04, -6.3, -UP]] as const;
const FENCE = 1;

function fenceIn(from: number, to: number): Piece[] {
  const count = Math.round((to - from) / FENCE);
  const wide = (to - from) / count;
  return Array.from({ length: count }, (_, i) => ({ asset: "fence", at: [from + (i + 0.5) * wide, 0, RUN.z1], scale: [wide / FENCE, 1, 1] }));
}

function layLawn(): Piece[] {
  const [columns, rows] = [7, 3];
  const wide = (RUN.x1 - RUN.x0) / columns;
  return Array.from({ length: columns * rows }, (_, i) => ({ asset: "lawn", at: [RUN.x0 + ((i % columns) + 0.5) * wide, 0, RUN.z1 - 0.53 - Math.floor(i / columns) * 1.02], scale: [wide, 1, 1], turn: i % 2 ? Math.PI : 0 }));
}

const TREATS = [0xb8543a, 0x3f6f8f, 0xc2923a, 0x4a7864, 0x7a5a8a] as const;
const SHELF_AT = { x: RIGHT - 0.24, z: -7.9 } as const;

function stockBoard(asset: string, count: number, up: number, tints: readonly number[]): Piece[] {
  return Array.from({ length: count }, (_, i) => ({ asset, at: [SHELF_AT.x - 0.02 + chanceOf(i, count, 91) * 0.04, up, SHELF_AT.z + ((i + 0.5) / count - 0.5) * (SHELF.w - 0.1)], turn: -UP + (chanceOf(i, count, 92) - 0.5) * 0.3, tint: tints[i % tints.length]! }));
}

function growMeadow(): Piece[] {
  const { x0, x1, z0, z1, floor, door } = MEADOW;
  const [middle, gate] = [(x0 + x1) / 2, door.x - door.w / 2];
  const rail = (x: number, z: number, long: number, turn = 0): Piece => ({ asset: "picket", at: [x, floor, z], turn, scale: [long, 1, 1] });
  return [
    ...[x0 + 0.02, x1 - 0.02].flatMap((x) => Array.from({ length: 4 }, (_, i) => rail(x, z0 + ((i + 0.5) / 4) * (z1 - z0), (z1 - z0) / 4, UP))),
    rail(middle, z0 + 0.02, x1 - x0),
    rail((x0 + gate) / 2, z1 - 0.02, gate - x0),
    rail((gate + door.w + x1) / 2, z1 - 0.02, x1 - gate - door.w),
    ...Array.from({ length: 34 }, (_, i): Piece => ({ asset: "tuft", at: [x0 + 0.1 + chanceOf(i, 93) * (x1 - x0 - 0.2), floor, z0 + 0.15 + chanceOf(i, 94) * (z1 - z0 - 0.3)], turn: i, tint: [0xf0c04c, 0xf4e9dc, 0xd9738a][i % 3]! })),
  ];
}

function wireCage(): Piece[] {
  const { x, z, top, w, d, h } = CAGE;
  const bars = (at: Vec, turn: number, wide: number, pitch = 0): Piece => ({ asset: "grille", at, turn, pitch, scale: [wide, pitch ? d : h - 0.05, 1] });
  return [...SIDES.map((side) => bars([x + (side * d) / 2, top + 0.05, z], -UP, w)), ...SIDES.map((side) => bars([x, top + 0.05, z + (side * w) / 2], 0, d)), bars([x - d / 2, top + h, z], -UP, w, -UP)];
}

function buildShell(): Piece[] {
  return [
    ...Array.from({ length: ROOM.w * ROOM.d }, (_, i): Piece => ({ asset: "floor", at: [LEFT + (i % ROOM.w) + 0.5, 0, -Math.floor(i / ROOM.w) - 0.5] })),
    ...Array.from({ length: ROOM.w }, (_, i): Piece => ({ asset: "panel", at: [LEFT + i + 0.5, 0, BACK] })),
    ...SIDES.flatMap((side) => Array.from({ length: ROOM.d }, (_, i): Piece => ({ asset: "panel", at: [(side * ROOM.w) / 2, 0, -i - 0.5], turn: -side * UP }))),
    { asset: "wall_front", at: [0, 0, 0] },
    { asset: "ceiling", at: [0, ROOM.height, BACK / 2], scale: [ROOM.w, 1, ROOM.d] },
    ...BEAMS.at.map((out): Piece => ({ asset: "beam", at: [0, BEAMS.top, out] })),
    { asset: "sign", at: [0, 3.08, BEAMS.at[0] + 0.1] },
    ...Array.from({ length: DEN.z1 - DEN.z0 }, (_, i): Piece => ({ asset: "den_side", at: [DEN.x0, 0, DEN.z0 + i + 0.5], turn: UP })),
    ...Array.from({ length: DEN.z1 - DEN.z0 }, (_, i): Piece => ({ asset: "den_side", at: [RIGHT - 0.05, 0, DEN.z0 + i + 0.5], turn: -UP })),
    { asset: "den_side", at: [(DEN.x0 + DEN.x1) / 2, 0, DEN.z0 + 0.05], scale: [DEN.x1 - DEN.x0, 1, 1] },
    { asset: "den_floor", at: [(DEN.x0 + DEN.x1) / 2, 0, (DEN.z0 + DEN.z1) / 2], scale: [DEN.x1 - DEN.x0, 1, DEN.z1 - DEN.z0] },
    { asset: "mural", at: [LEFT + 3.75, 0, BACK + 0.01] },
    ...SOCKETS.map(([x, z, turn]): Piece => ({ asset: "socket", at: [x, 0.28, z], turn })),
    { asset: "den_front", at: [0, 0, DEN.z1] },
    { asset: "den_roof", at: [(DEN.x0 + DEN.x1) / 2, DEN.height, (DEN.z0 + DEN.z1) / 2] },
    ...PENDANTS.map(([across, out, tint]): Piece => ({ asset: "pendant", at: [across, 2.85, out], tint })),
  ];
}

function buildPaddocks(): Piece[] {
  const { door, course } = RUN;
  return [
    { asset: "meadow", at: [(MEADOW.x0 + MEADOW.x1) / 2, 0, (MEADOW.z0 + MEADOW.z1) / 2] },
    ...growMeadow(),
    { asset: "meadow_ramp", at: [MEADOW.door.x, 0, MEADOW.z1] },
    { asset: "hay_house", at: [HIDEOUT[0], HIDEOUT[1], HIDEOUT[2]], turn: UP },
    ...layLawn(),
    ...fenceIn(RUN.x0, door.x - door.w / 2),
    ...fenceIn(door.x + door.w / 2, RUN.x1),
    ...HURDLES.map(({ x }, i): Piece => ({ asset: "hurdle", at: [x, 0, course], tint: [TERRACOTTA, DUSK, MUSTARD, SAGE][i]! })),
    { asset: "tunnel", at: [1.42, 0, course], turn: UP, scale: [1.2, 1.2, 0.8] },
    ...SEATS.map((at, i): Piece => ({ asset: "cushion", at, tint: i ? MUSTARD : TERRACOTTA, turn: Math.PI })),
    { asset: "start_bell", at: BELL_POST, turn: 0 },
    { asset: "cage", at: [CAGE.x, 0, CAGE.z], turn: -UP },
    ...wireCage(),
    { asset: "tally_board", at: [RIGHT - 0.04, 1.95, CAGE.z], turn: -UP },
  ];
}

function buildShop(): Piece[] {
  return [
    { asset: "till", at: TILL, turn: -UP },
    { asset: "food_bar", at: [LEFT + 0.42, 0, -1.45], turn: UP },
    ...ON_THE_BAR,
    { asset: "leash_rack", at: [LEFT + 0.02, 2.3, -1.45], turn: UP },
    ...TREATS.map((tint, i): Piece => ({ asset: "leash", at: [LEFT + 0.07, 2.3, -1.45 - ((i + 0.5) / 6 - 0.5) * 1.02], turn: UP + i * 0.35 - 0.8, tint, scale: [1, 0.86 + (i % 3) * 0.14, 1] })),
    ...PORTRAITS.map(([out, tint]): Piece => ({ asset: "portrait", at: [LEFT + 0.03, 1.95, out], turn: UP, tint })),
    { asset: "tree", at: [TREE.x, 0, TREE.z] },
    { asset: "parrot_stand", at: STAND.at, turn: Math.PI },
    { asset: "stool", at: STAND.stool },
    { asset: "umbrella_stand", at: [1.14, 0, -0.32] },
    { asset: "rug", at: [0, 0, -1.05] },
    { asset: "pet_bed", at: [-3.35, 0, -0.52], tint: DUSK },
    { asset: "pet_bed", at: [-2.6, 0, -0.52], tint: TERRACOTTA, turn: 1 },
    { asset: "shelf", at: [SHELF_AT.x, 0, SHELF_AT.z], turn: -UP },
    ...stockBoard("sack", 4, 0.08, TREATS),
    ...stockBoard("flakes", 8, SHELF.boards[0], TREATS),
    ...stockBoard("bear", 3, SHELF.boards[1], [0xb8763a, 0xd9a0a8, 0x8f9fb0]),
    ...stockBoard("treats", 4, SHELF.boards[2], TREATS),
    { asset: "toy_basket", at: [RIGHT - 0.42, 0, -6.95] },
    ...Array.from({ length: 6 }, (_, i): Piece => ({ asset: "ball", at: [RIGHT - 0.42 + Math.sin(i * 2.4) * 0.12, 0.2 + (i % 2) * 0.03, -6.95 + Math.cos(i * 2.4) * 0.12], turn: i, tint: [0xd4443a, 0x2f7fb0, 0xf0b830, 0x4a9a5a, 0xe07a3a, 0x7a58a8][i]! })),
    { asset: "hay_bale", at: [-3.5, 0, -8.18] },
    { asset: "express_sign", at: [RIGHT - 0.03, 2.35, -7.9], turn: -UP },
    ...TERMINI.map(([x, , z], i): Piece => ({ asset: "buffer", at: [x + (i ? 0 : -0.24), 0, z + (i ? -0.24 : 0.1)], turn: i ? 0 : UP })),
  ];
}

function buildDen(): Piece[] {
  return [
    { asset: "boiler", at: [3.95, 0, -11.52] },
    { asset: "crates", at: [2.88, 0, -11.55] },
    { asset: "bowl", at: BOWL },
    { asset: "cord", at: [DEN.x0 + 0.62, DEN.height - 0.06, DEN.z1 - 0.75] },
  ];
}

export function furnishPets(): Omit<Furnishing, "moving"> {
  return {
    pieces: [...buildShell(), ...furnishTank(), ...buildPaddocks(), ...buildShop(), ...buildDen()],
    panes: glazeTank(),
    seats: { stool: [pose([0, 0.69, 0], 0)], cushion: [pose([0, 0.12, 0], 0, GROUNDED)] },
    keys: { stool: WHISTLES },
    keeper: { at: [4.25, 0, TILL[2] + 0.1], turn: -UP },
    lights: [
      { at: [0, 2.9, -1.7], reach: 7.5, color: 0xffd9a8, strength: 6 },
      { at: [RING.x, 1.75, RING.z], reach: 6.5, color: 0xb4f2ee, strength: 6 },
      { at: [-1.2, 2.9, -9.6], reach: 7.5, color: 0xffd9a8, strength: 6 },
      { at: BULB, reach: 3.4, color: 0xffc98a, strength: DEN_LIGHT.strength },
    ],
  };
}
