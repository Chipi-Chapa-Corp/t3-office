import type { Piece } from "../../venues/venue.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Berth, Carriage, Train } from "./carriages.ts";
import { LENGTH } from "./carriages.ts";
import { COACH, COACH_WINDOWS, INSIDE, STATION, STREET, TABLE, TOY } from "./sizes.ts";

const QUARTER = Math.PI / 2;
const HALF = INSIDE.wide / 2;
const PAINT: Readonly<Record<Carriage, number>> = { bench: 0x5b3526, rain: 0x2f5550, long: 0x4a2338, kitchen: 0x54625c, ceiling: 0x5f5030, field: 0x2a2f22, model: 0x2f3d33 };
export const LAMPLIGHT: Readonly<Record<Carriage, number>> = { bench: 0xffb469, rain: 0x8fd0d6, long: 0xff9a5a, kitchen: 0xcfeaff, ceiling: 0xffd48a, field: 0xbfd0ff, model: 0xffc98a };
export const PLATFORM = { out: 70, bays: 26 } as const;
export const ROOF = { out: -70, long: 7 } as const;
export const TERMINUS = { out: 160 } as const;
export const TABLE_OUT = -0.85;
export const TOWN_ON_TABLE: Vec = [1.15, TABLE.high + 0.01, -0.2];
export const TRACK_OUT = TABLE_OUT + 0.22;
export const TOY_UP = TABLE.high + 0.014 + 1.08 * TOY.scale;
export const BEANSTALK = 1.05;
export const THERMOS: Vec = [1.05, 2.1, -1.1];
export const TRAIN_STANDS = 42.3;
export const coachStands = (slot: number): number => TRAIN_STANDS - 6.5 - LENGTH.gangway - COACH.long / 2 - slot * (COACH.long + LENGTH.gangway);
export const DOOR_AT = coachStands(6) + COACH.door;
export const PASSER = { out: PLATFORM.out + STATION.track + 1.518, up: 0.84, shows: 4.75 } as const;
export const LAMPS_ALONG = [-55, -43, -31, -19, -7, 5, 17, 29, 41, 53] as const;
export const CLOCK: Vec = [DOOR_AT + 2.3, 3.55, PLATFORM.out - 0.9];

const over = (piece: Piece): Piece => ({ ...piece, at: [piece.at[0], INSIDE.high - piece.at[1], -piece.at[2]], pitch: (piece.pitch ?? 0) + Math.PI });
const sectionsOf = ({ from, to }: Berth): number[] => {
  const count = Math.round((to - from) / INSIDE.section);
  return Array.from({ length: count }, (_, i) => from + ((i + 0.5) * (to - from)) / count);
};
export const middleOf = ({ from, to }: Berth): number => (from + to) / 2;

type Furnish = (across: number, i: number, berth: Berth) => Piece[];

const FURNISH: Readonly<Record<Carriage, Furnish>> = {
  bench: (across, i, { weather }) => [
    { asset: "seats", at: [across, 0, 0] },
    ...[-1, 1].flatMap((side): Piece[] => ((i * 5 + side + 7) % 3 === 0 ? [] : [{ asset: "reader", at: [across - 0.72, 0, side * 0.95], turn: QUARTER, pitch: weather.isAsleep ? 0.28 : 0 }])),
    ...[-0.8, 0, 0.8].flatMap((x) => [-0.5, 0.5].map((out): Piece => ({ asset: "strap", at: [across + x, INSIDE.high, out], roll: 0.05 * Math.sin(i + x) }))),
  ],
  rain: (across, i) => [
    { asset: "seats", at: [across, 0, 0] },
    ...[-1, 1].flatMap((side): Piece[] => ((i * 3 + side + 4) % 4 === 0 ? [] : [{ asset: "reader", at: [across - 0.72, 0, side * 0.95], turn: QUARTER }, { asset: "umbrella", at: [across - 0.62, 1.72, side * 0.9], roll: 0.1 * side }, { asset: "lantern", at: [across - 0.3, 1.28, side * 0.74] }])),
  ],
  field: (across) => [-1, 0, 1].flatMap((row): Piece[] => (row === 0 ? [{ asset: "path", at: [across, 0, 0] }] : [1, 2, 3].map((far): Piece => ({ asset: "wheat", at: [across, -0.02, row * (0.65 + (far - 0.5) * INSIDE.section)], turn: far * QUARTER })).concat({ asset: "wheat", at: [across + 0.6, -0.03, row * (0.75 + INSIDE.section / 2)], turn: QUARTER / 2 + row }))),
  long: (across) => [{ asset: "door_row", at: [across, 0, 0] }],
  kitchen: (across, i) => {
    if (i === 1) return [{ asset: "kitchen_units", at: [across, 0, -HALF + 0.32] }, { asset: "tea_table", at: [across + 0.4, 0, 0.95] }, { asset: "reader", at: [across - 0.35, 0, 0.98], turn: QUARTER }, { asset: "cake", at: [across + 0.3, 0.75, 0.8] }];
    if (i === 2) return [{ asset: "fridge", at: [across - 0.7, 0, -HALF + 0.36] }, { asset: "cupboard", at: [across + 0.6, 0, -HALF + 0.27] }, { asset: "mop", at: [across + 0.95, 0, HALF - 0.3] }];
    return [{ asset: "kitchen_units", at: [across, 0, i % 2 ? HALF - 0.32 : -HALF + 0.32], turn: i % 2 ? Math.PI : 0 }];
  },
  ceiling: (across, i) => [
    { asset: "tea_table", at: [across + 0.1, 0, -0.95] },
    { asset: "reader", at: [across - 0.62, 0, -0.95], turn: QUARTER },
    { asset: "reader", at: [across + 0.82, 0, -0.95], turn: -QUARTER },
    ...(i % 2 ? [{ asset: "tea_table", at: [across, 0, 0.95] } satisfies Piece] : [{ asset: "seats", at: [across, 0, 0] } satisfies Piece]),
    { asset: "chandelier", at: [across, INSIDE.high, 0.2] },
  ],
  model: (across, i) => (i === 2 ? [{ asset: "model_table", at: [across, 0, TABLE_OUT] }, { asset: "model_town", at: [across + TOWN_ON_TABLE[0], TOWN_ON_TABLE[1], TABLE_OUT + TOWN_ON_TABLE[2]] }, { asset: "moon_lamp", at: [across + 1.15, TABLE.high + 0.32, TABLE_OUT - 0.2] }] : i === 4 ? [{ asset: "shelf", at: [across - 0.3, 1.25, HALF - 0.16], turn: Math.PI }, { asset: "empty_box", at: [across - 0.3, 1.265, HALF - 0.2], turn: Math.PI }] : []),
};

function shellOf(berth: Berth): Piece[] {
  const { carriage, from, to } = berth;
  const tint = PAINT[carriage];
  const spots = sectionsOf(berth);
  const long = (to - from) / spots.length / INSIDE.section;
  if (carriage === "field") return [];
  return [
    ...spots.map((across): Piece => ({ asset: "shell", at: [across, 0, 0], scale: [long, 1, 1], tint })),
    ...(carriage === "long" || carriage === "ceiling" ? [] : spots.map((across): Piece => ({ asset: "ceiling_lamp", at: [across, INSIDE.high, 0], tint: LAMPLIGHT[carriage] }))),
  ];
}

function dressBerth(berth: Berth): Piece[] {
  const { carriage, from, to, weather } = berth;
  const spots = sectionsOf(berth);
  const things = [...shellOf(berth), ...spots.flatMap((across, i) => FURNISH[carriage](across, spots.length > 5 ? i % 5 : i, berth))];
  const water = weather.isWet && carriage !== "field" ? spots.map((across): Piece => ({ asset: "water", at: [across, 0, 0] })) : [];
  const inside = [...things, ...water];
  return [
    ...(weather.isUpsideDown ? inside.map(over) : inside),
    ...(weather.isUpsideDown && carriage === "field" ? spots.map((across): Piece => ({ asset: "path", at: [across, 0, 0] })) : []),
    ...[from, to].map((across, end): Piece => ({ asset: "end_wall", at: [across + (end === 0 ? 0.05 : -0.05), 0, 0], turn: end === 0 ? 0 : Math.PI, tint: PAINT[carriage] })),
    { asset: "gangway", at: [to + LENGTH.gangway / 2, 0, 0] },
  ];
}

const skies = (berth: Berth): Piece[] => {
  const middle = middleOf(berth);
  const down = berth.weather.isUpsideDown;
  return [
    ...[-26, 0, 26].map((x): Piece => ({ asset: "stars", at: [middle + x, down ? -9 : 17, 0], pitch: down ? Math.PI : 0 })),
    { asset: "moon", at: [middle - 9, down ? -8 : 11, -24] },
    ...(berth.weather.isWet ? [{ asset: "beanstalk", at: [middle, 0, BEANSTALK] } satisfies Piece] : []),
  ];
};

export interface Lamp {
  readonly at: Vec;
  readonly reach: number;
  readonly color: number;
  readonly strength: number;
}

export function lampOf(berth: Berth): Lamp {
  const { carriage, weather } = berth;
  const middle = middleOf(berth);
  const color = LAMPLIGHT[carriage];
  const down = weather.isUpsideDown;
  if (carriage === "field") return { at: [middle - 3, down ? -3.5 : 6, -5], reach: 40, color, strength: 42 };
  if (carriage === "kitchen") return { at: [middle - 0.65, down ? INSIDE.high - 1.2 : 1.2, down ? 0.75 : -0.75], reach: 8, color, strength: 5 };
  return { at: [middle, down ? 1 : 2.1, 0], reach: weather.isEndless ? 40 : 11, color, strength: weather.isAsleep ? 1.5 : 4.2 };
}

export function dressTrain(berths: readonly Berth[]): Piece[] {
  const rear = berths.at(-1)!;
  return [...berths.flatMap(dressBerth), ...berths.filter(({ carriage }) => carriage === "field").flatMap(skies), { asset: "cab", at: [0, 0, 0] }, { asset: "end_wall", at: [rear.from - 0.1, 0, 0] }];
}

export function toySpot(berths: readonly Berth[], slot: number): Vec {
  const model = berths.find(({ carriage }) => carriage === "model")!;
  return [middleOf(model) + (3 - slot) * TOY.pitch - 0.25, TOY_UP, TRACK_OUT];
}

function coachAt(across: number, out: number): Piece[] {
  const { count, pitch } = COACH_WINDOWS;
  const side = out + 1.505;
  return [
    { asset: "coach", at: [across, 0, out] },
    { asset: "bellows", at: [across + (COACH.long + LENGTH.gangway) / 2, 0, out] },
    { asset: "coach_side", at: [across, 0, side] },
    ...Array.from({ length: count }, (_, i): Piece => ({ asset: "coach_window", at: [across + (i - (count - 1) / 2) * pitch, 0, side] })),
    ...[-1, 1].flatMap((end): Piece[] => [{ asset: "coach_door", at: [across + end * COACH.door, 0, side] }, { asset: "bogie", at: [across + end * (COACH.long / 2 - 2.3), 0, out + 0.98] }]),
  ];
}

export function dressStation(train: Train): Piece[] {
  const { out, bays } = PLATFORM;
  const track = out + STATION.track;
  const wall = out + STATION.deep / 2 + 0.08;
  const each = Array.from({ length: bays }, (_, i) => (i - (bays - 1) / 2) * STATION.bay);
  return [
    ...each.flatMap((across, i): Piece[] => [
      { asset: "platform_bay", at: [across, 0, out], turn: Math.PI },
      { asset: "wall_bay", at: [across, 0, out + STATION.deep / 2 + 0.05], turn: Math.PI },
      { asset: "far_wall", at: [across, 0, track - 2.6] },
      { asset: "rails", at: [across, 0, track] },
      { asset: "vault_bay", at: [across, STATION.high - 1.4, out - 1.2] },
      ...(i % 2 ? [{ asset: "column", at: [across, 0, out - 0.4] } satisfies Piece] : []),
      ...(i % 5 === 2 ? [{ asset: "station_bench", at: [across, 0, out + 2.7], turn: Math.PI } satisfies Piece] : []),
    ]),
    ...LAMPS_ALONG.map((across): Piece => ({ asset: "platform_lamp", at: [across, 3.6, out + 0.9] })),
    { asset: "engine", at: [TRAIN_STANDS, 0, track] },
    ...train.flatMap((_, slot) => coachAt(coachStands(slot), track)),
    ...[1, 7, 13, 19].flatMap((bay): Piece[] => [{ asset: "network_map", at: [each[bay]!, 1.75, wall], turn: Math.PI }, { asset: "poster", at: [each[bay + 1]!, 1.75, wall], turn: Math.PI }]),
    { asset: "departures", at: [DOOR_AT + 16, 3.9, out + 1.4], turn: -QUARTER },
    { asset: "great_clock", at: CLOCK, turn: QUARTER },
    ...[-1, 1].map((side): Piece => ({ asset: "clock_dial", at: [CLOCK[0] + side * 0.16, CLOCK[1], CLOCK[2]], turn: side * QUARTER })),
    { asset: "tunnel_mouth", at: [each.at(-1)! + STATION.bay / 2, 0, track] },
    { asset: "tunnel_mouth", at: [each[0]! - STATION.bay / 2, 0, track], turn: Math.PI },
  ];
}

export function dressRoof(): Piece[] {
  return Array.from({ length: ROOF.long }, (_, i): Piece[] => {
    const across = -(i + 0.5) * (COACH.long + LENGTH.gangway);
    return [{ asset: "roof", at: [across, 0, ROOF.out] }, { asset: "bellows", at: [across - (COACH.long + LENGTH.gangway) / 2, -2.75, ROOF.out] }];
  }).flat();
}

const ALONG_STREET = { left: [-6.2, -2.4, 1.5, 5.6], right: [-4.4, 0, 4.2] } as const;
const COATS = [0x7b2f2a, 0x2f4a5c, 0x54603a, 0x8a6a2c] as const;
const WALLS = [0xc9b48a, 0x9fb0a6, 0xc98f74, 0x8fa3b5, 0xd3c7a3, 0xb7796a, 0xa7a48c] as const;

export function dressTerminus(): Piece[] {
  const { out } = TERMINUS;
  const ground: Vec = [-1, 0, out - 14];
  const { lean, middle } = STREET;
  const onStreet = (along: number, aside: number): Vec => [ground[0] + middle[0] + aside * Math.cos(lean) - along * Math.sin(lean), 0, ground[2] - middle[1] - aside * Math.sin(lean) - along * Math.cos(lean)];
  const house = (along: number, side: number, i: number): Piece => ({ asset: i % 2 ? "house_tall" : "house_low", at: onStreet(along, side * 3.3), turn: lean - side * QUARTER, tint: WALLS[i % WALLS.length]! });
  return [
    { asset: "model_table", at: [-46 - 8, -TABLE.high * 40 - 0.6, out - 8], scale: [40, 40, 40] },
    { asset: "moon_lamp", at: [2, 12, out - 26], scale: [40, 40, 40] },
    { asset: "town_ground", at: ground },
    ...ALONG_STREET.left.map((along, i) => house(along, -1, i)),
    ...ALONG_STREET.right.map((along, i) => house(along, 1, i + 4)),
    { asset: "matchbox_tower", at: onStreet(11, 0.4), turn: lean },
    ...[-7.6, -1, 5].map((along, i): Piece => ({ asset: "match_lamp", at: onStreet(along, i % 2 ? 1.75 : -1.75), roll: i === 1 ? 0.06 : -0.03 })),
    ...([[-7, 2.9], [-9, -4.2], [8.6, -3], [8.2, 3.4], [2.1, 5.8], [-3, -6.4], [3, -6.2], [-1.6, 6.6]] as const).map(([along, aside], i): Piece => ({ asset: "brush_tree", at: onStreet(along, aside), turn: i * 1.3, scale: [1, 0.85 + (i % 3) * 0.2, 1] })),
    ...([[-6.3, 0.9, 0.5], [-3.6, -0.7, 2.4], [0.8, 0.6, 3.4], [3.6, -0.9, 0.2]] as const).map(([along, aside, turn], i): Piece => ({ asset: "painted_folk", at: onStreet(along, aside), turn, tint: COATS[i]! })),
    { asset: "painted_folk", at: [ground[0] + 4.1, 0.1, out - 9.3], turn: 2.2, pitch: -QUARTER, tint: COATS[1] },
    { asset: "empty_base", at: [-2.2, 0, out - 4.7], turn: Math.PI - 0.5 },
    ...[-2, -1, 0, 1].map((i): Piece => ({ asset: "rails", at: [i * STATION.bay - 8, 1.1, out] })),
    { asset: "toy_coach", at: [-14, 1.1, out] },
  ];
}
