import type { RoomLight } from "../../venues/venue.ts";
import type { Block } from "../../elsewhere/elsewhere.ts";
import { type FloorPiece, flat } from "../../world/floors.ts";
import type { Quad } from "../../world/plan.ts";
import type { Vec } from "../../world/sculptor.ts";
import { BARREL, CABINET, FILE, HALL, KEEPER } from "./sizes.ts";
import { type Fitted, placeOf, type Spot, type Wall, WALLS } from "./walls.ts";

const QUARTER = Math.PI / 2;
const { half, near, end, tile } = HALL;

export interface Barrel {
  readonly wall: Wall;
  readonly deep: number;
}

export const BARRELS: readonly Barrel[] = [{ wall: 0, deep: 16 }, { wall: 1, deep: 38 }, { wall: 2, deep: 46 }];
export const ISLANDS = [[near, 26], [10, 42], [34, end], [42, end]] as const;
export const CHASM = { from: -4, to: 4 } as const;
export const NOTCH = { from: 50, to: 54 } as const;
const HOLES: readonly (readonly (readonly [from: number, to: number])[])[] = [[[26, 34]], [[2, 10], [42, 50]], [[26, 34]], [[34, 42]]];
const FAR = { tile: 16, count: 12, below: 13 } as const;
const PANELS = ["drawers_a", "drawers_b", "drawers_c"] as const;

const isHole = (wall: Wall, aside: number, deep: number): boolean =>
  HOLES[wall]!.some(([from, to]) => deep > from && deep < to) || (wall === 3 && deep > 42 && ((aside > CHASM.from && aside < CHASM.to) || (aside < CHASM.from && deep > NOTCH.from && deep < NOTCH.to)));

const TILES = WALLS.flatMap((wall) => [-6, -2, 2, 6].flatMap((aside) => Array.from({ length: (end - near) / tile }, (_, i) => ({ wall, aside, deep: near + (i + 0.5) * tile }))));

export const PANELLING: readonly Fitted[] = [
  ...TILES.filter(({ wall, aside, deep }) => !isHole(wall, aside, deep)).map(({ wall, aside, deep }): Fitted => ({ asset: PANELS[Math.abs(wall * 5 + aside * 3 + deep * 7) % 3]!, wall, at: [aside, 0, deep], isLying: true })),
];

export const BEHIND_YOU: readonly Fitted[] = [-6, -2, 2, 6].flatMap((aside) => [2, 6, 10, 14].filter((up) => !(aside === 2 && up === 2)).map((up): Fitted => ({ asset: PANELS[Math.abs(aside + up) % 3]!, wall: 0, at: [aside, up, near] })));
export const BELOW: readonly Fitted[] = WALLS.flatMap((wall) => [0, 16, 32, 48, 64].map((deep): Fitted => ({ asset: "drawers_far", wall, at: [0, -FAR.below, deep], isLying: true })));
export const BEYOND: readonly Fitted[] = WALLS.flatMap((wall) => Array.from({ length: FAR.count }, (_, i): Fitted => ({ asset: "drawers_far", wall, at: [0, 0, end + (i + 0.5) * FAR.tile], isLying: true })));

export interface Carpet extends Quad {
  readonly wall: Wall;
}

const carpet = (wall: Wall, x0: number, x1: number, z0: number, z1: number): Carpet => ({ wall, x0, x1, z0, z1 });

export const CARPETS: readonly Carpet[] = [
  carpet(0, -1.2, 1.2, near, 22),
  carpet(0, 1.2, half, 17.6, 20),
  carpet(0, 5.4, half, 12, 17.6),
  carpet(0, -7.4, -1.2, 1, 3.4),
  carpet(1, -half, -5.4, 11, 19.4),
  carpet(1, -5.4, 7.4, 17, 19.4),
  carpet(1, 4.6, 7.4, 19.4, 31.2),
  carpet(1, -1.4, 4.6, 28.8, 31.2),
  carpet(1, -1.4, 1.4, 31.2, 36.4),
  carpet(1, 1.4, half, 34.6, 41.4),
  carpet(2, -half, -5.4, 35, 42.4),
  carpet(2, -5.4, half, 40, 42.4),
  carpet(2, 5, half, 42.4, 49.8),
  carpet(2, -1.2, 1.2, 42.4, 61),
  carpet(2, -7.4, -1.2, 58, 60.4),
  carpet(3, -half, CHASM.from, 42.4, NOTCH.from),
  carpet(3, -half, CHASM.from, NOTCH.to, 61),
  carpet(3, CHASM.to, half, 42.4, 61),
];

export const isOnCarpet = (wall: Wall, aside: number, deep: number): boolean => CARPETS.some((quad) => quad.wall === wall && aside > quad.x0 - 0.25 && aside < quad.x1 + 0.25 && deep > quad.z0 - 0.25 && deep < quad.z1 + 0.25);

const CARPET_TILE = 1.2;
const CARPETING: readonly Fitted[] = CARPETS.flatMap(({ wall, x0, x1, z0, z1 }) => {
  const isAlong = z1 - z0 >= x1 - x0;
  const [long, wide] = isAlong ? [z1 - z0, x1 - x0] : [x1 - x0, z1 - z0];
  const count = Math.max(1, Math.round(long / 4));
  return Array.from({ length: count }, (_, i): Fitted => {
    const along = ((i + 0.5) / count) * long;
    return { asset: "carpet", wall, at: isAlong ? [(x0 + x1) / 2, 0.012, z0 + along] : [x0 + along, 0.014, (z0 + z1) / 2], spin: isAlong ? 0 : QUARTER, scale: [wide / CARPET_TILE / 2, 1, long / count / 4] };
  });
});

interface Case extends Barrel {
  readonly aside: number;
  readonly isAcross?: boolean;
}

const row = (wall: Wall, aside: number, from: number, count: number): Case[] => Array.from({ length: count }, (_, i) => ({ wall, aside, deep: from + (i + 0.5) * CABINET.long }));
const rank = (wall: Wall, from: number, deep: number, count: number): Case[] => Array.from({ length: count }, (_, i) => ({ wall, aside: from + (i + 0.5) * CABINET.long, deep, isAcross: true }));

export const CASES: readonly Case[] = [
  ...row(0, -5, 6, 4), ...row(0, 4.2, 4, 3),
  ...row(1, -2.4, 20.4, 4), ...row(1, 2.4, 20.4, 4),
  ...rank(1, -half, 32.6, 3), ...rank(1, 2, 32.6, 3),
  ...row(2, 3.2, 44, 6), ...row(2, -4, 46, 4),
];

export const DESKS: readonly (Barrel & { readonly aside: number; readonly spin: number })[] = [
  { wall: 0, aside: -3.4, deep: 16.5, spin: 0 }, { wall: 0, aside: 5.6, deep: 23.6, spin: QUARTER },
  { wall: 1, aside: -6.4, deep: 27.6, spin: 0 }, { wall: 1, aside: -4.6, deep: 38.4, spin: 2.6 },
  { wall: 2, aside: -6, deep: 53.6, spin: -QUARTER }, { wall: 2, aside: 2.6, deep: 38, spin: 0.4 },
  { wall: 3, aside: 6.6, deep: 45.6, spin: Math.PI },
];

export const TALL_LAMPS: readonly Fitted[] = [
  ...([[0, -2, 4], [0, 3.4, 21.6], [1, 3.6, 18.4], [1, 3.6, 25], [1, -3.6, 30.4], [1, 0.4, 40.4], [2, 0, 43.4], [2, 7.4, 43.4], [2, -2, 60.6], [3, -7.2, 57], [3, 4.8, 49]] as const).map(([wall, aside, deep]): Fitted => ({ asset: "tall_lamp", wall, at: [aside, 0, deep] })),
];

export const LEVERS: readonly (Barrel & { readonly aside: number })[] = [{ wall: 0, aside: -6.4, deep: 2.2 }, { wall: 2, aside: -6.4, deep: 59.2 }];
export const BELL_POSTS: readonly (Barrel & { readonly aside: number })[] = [{ wall: 1, aside: -5.6, deep: 20.2 }, { wall: 2, aside: 5.9, deep: 48.9 }];
export const GOAL = { wall: 3, aside: half, deep: 57 } as const;

const barrels = BARRELS.map(({ wall, deep }): Fitted => ({ asset: "barrel", wall, at: [half - BARREL.middle, BARREL.middle, deep] }));

const rails = (wall: Wall, aside: number, from: number, to: number): Fitted[] => {
  const count = Math.max(1, Math.round((to - from) / 4));
  return Array.from({ length: count }, (_, i): Fitted => ({ asset: "rail", wall, at: [aside, 0, from + ((i + 0.5) * (to - from)) / count], spin: QUARTER, scale: [(to - from) / count / 4, 1, 1] }));
};
const railAcross = (wall: Wall, deep: number, from: number = -half, to: number = half): Fitted[] => {
  const count = Math.max(1, Math.round((to - from) / 4));
  return Array.from({ length: count }, (_, i): Fitted => ({ asset: "rail", wall, at: [from + ((i + 0.5) * (to - from)) / count, 0, deep], scale: [(to - from) / count / 4, 1, 1] }));
};

const RAILS: readonly Fitted[] = [
  ...railAcross(0, 25.8), ...railAcross(1, 10.2), ...railAcross(1, 41.8), ...railAcross(2, 34.2), ...railAcross(2, 61.8), ...railAcross(3, 42.2, -half, CHASM.from), ...railAcross(3, 42.2, CHASM.to, half), ...railAcross(3, 61.8, -half, CHASM.from), ...railAcross(3, 61.8, CHASM.to, half),
  ...rails(3, CHASM.from - 0.15, 42.2, NOTCH.from), ...rails(3, CHASM.from - 0.15, NOTCH.to, 61.8), ...rails(3, CHASM.to + 0.15, 42.2, NOTCH.from), ...rails(3, CHASM.to + 0.15, NOTCH.to, 61.8),
];

export const FITTINGS_OF_HALL: readonly Fitted[] = [
  ...PANELLING, ...BEHIND_YOU, ...BELOW, ...CARPETING, ...RAILS, ...barrels, ...TALL_LAMPS,
  { asset: "way_in", wall: 0, at: [2, 0, near] },
  ...CASES.map(({ wall, aside, deep, isAcross }, i): Fitted => ({ asset: i % 3 === 1 ? "cabinet_open" : "cabinet", wall, at: [aside, 0, deep], spin: isAcross ? (i % 2) * Math.PI : QUARTER * (aside < 0 ? 1 : -1) })),
  ...DESKS.map(({ wall, aside, deep, spin }, i): Fitted => ({ asset: i % 2 ? "reading_desk" : "reading_desk_busy", wall, at: [aside, 0, deep], spin })),
  ...BELL_POSTS.map(({ wall, aside, deep }): Fitted => ({ asset: "bell_post", wall, at: [aside, 0, deep] })),
  ...LEVERS.map(({ wall, aside, deep }): Fitted => ({ asset: "lever_stand", wall, at: [aside, 0, deep], spin: QUARTER })),
  { asset: "ladder", wall: 0, at: [-half + 0.1, 0, 21], spin: QUARTER }, { asset: "ladder", wall: 1, at: [half - 0.1, 0, 22], spin: -QUARTER }, { asset: "ladder", wall: 2, at: [half - 0.1, 0, 57], spin: -QUARTER },
  { asset: "mop", wall: 0, at: [6.9, 0, 3.2] },
];

const solid = (wall: Wall, [x0, y0, z0]: Spot, [x1, y1, z1]: Spot): Block => ({ from: placeOf(wall, [x0, y0, z1]), to: placeOf(wall, [x1, y1, z0]) });
const upright = (wall: Wall, aside: number, deep: number, wide: number, long: number, high: number): Block => solid(wall, [aside - wide / 2, 0, deep - long / 2], [aside + wide / 2, high, deep + long / 2]);
const RAIL_HIGH = 1.1;

export const HALL_WALLS: readonly Block[] = [
  ...WALLS.flatMap((wall) => {
    const [from, to] = ISLANDS[wall]!;
    return [solid(wall, [-half - 0.4, 0, from - 1], [-half, 4, to + 1]), solid(wall, [half, 0, from - 1], [half + 0.4, 4, to + 1]), solid(wall, [-half, 0, from - 0.4], [half, 4, from + 0.2]), solid(wall, [-half, 0, to - 0.25], [half, 4, to + 0.4])];
  }),
  ...CASES.map(({ wall, aside, deep, isAcross }) => (isAcross ? upright(wall, aside, deep, CABINET.long, CABINET.deep, CABINET.high) : upright(wall, aside, deep, CABINET.deep, CABINET.long, CABINET.high))),
  ...DESKS.map(({ wall, aside, deep, spin }) => (Math.abs(Math.sin(spin)) > 0.8 ? upright(wall, aside, deep, 0.8, 1.5, 0.8) : upright(wall, aside, deep, 1.5, 0.8, 0.8))),
  ...[...BELL_POSTS, ...LEVERS].map(({ wall, aside, deep }) => upright(wall, aside, deep, 0.36, 0.36, 1.2)),
  ...BARRELS.flatMap(({ wall, deep }) => {
    const edge = half - 2 * BARREL.middle;
    return [solid(wall, [edge - 0.1, 0, deep - BARREL.long / 2], [edge + 0.08, 2.6, deep + BARREL.long / 2]), solid(((wall + 1) % 4) as Wall, [-edge - 0.08, 0, deep - BARREL.long / 2], [-edge + 0.1, 2.6, deep + BARREL.long / 2])];
  }),
  ...[CHASM.from - 0.1, CHASM.to + 0.1].flatMap((aside) => [solid(3, [aside - 0.1, 0, 42], [aside + 0.1, RAIL_HIGH, NOTCH.from + 0.3]), solid(3, [aside - 0.1, 0, NOTCH.to - 0.3], [aside + 0.1, RAIL_HIGH, end])]),
  solid(3, [CHASM.from, 0, NOTCH.from + 0.1], [CHASM.to, RAIL_HIGH, NOTCH.from + 0.3]), solid(3, [CHASM.from, 0, NOTCH.to - 0.3], [CHASM.to, RAIL_HIGH, NOTCH.to - 0.1]),
];

export const CROSSING: Block = solid(3, [CHASM.to - 0.05, 0, NOTCH.from], [CHASM.to + 0.25, RAIL_HIGH, NOTCH.to]);
export const ONTO_HIM: Block = solid(3, [-half, 0, NOTCH.from - 0.05], [CHASM.from, RAIL_HIGH, NOTCH.to + 0.05]);
export const IN_THE_GAP: Block = solid(1, [-KEEPER.wide / 2 - 0.3, 0, 31.8], [KEEPER.wide / 2 + 0.3, 4, 33.4]);

const quadOf = (wall: Wall, x0: number, x1: number, z0: number, z1: number): Quad => ({ x0: wall * HALL.apart + x0, x1: wall * HALL.apart + x1, z0: -z1, z1: -z0 });

export const HALL_FLOORS: readonly FloorPiece[] = [
  ...([0, 1, 2] as const).map((wall) => flat(quadOf(wall, -half, half, ...ISLANDS[wall]), 0)),
  flat(quadOf(3, -half, CHASM.from, 42, NOTCH.from), 0), flat(quadOf(3, -half, CHASM.from, NOTCH.to, end), 0), flat(quadOf(3, CHASM.to, half, 42, end), 0),
];
export const BRIDGE: FloorPiece = flat(quadOf(3, -half, CHASM.to, NOTCH.from, NOTCH.to), 0.03);

interface HallLight extends Pick<RoomLight, "reach" | "color" | "strength"> {
  readonly wall: Wall;
  readonly at: Spot;
}

const HALL_LIGHTS: readonly HallLight[] = [
  ...TALL_LAMPS.map(({ wall, at: [aside, , deep] }): HallLight => ({ wall, at: [aside, 3.7, deep], reach: 13, color: 0xc9dcdf, strength: 11 })),
  ...DESKS.map(({ wall, aside, deep }): HallLight => ({ wall, at: [aside, 1.25, deep], reach: 6, color: 0xffa44e, strength: 3.4 })),
  ...BARRELS.map(({ wall, deep }): HallLight => ({ wall, at: [half - BARREL.middle, BARREL.middle + 0.35, deep], reach: 5, color: 0xffb869, strength: 2.6 })),
];
export const LIGHTS_PER_WALL = HALL_LIGHTS.length;

export function lightsSeenFrom(from: Wall): RoomLight[] {
  return HALL_LIGHTS.map(({ wall, at: [aside, up, deep], ...light }): RoomLight => {
    const angle = (wall - from) * QUARTER;
    const [x, y] = [aside, up - half];
    return { ...light, at: placeOf(from, [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle) + half, deep]) };
  });
}

export const CARD_SPOTS: readonly { readonly at: Vec; readonly turn: number }[] = Array.from({ length: 8 }, (_, i) => {
  const side = i % 2 ? 1 : -1;
  return { at: [FILE.across + side * (FILE.wide / 2 - 0.05), 1.62, -1.9 - Math.floor(i / 2) * 2.15], turn: -side * QUARTER };
});
