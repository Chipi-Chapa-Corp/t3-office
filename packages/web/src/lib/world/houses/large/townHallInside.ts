import { type Finish, fromLeft, type Opening } from "../../masonry.ts";
import type { Quad } from "../../plan.ts";
import type { Site } from "../../site.ts";
import { LINING } from "./hallWindows.ts";
import { BELL_HATCH, CLOCK_HATCH, DIAL, INSIDE, SLAB, SLITS, STAIRWELL, STOREYS, TOWER, TOWER_DOOR, TOWER_FOOT, TOWER_INSIDE, TOWN_HALL } from "./townHallPlan.ts";
import { FACES, FOOT } from "./townHallWalls.ts";
import { around } from "./turning.ts";

const PLASTER = 0xd9cdb0;
const OAK = 0x9a6b42;
const MARBLE = 0xcfc4ae;
const PAINTED_BRICK = 0xb98a6c;
const SKIM = 0.004;
const TRIM = { skirting: 0.18, casing: 0.14, out: 0.03 } as const;
const panelled: Finish = { kind: "inside", color: PLASTER, plan: [1, 2.6, 0, 0] };
const brick: Finish = { kind: "inside", color: PAINTED_BRICK, plan: [3, 2.8, 0, 0] };

const ceilingOf = (storey: number): number => (STOREYS[storey + 1]?.y ?? STOREYS[storey]!.top) - SLAB;
const mirrored = (openings: readonly Opening[]): Opening[] => openings.map((opening) => ({ ...opening, x: -opening.x }));
const doorTo = (storey: number): Opening => ({ x: 0, y: STOREYS[storey]!.y, ...TOWER_DOOR });

export function without(whole: Quad, holes: readonly Quad[]): Quad[] {
  return holes.reduce<Quad[]>((pieces, hole) => pieces.flatMap((piece) => {
    const [x0, x1, z0, z1] = [Math.max(piece.x0, hole.x0), Math.min(piece.x1, hole.x1), Math.max(piece.z0, hole.z0), Math.min(piece.z1, hole.z1)];
    if (x0 >= x1 || z0 >= z1) return [piece];
    return [{ ...piece, z1: z0 }, { ...piece, z0: z1 }, { x0: piece.x0, x1: x0, z0, z1 }, { x0: x1, x1: piece.x1, z0, z1 }].filter((rest) => rest.x1 > rest.x0 && rest.z1 > rest.z0);
  }), [whole]);
}

function ceil({ stone }: Site, { x0, x1, z0, z1 }: Quad, y: number): void {
  stone.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], "inside", LINING, [0, 0, 0, 0]);
}

function pave({ stone }: Site, { x0, x1, z0, z1 }: Quad, y: number, kind: "planks" | "tiles", color: number): void {
  stone.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], kind, color, [2.6, 2.6, 0, 0]);
}

function laySlab(site: Site, whole: Quad, holes: readonly Quad[], top: number, kind: "planks" | "tiles"): void {
  for (const piece of without(whole, holes)) {
    const { x0, x1, z0, z1 } = piece;
    site.stone.box((x0 + x1) / 2, top - SLAB, (z0 + z1) / 2, x1 - x0, SLAB - SKIM, z1 - z0, LINING);
    ceil(site, piece, top - SLAB - SKIM);
    pave(site, piece, top, kind, kind === "planks" ? OAK : MARBLE);
  }
}

function line(site: Site, x0: number, x1: number, y0: number, y1: number, openings: readonly Opening[], finish: Finish, depth: number | null): void {
  const { stone, trim } = site;
  const inOrder = openings.toSorted(fromLeft);
  stone.pierced({ x0, x1, y0, y1 }, inOrder, finish, depth === null ? null : { depth, color: trim });
  let from = x0;
  for (const { x, w } of [...inOrder.filter(({ y }) => y === y0), { x: x1, w: 0 }]) {
    const to = x - w / 2 - (w > 0 ? TRIM.casing : 0);
    if (to > from) stone.relief((from + to) / 2, y0, to - from, TRIM.skirting, TRIM.out, OAK);
    from = x + w / 2 + TRIM.casing;
  }
  for (const { x, y, w, h, arch = 0 } of inOrder) {
    if (arch > 0) stone.archway({ x, y, w, h, arch }, TRIM.casing, TRIM.out, OAK);
    for (const side of [-1, 1]) stone.relief(x + side * (w / 2 + TRIM.casing / 2), y, TRIM.casing, h - arch, TRIM.out, OAK);
    if (arch === 0) stone.relief(x, y + h, w + TRIM.casing * 2, TRIM.casing, TRIM.out, OAK);
    if (y > y0) stone.relief(x, y - 0.06, w + TRIM.casing * 2, 0.06, 0.14, OAK);
  }
}

function lineRooms(site: Site): void {
  const { wall } = TOWN_HALL;
  STOREYS.forEach(({ y }, storey) => {
    const top = ceilingOf(storey);
    for (const { x, z, turn, w, thick, inset: [left, right], storeys } of FACES) site.within(x, 0, z, turn, () => site.within(0, 0, -thick, Math.PI, () => {
      line(site, right - w / 2, w / 2 - left, y, top, mirrored(storeys[storey]!), panelled, null);
    }));
    const { x, z, half } = TOWER;
    const behindFront = half - wall - TOWER_FOOT.z1;
    site.within(x - half, 0, z, -Math.PI / 2, () => line(site, -half, behindFront, y, top, [doorTo(storey)], panelled, wall));
    site.within(x + half, 0, z, Math.PI / 2, () => line(site, -behindFront, half, y, top, [], panelled, null));
    site.within(x, 0, z - half, Math.PI, () => line(site, -half, half, y, top, [], panelled, null));
  });
}

function lineTower(site: Site): void {
  const reach = TOWER.half - TOWN_HALL.wall;
  const levels = [...STOREYS.map(({ y }) => y), STOREYS[2].top, DIAL.from, TOWER.top];
  const front = FOOT.storeys;
  for (let level = 1; level < levels.length; level += 1) {
    const [from, to] = [levels[level - 1]!, levels[level]!];
    const storey = level - 1;
    around(site, TOWER, -reach, 4, (turn) => {
      const isFront = turn === Math.PI;
      const isDoorway = turn === Math.PI / 2 && storey < STOREYS.length;
      const openings = level === 4 ? SLITS : isFront && storey < STOREYS.length ? mirrored(front[storey]!) : isDoorway ? [doorTo(storey)] : [];
      line(site, -reach, reach, from, to, openings, brick, null);
    });
  }
}

export function raiseTownHallInside(site: Site): void {
  site.stone.indoors(() => {
    lineRooms(site);
    lineTower(site);
    pave(site, INSIDE, STOREYS[0].y, "tiles", MARBLE);
    pave(site, TOWER_INSIDE, STOREYS[0].y + SKIM, "tiles", MARBLE);
    for (const { y } of STOREYS.slice(1)) laySlab(site, INSIDE, [STAIRWELL, TOWER_FOOT], y, "planks");
    for (const piece of without(INSIDE, [TOWER_FOOT])) ceil(site, piece, ceilingOf(2));
    laySlab(site, TOWER_INSIDE, [CLOCK_HATCH], DIAL.from, "planks");
    ceil(site, { ...TOWER_INSIDE, x0: BELL_HATCH.x1 }, TOWER.top - SKIM);
    for (const piece of without({ ...TOWER_INSIDE, x1: BELL_HATCH.x1 }, [BELL_HATCH])) ceil(site, piece, TOWER.top - SKIM);
  });
}
