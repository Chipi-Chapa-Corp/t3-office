import type { Piece } from "../../venues/venue.ts";
import type { Quad } from "../../world/plan.ts";
import { seeded } from "../../world/random.ts";
import { CEILING, EARTH_TILE, FLOOR_TILE, PENDANT } from "./sizes.ts";
import { LAST_LETTER, LETTERS, typedOn } from "./paper.ts";
import { quadOf, type ShiftPlan, TYPISTS, WALL, type WallRun } from "./shiftPlan.ts";
import type { RoomBelow } from "./sketch.ts";

const PANEL = 2.4;
const QUARTER = Math.PI / 2;
const EARTHS = ["earth_plain", "earth_roots", "earth_plain", "earth_bones", "earth_roots", "earth_plain"] as const;
export const RIM_ROPE = 1;
export const BRIDGE = { out: -2, wide: 1 } as const;
export const PIT = 9;

const inside = ({ x0, x1, z0, z1 }: Quad, [across, , out]: Piece["at"]) => across > x0 && across < x1 && out > z0 && out < z1;

function cover({ x0, x1, z0, z1 }: Quad, tile: number, up: number, assetAt: (i: number) => Pick<Piece, "asset" | "turn">): Piece[] {
  const [columns, rows] = [Math.max(1, Math.round((x1 - x0) / tile)), Math.max(1, Math.round((z1 - z0) / tile))];
  const [long, wide] = [(x1 - x0) / columns, (z1 - z0) / rows];
  return Array.from({ length: columns * rows }, (_, i): Piece => {
    const { asset, turn = 0 } = assetAt(i);
    const isTurned = Math.round(turn / QUARTER) % 2 === 1;
    const [sx, sz] = isTurned ? [wide / tile, long / tile] : [long / tile, wide / tile];
    return { asset, turn, at: [x0 + ((i % columns) + 0.5) * long, up, z0 + (Math.floor(i / columns) + 0.5) * wide], scale: [sx, 1, sz] };
  });
}

function buildWall(run: WallRun): Piece[] {
  const [[ax, az], [bx, bz]] = [run.from, run.to];
  const isAlong = az === bz;
  const length = isAlong ? bx - ax : bz - az;
  const count = Math.ceil(length / PANEL);
  const turn = isAlong ? 0 : QUARTER;
  const spot = (share: number, up = 0): Piece["at"] => [ax + (bx - ax) * share, up, az + (bz - az) * share];
  return [
    ...Array.from({ length: count }, (_, i): Piece => ({ asset: "wall_panel", at: spot((i + 0.5) / count), turn, scale: [length / count, 1, 1] })),
    ...Array.from({ length: count + 1 }, (_, i): Piece => ({ asset: "wall_post", at: spot(i / count), turn })),
    ...[0, Math.PI].flatMap((side) => Array.from({ length: count }, (_, i): Piece => ({ asset: "wall_earth", at: spot((i + 0.5) / count), turn: turn + side, scale: [length / count, 1, 1] }))),
  ];
}

const withPassage = ({ quad, side }: RoomBelow, half: number): Quad => (side > 0 ? { ...quad, z0: half } : { ...quad, z1: -half });

export function dressShift(plan: ShiftPlan): { readonly pieces: Piece[]; readonly grounds: Quad[] } {
  const { office, gap, buried, walls, gates, stands, tables, urn, crank, sitter, furniture } = plan;
  const { length, half } = office;
  const random = seeded(Math.round(length * 100) + 17);
  const open = office.rooms.filter((room) => !buried.includes(room));
  const halls: Quad[] = [{ x0: 0, x1: gap[0], z0: -half, z1: half }, { x0: gap[1], x1: length, z0: -half, z1: half }];
  const rooms = open.map((room) => withPassage(room, half));
  const isSeen = (run: WallRun) => {
    const wall = quadOf(run);
    return [{ x0: 0, x1: length, z0: -half, z1: half }, ...rooms].some((quad) => wall.x0 <= quad.x1 + WALL.thick && wall.x1 >= quad.x0 - WALL.thick && wall.z0 <= quad.z1 + WALL.thick && wall.z1 >= quad.z0 - WALL.thick);
  };
  const earth = () => ({ asset: EARTHS[Math.floor(random() * EARTHS.length)]!, turn: Math.floor(random() * 4) * QUARTER });
  const rims = [gap[0], gap[1]].flatMap((at, i): Piece[] => {
    const facing = i === 0 ? QUARTER : -QUARTER;
    return [
      ...Array.from({ length: 6 }, (_, n): Piece => ({ asset: "broken_edge", at: [at, 0, (n - 2.5) * (half / 3)], turn: facing, scale: [half / 3, 1, 1] })),
      ...[-1, 1].flatMap((side): Piece[] => (side < 0 ? [] : [{ asset: "rope_rail", at: [at + (i === 0 ? -0.12 : 0.12), 0, 2.05], turn: QUARTER, scale: [1.5, 1, 1] }])),
    ];
  });
  const depth = gap[1] - gap[0];
  return {
    grounds: [...halls, ...rooms],
    pieces: [
      ...halls.flatMap((quad) => cover(quad, FLOOR_TILE, 0, () => ({ asset: "floor_tile" }))),
      ...rooms.flatMap((quad) => cover(quad, FLOOR_TILE, 0, () => ({ asset: "room_floor" }))),
      ...cover({ x0: 0, x1: length, z0: -half, z1: half }, EARTH_TILE, CEILING, earth),
      ...rooms.flatMap((quad) => cover(quad, EARTH_TILE, CEILING, earth)),
      ...walls.filter(isSeen).flatMap(buildWall),
      ...buried.filter(({ door }) => door[1] < gap[0] || door[0] > gap[1]).map(({ door, side }): Piece => ({ asset: "buried_door", at: [(door[0] + door[1]) / 2, 0, side * (half + 0.55)], turn: side > 0 ? Math.PI : 0, scale: [(door[1] - door[0]) / 1.2, 1, 1] })),
      ...rims,
      ...[-1, 1].map((side): Piece => ({ asset: "pit_wall", at: [(gap[0] + gap[1]) / 2, -0.1, side * half], turn: side > 0 ? Math.PI : 0, scale: [depth / 4, 1, 1] })),
      ...[gap[0], gap[1]].map((at, i): Piece => ({ asset: "pit_wall", at: [at, -0.6, 0], turn: i === 0 ? QUARTER : -QUARTER, scale: [half / 2, 1, 1] })),
      { asset: "lift_cage", at: [0, 0, 0], turn: QUARTER },
      ...gates.map((gate): Piece => ({ asset: "gate_slot", at: [gate, 0, 0], turn: QUARTER })),
      ...Object.values(stands).map(([across, out]): Piece => ({ asset: "prints", at: [across, 0, out], turn: QUARTER })),
      ...tables.flatMap(([across, out]): Piece[] => [{ asset: "typing_table", at: [across, 0, out], turn: -QUARTER }, { asset: "typewriter", at: [across, 1.003, out], turn: -QUARTER }, { asset: "pendant", at: [across, PENDANT, out] }]),
      { asset: "urn", at: [urn[0], 0, urn[1]] },
      { asset: "crank_post", at: [crank[0], 0, crank[1]], turn: -QUARTER },
      { asset: "cable", at: [(gap[0] + gap[1]) / 2, 2.72, 0], scale: [depth + 1.4, 1, 1] },
      { asset: "staff_board", at: [gates[0] - 0.5, 2.62, 0], turn: -QUARTER },
      { asset: "old_desk", at: [sitter[0] + 1.02, 0, sitter[1]], turn: -QUARTER },
      { asset: "old_chair", at: [sitter[0], 0, sitter[1]], turn: -QUARTER },
      { asset: "typewriter", at: [sitter[0] + 0.85, 0.76, sitter[1]], turn: -QUARTER },
      ...typedOn([sitter[0] + 0.85, 0.76, sitter[1]], LAST_LETTER),
      ...TYPISTS.flatMap((typist, i) => typedOn([tables[i]![0], 1.003, tables[i]![1]], LETTERS[typist]!)),
      { asset: "desk_lamp", at: [sitter[0] + 1.05, 0.76, sitter[1] - 0.72], turn: -QUARTER },
      { asset: "clock_face", at: [length - WALL.thick / 2, 2.35, sitter[1]], turn: -QUARTER },
      { asset: "mop", at: [length - 0.35, 0, half - 0.5], turn: -QUARTER },
      ...[...furniture, ...office.desks].filter(({ at }) => !buried.some(({ quad }) => inside(quad, at))),
    ],
  };
}
