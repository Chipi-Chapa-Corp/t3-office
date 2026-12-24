import type { Piece } from "../../venues/venue.ts";
import type { Vec } from "../../world/sculptor.ts";
import { STREET, TABLE, TOY } from "./sizes.ts";

const QUARTER = Math.PI / 2;
const HOUSES = { left: [-6.2, -2.4, 1.5, 5.6], right: [-4.4, 0, 4.2] } as const;
const COATS = [0x7b2f2a, 0x2f4a5c, 0x54603a, 0x8a6a2c] as const;
const WALLS = [0xc9b48a, 0x9fb0a6, 0xc98f74, 0x8fa3b5, 0xd3c7a3, 0xb7796a, 0xa7a48c] as const;
const TREES = [[-7, 2.9], [-9, -4.2], [8.6, -3], [8.2, 3.4], [2.1, 5.8], [-3, -6.4], [3, -6.2], [-1.6, 6.6]] as const;
const FOLK = [[-6.3, 0.9, 0.5], [-3.6, -0.7, 2.4], [0.8, 0.6, 3.4], [3.6, -0.9, 0.2]] as const;
const { lean, middle } = STREET;

export const MATCHES = [[-7.6, -1.75], [-1, 1.75], [5, -1.75]] as const;
export const MOON: Vec = [3, 12, -12];
export const LEFT_BEHIND: Vec = [-1.2, 0, 9.3];

export const onStreet = ([along, aside]: readonly [number, number], up = 0): Vec => [middle[0] + aside * Math.cos(lean) - along * Math.sin(lean), up, -middle[1] - aside * Math.sin(lean) - along * Math.cos(lean)];
const house = (along: number, side: number, i: number): Piece => ({ asset: i % 2 ? "house_tall" : "house_low", at: onStreet([along, side * 3.3]), turn: lean - side * QUARTER, tint: WALLS[i]! });

export const TOWN: readonly Piece[] = [
  { asset: "town_ground", at: [0, 0, 0] },
  { asset: "moon_lamp", at: MOON, scale: [1 / TOY.scale, 1 / TOY.scale, 1 / TOY.scale] },
  ...HOUSES.left.map((along, i) => house(along, -1, i)),
  ...HOUSES.right.map((along, i) => house(along, 1, i + HOUSES.left.length)),
  { asset: "matchbox_tower", at: onStreet([11, 0.4]), turn: lean },
  ...MATCHES.map((spot, i): Piece => ({ asset: "match_lamp", at: onStreet(spot), roll: i === 1 ? 0.06 : -0.03 })),
  ...TREES.map((spot, i): Piece => ({ asset: "brush_tree", at: onStreet(spot), turn: i * 1.3, scale: [1, 0.85 + (i % 3) * 0.2, 1] })),
  ...FOLK.map(([along, aside, turn], i): Piece => ({ asset: "painted_folk", at: onStreet([along, aside]), turn, tint: COATS[i]! })),
  { asset: "painted_folk", at: [4.1, 0.1, 4.7], turn: 2.2, pitch: -QUARTER, tint: COATS[1] },
  { asset: "empty_base", at: LEFT_BEHIND, turn: Math.PI - 0.5 },
];

export const townAt = ([across, up, out]: Vec, size: number): Piece[] => TOWN.map(({ at, scale = [1, 1, 1], ...piece }) => ({ ...piece, at: [across + at[0] * size, up + at[1] * size, out + at[2] * size], scale: [scale[0] * size, scale[1] * size, scale[2] * size] }));

export const TOWN_ON_TABLE: Vec = [1.13, TABLE.high + 0.02, -0.17];
