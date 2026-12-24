import type { Vec } from "../../world/sculptor.ts";
import { GROUNDED, pose } from "../../world/seatPoses.ts";
import { SIDES, UP } from "../../world/shopJoinery.ts";
import type { Furnishing, Piece } from "../venue.ts";
import { BULB, DEN_LIGHT } from "./backroom.ts";
import { TERMINI } from "./express.ts";
import { ON_THE_BAR } from "./hands.ts";
import { BOWL } from "./moss.ts";
import { HIDEOUT } from "./pigs.ts";
import { BEAMS, CAGE, DEN, HURDLES, MEADOW, RING, ROOM, RUN, TREE } from "./sizes.ts";
import { STAND, WHISTLES } from "./songbird.ts";
import { furnishTank, glazeTank } from "./tank.ts";
import { BELL_POST, SEATS } from "./warren.ts";

const [LEFT, RIGHT, BACK] = [-ROOM.w / 2, ROOM.w / 2, -ROOM.d];
const SAGE = 0x7fa88c;
const TERRACOTTA = 0xd9784e;
const MUSTARD = 0xe6b04a;
const DUSK = 0x5b87a8;
const TILL: Vec = [3.4, 0, -1.4];
export const REGISTER: Vec = [TILL[0] - 0.2, 1.15, TILL[2] + 0.45];
export const JAR: Vec = [TILL[0] + 0.05, 1.02, TILL[2] - 0.52];
const PENDANTS = [[-3.1, -2, TERRACOTTA], [2.3, -2.1, SAGE], [-3.3, -8, MUSTARD], [3.7, -7.6, TERRACOTTA]] as const;
const PORTRAITS = [[-4.1, 0xb5703c], [-5.35, 0xe9b777], [-6.6, 0x5a4638]] as const;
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
    { asset: "den_front", at: [0, 0, DEN.z1] },
    { asset: "den_roof", at: [(DEN.x0 + DEN.x1) / 2, DEN.height, (DEN.z0 + DEN.z1) / 2] },
    ...PENDANTS.map(([across, out, tint]): Piece => ({ asset: "pendant", at: [across, 2.85, out], tint })),
  ];
}

function buildPaddocks(): Piece[] {
  const { door, course } = RUN;
  return [
    { asset: "meadow", at: [(MEADOW.x0 + MEADOW.x1) / 2, 0, (MEADOW.z0 + MEADOW.z1) / 2] },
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
    { asset: "tally_board", at: [RIGHT - 0.04, 1.95, CAGE.z], turn: -UP },
  ];
}

function buildShop(): Piece[] {
  return [
    { asset: "till", at: TILL, turn: -UP },
    { asset: "food_bar", at: [LEFT + 0.42, 0, -1.45], turn: UP },
    ...ON_THE_BAR,
    { asset: "leash_rack", at: [LEFT + 0.02, 2.3, -1.45], turn: UP },
    ...PORTRAITS.map(([out, tint]): Piece => ({ asset: "portrait", at: [LEFT + 0.03, 1.95, out], turn: UP, tint })),
    { asset: "tree", at: [TREE.x, 0, TREE.z] },
    { asset: "parrot_stand", at: STAND.at, turn: Math.PI },
    { asset: "stool", at: STAND.stool },
    { asset: "umbrella_stand", at: [1.14, 0, -0.32] },
    { asset: "rug", at: [0, 0, -1.05] },
    { asset: "pet_bed", at: [-3.35, 0, -0.52], tint: DUSK },
    { asset: "pet_bed", at: [-2.6, 0, -0.52], tint: TERRACOTTA, turn: 1 },
    { asset: "shelf", at: [RIGHT - 0.24, 0, -7.9], turn: -UP },
    { asset: "toy_basket", at: [RIGHT - 0.42, 0, -6.95] },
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
      { at: [0, 2.9, -1.7], reach: 7.5, color: 0xffd9a8, strength: 8 },
      { at: [RING.x, 1.75, RING.z], reach: 6.5, color: 0xb4f2ee, strength: 6 },
      { at: [-1.2, 2.9, -9.6], reach: 7.5, color: 0xffd9a8, strength: 8 },
      { at: BULB, reach: 3.4, color: 0xffc98a, strength: DEN_LIGHT.strength },
    ],
  };
}
