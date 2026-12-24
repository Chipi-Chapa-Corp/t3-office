import { type Collider, createCollider, distanceToCollider, placeSolids, WORLD_SCALE } from "@t3-office/protocol";
import type { Block } from "../../elsewhere/elsewhere.ts";
import type { Piece } from "../../venues/venue.ts";
import type { Quad } from "../../world/plan.ts";
import { Reach, type Spot } from "./reach.ts";
import { SHEET_SOLIDS } from "./covered.ts";
import type { OfficeBelow, RoomBelow } from "./sketch.ts";

const LEAST = { lobby: 6.7, pair: 7, coffee: 6, brink: 1.8, gap: 5.4, typists: 8.8 } as const;
const MOST_SPARE = { lobby: 4, pair: 19, coffee: 3, gap: 2.6 } as const;
const SHARE = { lobby: 0.15, pair: 0.5, coffee: 0.1, gap: 0.1 } as const;
const SLIDES = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 2.5, -2.5, 3, -3, 3.5, -3.5, 4] as const;
const DOOR_ROOM = 0.5;
const PASSAGE = 0.2;
const ROOM_TO_STAND = 0.6;
const INTO_ROOM = [[0, 1.6], [0, 1.1], [0.7, 1.1], [-0.7, 1.1], [0, 2.2], [1.4, 1.1], [-1.4, 1.1]] as const;
export const WALL = { thick: 0.24, high: 2.11 } as const;
export const DECK = { long: 2, wide: 2.2 } as const;
export const SIZE = { urn: [1, 0.6], table: [0.6, 1.1], crank: [0.4, 0.5] } as const;
export const LIFT = { wide: 1.7, deep: 1.7 } as const;
const TALL = 2;

export const PAIR = ["q", "r"] as const;
export const TYPISTS = ["w", "x", "y", "z"] as const;
export type Stand = "p" | (typeof PAIR)[number] | "c" | (typeof TYPISTS)[number];

export interface WallRun {
  readonly from: Spot;
  readonly to: Spot;
}

export interface ShiftPlan {
  readonly office: OfficeBelow;
  readonly gates: readonly [number, number, number];
  readonly gap: readonly [from: number, to: number];
  readonly stands: Readonly<Record<Stand, Spot>>;
  readonly urn: Spot;
  readonly clerks: readonly Spot[];
  readonly tables: readonly Spot[];
  readonly crank: Spot;
  readonly sitter: Spot;
  readonly walls: readonly WallRun[];
  readonly buried: readonly RoomBelow[];
  readonly visitor: Spot;
  readonly fittings: readonly Quad[];
  readonly extent: Quad;
  readonly furniture: readonly Piece[];
}

const boxOf = ([across, out]: Spot, [long, wide]: readonly [number, number]): Quad => ({ x0: across - long / 2, x1: across + long / 2, z0: out - wide / 2, z1: out + wide / 2 });
export const solid = ({ x0, x1, z0, z1 }: Quad): Collider =>
  createCollider((x0 + x1) / 2 / WORLD_SCALE, (z0 + z1) / 2 / WORLD_SCALE, (x1 - x0) / 2 / WORLD_SCALE, (z1 - z0) / 2 / WORLD_SCALE, TALL);

export const blockOf = ({ x0, x1, z0, z1 }: Quad, high: number): Block => ({ from: [x0, 0, z0], to: [x1, high, z1] });

export function collideSheet({ asset, at, turn = 0, scale = [1, 1, 1] }: Piece): Collider[] {
  return placeSolids([{ model: asset, x: at[0], y: at[1], z: at[2], rotY: turn, sx: scale[0], sy: scale[1], sz: scale[2] }], SHEET_SOLIDS);
}

type Stretch = readonly [from: number, to: number];

function cut(from: number, to: number, holes: readonly Stretch[]): [number, number][] {
  return holes.reduce<[number, number][]>((runs, [a, b]) => runs.flatMap(([x, y]): [number, number][] => [[x, Math.min(y, a)], [Math.max(x, b), y]]).filter(([x, y]) => y > x), [[from, to]]);
}

function raiseWalls({ length, half, rooms }: OfficeBelow, buried: readonly RoomBelow[], [brink, edge]: Stretch): WallRun[] {
  const isFilled = ({ door }: RoomBelow) => door[1] < brink || door[0] > edge;
  const openingOf = (room: RoomBelow): Stretch => (buried.includes(room) ? room.door : [room.quad.x0, room.quad.x1]);
  const alongHall = ([-1, 1] as const).flatMap((side) =>
    cut(0, length, rooms.filter((room) => room.side === side && (!buried.includes(room) || isFilled(room))).map(openingOf)).map(([a, b]): WallRun => ({ from: [a, side * half], to: [b, side * half] })),
  );
  const ofRooms = rooms.flatMap(({ quad, door, side }): WallRun[] => {
    const [near, far] = side > 0 ? [quad.z0, quad.z1] : [quad.z1, quad.z0];
    return [
      ...[quad.x0, quad.x1].map((x): WallRun => ({ from: [x, Math.min(side * half, far)], to: [x, Math.max(side * half, far)] })),
      { from: [quad.x0, far], to: [quad.x1, far] },
      ...cut(quad.x0, quad.x1, [door]).map(([a, b]): WallRun => ({ from: [a, near], to: [b, near] })),
    ];
  });
  return [...alongHall, ...ofRooms, { from: [0, -half], to: [0, -LIFT.wide / 2] }, { from: [0, LIFT.wide / 2], to: [0, half] }, { from: [length, -half], to: [length, half] }];
}

export function quadOf({ from, to }: WallRun): Quad {
  const thick = WALL.thick / 2;
  const isAlong = from[1] === to[1];
  return { x0: from[0] - (isAlong ? 0 : thick), x1: to[0] + (isAlong ? 0 : thick), z0: from[1] - (isAlong ? thick : 0), z1: to[1] + (isAlong ? thick : 0) };
}

const clears = (rooms: readonly RoomBelow[], from: number, to: number) => rooms.every(({ door }) => door[1] + DOOR_ROOM <= from || door[0] - DOOR_ROOM >= to);

function slide(rooms: readonly RoomBelow[], wanted: number, width: number, least: number, most: number): number {
  const spots = SLIDES.map((by) => wanted + by).filter((at) => at >= least && at + width <= most);
  return spots.find((at) => clears(rooms, at, at + width)) ?? wanted;
}

function cutHall({ length, rooms }: OfficeBelow): { readonly gates: readonly [number, number, number]; readonly gap: readonly [number, number] } {
  const spare = length - LEAST.lobby - LEAST.pair - LEAST.coffee - LEAST.brink - LEAST.gap - LEAST.typists;
  const long = (part: keyof typeof SHARE) => LEAST[part] + Math.min(MOST_SPARE[part], Math.max(0, spare) * SHARE[part]);
  const wide = long("gap");
  const beforeGap = length - LEAST.typists - wide - LEAST.brink;
  const first = slide(rooms, long("lobby"), 0, LEAST.lobby, beforeGap - LEAST.coffee - LEAST.pair);
  const second = slide(rooms, first + long("pair"), 0, first + LEAST.pair, beforeGap - LEAST.coffee);
  const third = slide(rooms, second + long("coffee"), 0, second + LEAST.coffee, beforeGap);
  const from = slide(rooms, third + LEAST.brink, wide, third + LEAST.brink, length - LEAST.typists);
  return { gates: [first, second, third], gap: [from, from + wide] };
}

function standsForTwo(rooms: readonly RoomBelow[], desks: readonly Collider[], from: number, to: number, half: number): readonly [Spot, Spot] {
  const inRooms = rooms
    .filter(({ door, isJanitors }) => !isJanitors && door[0] - PASSAGE > from && door[1] + PASSAGE < to)
    .flatMap(({ door, quad, side }): Spot[] => {
      const spots = INTO_ROOM.map(([aside, deep]): Spot => [(door[0] + door[1]) / 2 + aside, side > 0 ? quad.z0 + deep : quad.z1 - deep]);
      const free = spots.find(([across, out]) => across > quad.x0 + 0.6 && across < quad.x1 - 0.6 && desks.every((desk) => distanceToCollider(desk, across / WORLD_SCALE, out / WORLD_SCALE) * WORLD_SCALE > ROOM_TO_STAND));
      return free ? [free] : [];
    });
  const inHall: readonly Spot[] = [[from + 1.4, -half + 1], [to - 1.8, half - 1]];
  const [first = inHall[0]!, second = inHall[1]!] = inRooms;
  return [first, second];
}

export function planShift(office: OfficeBelow): ShiftPlan {
  const { length, half, rooms } = office;
  const { gates, gap } = cutHall(office);
  const [first, second, third] = gates;
  const zones = [[0, first], [first, second], [second, third], [third, gap[0]], [gap[1], length]] as const;
  const isOpen = ({ door }: RoomBelow) => zones.some(([from, to]) => door[0] - PASSAGE > from && door[1] + PASSAGE < to);
  const open = rooms.filter(isOpen);
  const buried = rooms.filter((room) => !isOpen(room));
  const desks = office.desks.flatMap(collideSheet);
  const [q, r] = standsForTwo(open, desks, first, second, half);
  const rows = [length - 8, length - 5.6] as const;
  const stands: ShiftPlan["stands"] = { p: [1.8, half - 1.1], q, r, c: [gap[0] - 1.05, half - 0.9], w: [rows[0], -1.5], x: [rows[0], 1.5], y: [rows[1], -1.5], z: [rows[1], 1.5] };
  const urn: Spot = [second + 1.4, -half + 0.55];
  const clerks = [-1.3, 0, 1.3].map((out): Spot => [third - 0.75, out]);
  const tables = TYPISTS.map((typist): Spot => [stands[typist][0] + 0.85, stands[typist][1]]);
  const crank: Spot = [gap[0] - 0.25, half - 0.9];
  const sitter: Spot = [length - 3.5, 0.7];
  const walls = raiseWalls(office, buried, gap);
  const visitor: Spot = [length - 4.6, 0];
  const fittings: Quad[] = [
    boxOf(urn, SIZE.urn),
    ...tables.map((table) => boxOf(table, SIZE.table)),
    boxOf(crank, SIZE.crank),
    { x0: length - 3.9, x1: length - 1.5, z0: -0.4, z1: 1.8 },
  ];
  const reserved: Quad[] = [
    ...fittings,
    { x0: length - 3, x1: length - 0.4, z0: -half, z1: -1.2 },
    { x0: third - 1.2, x1: third + 0.15, z0: -half, z1: half },
    ...[first, second].map((gate) => ({ x0: gate - 0.15, x1: gate + 0.15, z0: -half, z1: half })),
    { x0: gap[0], x1: gap[1], z0: -half, z1: half },
    ...buried.map(({ door, quad, side }) => ({ x0: door[0], x1: door[1], z0: side > 0 ? half : quad.z1 - 0.4, z1: side > 0 ? quad.z0 + 0.4 : -half })),
  ];
  const places: readonly (readonly Spot[])[] = [
    [[1, 0], stands.p, [first - 0.7, 0]],
    [[first + 0.7, 0], stands.q, stands.r, [second - 0.7, 0]],
    [[second + 0.7, 0], [second + 1.4, -half + 1.4], ...clerks.map(([at, out]): Spot => [at - 1, out])],
    [[third + 0.7, 0], stands.c, [gap[0] - 0.6, 0]],
    [[gap[1] + 0.7, 0], ...TYPISTS.map((typist) => stands[typist]), visitor],
  ];
  const all = [...rooms.map(({ quad }) => quad), { x0: 0, x1: length, z0: -half, z1: half }];
  const extent = { x0: Math.min(...all.map(({ x0 }) => x0)), x1: Math.max(...all.map(({ x1 }) => x1)), z0: Math.min(...all.map(({ z0 }) => z0)), z1: Math.max(...all.map(({ z1 }) => z1)) };
  const reach = new Reach(extent, [...[...walls.map(quadOf), ...reserved].map(solid), ...desks]);
  const fits = reach.keepOpen(places);
  const inTheWay = reserved.map(solid);
  const furniture = office.furniture.filter((piece) => {
    const solids = collideSheet(piece);
    return !solids.some((one) => inTheWay.some((other) => touches(one, other))) && fits(solids);
  });
  return { office, gates, gap, stands, urn, clerks, tables, crank, sitter, visitor, fittings, extent, walls, buried, furniture };
}

function touches(a: Collider, b: Collider): boolean {
  return Math.abs(a.x - b.x) < a.reachX + b.reachX && Math.abs(a.y - b.y) < a.reachY + b.reachY;
}

export const travelOf = ({ gap }: ShiftPlan): number => gap[1] - gap[0] - DECK.long;
