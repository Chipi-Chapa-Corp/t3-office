import type { VinylTrackId } from "@t3-office/protocol";
import type { Vec } from "../../world/sculptor.ts";
import { pose } from "../../world/seatPoses.ts";
import { SIDES, UP } from "../../world/shopJoinery.ts";
import type { Furnishing, Guest, Piece } from "../venue.ts";
import { ALBUMS, BARREL, BIN, binsOf, CONSOLE, DECKS, DOOR, PANEL, PIT, PIT_SEAT, PIT_SEATS, type Rack, RACKS, RAIL, ROOM, SLEEVE, sleeveOf, TABLE } from "./sizes.ts";

const [LEFT, RIGHT, BACK] = [-ROOM.w / 2, ROOM.w / 2, -ROOM.d];
const RED = 0xd9503a;
const TEAL = 0x2f8a85;
const HONEY = 0xf0b34a;
const CLOTH = 0xefe2c8;
const REACH = 0.62;
const LOOKS_AT = 0.45;
const STANDS_OFF = 0.72;
const RAIL_HEIGHTS = [1.28, 1.72, 2.16, 2.6] as const;
const RAIL_BAYS = [-2.95, 0, 2.95] as const;
const WITHIN_REACH = 1;
const PENDANTS = [[-3.5, -2.2, TEAL], [-3.5, -4.4, TEAL], [1.25, -2.3, HONEY], [3.9, -2.4, RED]] as const;
const CUSHIONS = [[0.6, TEAL], [2.35, HONEY], [2.95, CLOTH], [-0.4, CLOTH], [-1.3, TEAL], [-2.2, HONEY]] as const;
const CORD = [0xc4613f, 0xcf6f48, 0xb85638] as const;
const SEATED = (PIT.bench + PIT.wall) / 2 - 0.06;
const STRIDES = [1, 3, 7, 9] as const;

export interface Stand {
  readonly at: Vec;
  readonly facing: number;
}

export function standsAt({ at: [across, , out], facing }: Guest, { at, facing: wanted }: Stand): boolean {
  return Math.hypot(across - at[0], out - at[2]) < REACH && Math.cos(facing - wanted) > LOOKS_AT;
}

export const before = ([across, up, out]: Vec, turn: number, off: number = STANDS_OFF): Stand => ({ at: [across + Math.sin(turn) * off, up, out + Math.cos(turn) * off], facing: turn + Math.PI });

export interface FilledBin {
  readonly at: Vec;
  readonly turn: number;
  readonly albums: readonly VinylTrackId[];
}

const RACKED = [
  { x: LEFT + 0.42, z: -4.4, plan: RACKS.wall },
  { x: -2.35, z: -4.0, plan: RACKS.island },
] as const satisfies readonly { readonly x: number; readonly z: number; readonly plan: Rack }[];

export const BINS: readonly FilledBin[] = RACKED.flatMap(({ x, z, plan }) => binsOf(plan).map(({ along, aside, turn }) => ({ at: [x - aside, BIN.floor, z - along] as Vec, turn: UP + turn }))).map((bin, i) => ({
  ...bin,
  albums: ALBUMS.map((_, at) => ALBUMS[(i * 3 + at * STRIDES[i % STRIDES.length]!) % ALBUMS.length]!),
}));

export const DECK_SPOTS = DECKS.map(([across, up, out]): Vec => [PIT.x + across, up - PIT.depth, PIT.z + out]);
export const DRUM = { at: [-2.5, 0, -0.95] as Vec, turn: Math.PI } as const;
export const STOOL: Vec = [-2.5, 0, -1.72];
export const SHELLS = [-5.7, -7.6, -9.5].map((out, i) => ({ at: [RIGHT - 0.02, 0, out] as Vec, tint: [RED, HONEY, TEAL][i]! }));
export const MADE_HERE = Array.from({ length: 4 }, (_, i): Vec => [LEFT + 0.05, 1.3, -0.62 - i * RAIL.pitch]);
export const DANCER: Vec = [3.2, TABLE.till, -3.15];
export const PIT_LIGHT = 9;
const TILL: Vec = [3.15, 0, -2.45];
export const REGISTER: Vec = [TILL[0], 1.2, TILL[2] + 0.55];
export const KEEPER = { at: [4.25, 0, -2.45] as Vec, turn: -UP } as const;

export const ON_THE_WALL = RAIL_HEIGHTS.flatMap((up, row) =>
  RAIL_BAYS.flatMap((across, bay) =>
    Array.from({ length: RAIL.holds }, (_, i) => ({ at: [across + (i - (RAIL.holds - 1) / 2) * RAIL.pitch, up + 0.02, BACK + 0.05] as Vec, album: ALBUMS[(row * 3 + bay * RAIL.holds + i) % ALBUMS.length]! })),
  ),
);
export const IN_REACH = ON_THE_WALL.slice(WITHIN_REACH * RAIL_BAYS.length * RAIL.holds, (WITHIN_REACH + 1) * RAIL_BAYS.length * RAIL.holds);

function furnishPit(): Piece[] {
  const floor = -PIT.depth;
  return [
    { asset: "pit", at: [PIT.x, 0, PIT.z], turn: UP },
    ...Array.from({ length: PIT_SEATS }, (_, i): Piece => ({ asset: "pit_seat", at: [PIT.x, 0, PIT.z], turn: UP - PIT.opensAt - PIT.gap - (i + 0.5) * PIT_SEAT, tint: CORD[i % CORD.length]! })),
    { asset: "console", at: [PIT.x, floor, PIT.z] },
    ...CUSHIONS.map(([turn, tint], i): Piece => ({ asset: "cushion", at: [PIT.x + Math.cos(turn) * 2.2, floor + 0.54, PIT.z + Math.sin(turn) * 2.2], tint, turn: -turn, pitch: 0.2, roll: i % 2 ? 0.25 : -0.15 })),
  ];
}

function hangFrame(album: VinylTrackId, at: Vec): Piece[] {
  const fit = { at, turn: -UP, scale: [2, 2, 2] as Vec };
  return [{ asset: "frame", ...fit, tint: 0x3a2a22 }, { asset: sleeveOf(album), ...fit }];
}

export function furnishRecords(): Omit<Furnishing, "moving"> {
  return {
    pieces: [
      { asset: "floor", at: [0, 0, 0] },
      { asset: "ceiling", at: [0, ROOM.height, 0] },
      ...Array.from({ length: ROOM.w / PANEL }, (_, i): Piece => ({ asset: "panel", at: [LEFT + (i + 0.5) * PANEL, 0, BACK] })),
      { asset: "wall_front", at: [0, 0, 0] },
      ...SIDES.flatMap((side) => Array.from({ length: ROOM.d / PANEL }, (_, i): Piece => ({ asset: "panel", at: [(side * ROOM.w) / 2, 0, -(i + 0.5) * PANEL], turn: -side * UP }))),
      { asset: "neon", at: [PIT.x, 3.31, BACK] },
      ...RAIL_HEIGHTS.flatMap((up) => RAIL_BAYS.map((across): Piece => ({ asset: "rail", at: [across, up, BACK] }))),
      ...ON_THE_WALL.map(({ at, album }): Piece => ({ asset: sleeveOf(album), at, pitch: -0.07 })),
      ...furnishPit(),
      ...BINS.map(({ at: [across, , out], turn }): Piece => ({ asset: "crate", at: [across, 0, out], turn })),
      { asset: "halo", at: [PIT.x, PIT.lamp, PIT.z] },
      ...Array.from({ length: 5 }, (_, i): Piece => ({ asset: "gold", at: [LEFT + 0.01, 2.05 + (i % 2) * 0.36, -2.9 - i * 0.78], turn: UP, tint: i % 2 ? 0xd9dee6 : 0xf2c14e })),
      ...[1, 4, 7].flatMap((album, i) => hangFrame(ALBUMS[album]!, [RIGHT - 0.03, 2.75, -5.65 - i * 1.9])),
      ...SIDES.map((side): Piece => ({ asset: "horn", at: [PIT.x + side * 3.15, 0, BACK + 1], turn: -side * 0.42, tint: RED })),
      ...SHELLS.flatMap(({ at, tint }): Piece[] => [{ asset: "shell", at, turn: -UP, tint }, { asset: "headphones", at: [RIGHT - 0.42, TABLE.shell, at[2] - 0.26], turn: -UP, tint, pitch: -1.2 }]),
      { asset: "till", at: TILL, turn: -UP },
      { asset: "drum", at: DRUM.at, turn: DRUM.turn },
      { asset: "stool", at: STOOL, tint: RED },
      { asset: "made_here", at: [LEFT, 1.28, (MADE_HERE[0]![2] + MADE_HERE.at(-1)![2]) / 2], turn: UP },
      { asset: "rug", at: [DOOR.x, 0, -1.3] },
      { asset: "poster_bin", at: [2.4, 0, -0.55] },
      { asset: "brush", at: [3.05, TABLE.till, -2.35], turn: 0.5 },
      ...[TEAL, RED, HONEY].map((tint, i): Piece => ({ asset: "bag", at: [RIGHT - 0.06, 1.3, -3.7 - i * 0.48], turn: -UP, tint })),
      { asset: "plant", at: [RIGHT - 0.8, 0, -0.82], tint: CLOTH },
      { asset: "plant", at: [LEFT + 1.02, 0, -7.5], tint: RED, turn: 1.2 },
      ...PENDANTS.map(([across, out, tint]): Piece => ({ asset: "pendant", at: [across, 2.75, out], tint })),
    ],
    panes: [],
    seats: {
      pit_seat: [pose([SEATED, PIT.cushion - PIT.depth, 0], -UP)],
      stool: [pose([0, 0.69, 0])],
    },
    keys: {
      stool: [
        { code: "ArrowLeft", label: "←", verb: "Lower" },
        { code: "ArrowRight", label: "→", verb: "Higher" },
        { code: "ArrowUp", label: "↑", verb: "Back" },
        { code: "ArrowDown", label: "↓", verb: "On" },
        { code: "KeyF", label: "F", verb: "Pin" },
        { code: "KeyR", label: "R", verb: "Play it" },
        { code: "KeyG", label: "G", verb: "Cut the record" },
      ],
    },
    keeper: KEEPER,
    lights: [
      { at: [PIT.x, 2.1, PIT.z], reach: 7.5, color: 0xffc98a, strength: PIT_LIGHT },
      { at: [-1.2, 2.5, -2.6], reach: 7, color: 0xffd9a8, strength: 7 },
    ],
  };
}

export const CROSSFADER: Vec = [PIT.x, CONSOLE.h + 0.104 - PIT.depth, PIT.z + 0.11];
export const TOOTH_AT = (tooth: number): number => (tooth - 4) * BARREL.tooth;
export const CHEST = SLEEVE.side / 2;
