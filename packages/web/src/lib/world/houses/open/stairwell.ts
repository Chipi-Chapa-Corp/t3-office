import type { RaisedBlock } from "../../architecture.ts";
import { BLOCK_Y } from "../../levels.ts";
import type { Finish, Opening } from "../../masonry.ts";
import type { Building, Quad } from "../../plan.ts";
import { Site } from "../../site.ts";
import { type HousePlan, PARTITION, THICK } from "../housePlan.ts";
import { BANISTER, CLIMB, STAIR } from "../stairSize.ts";
import { layStairs, type StairLevel } from "../houseFloors.ts";
import { REVEAL } from "../house.ts";
import { BACK_REVEAL } from "../yard.ts";
import { WHITE } from "../ornaments.ts";
import { thingsIn } from "./hallThings.ts";

const PLASTER = 0xe6dcc6;
const CEILING = 0xf2ece0;
const STONE = 0xd8c7a6;
const TILES = 0x7c4a3c;
const WOOD = 0x6b4128;
const BOARDS = 0x9a6a42;
const STRIPED = 2;
const BARE = [0, 0, 0, 0] as const;
const SLAB = 0.16;
const SKIM = 0.004;
const CASING = { w: 0.08, out: 0.02 } as const;
const SKIRTING = { h: 0.12, out: 0.015 } as const;
const ASIDE = 0.03;
const BALUSTER = 0.94;
const GUARD = 0.86;
const NOSING = 0.028;
const STRING = { w: 0.34, thick: 0.02 } as const;
const CHAIR_RAIL = { y: 0.95, h: 0.055, out: 0.03 } as const;
const PRINTS = ["hall_print_hills", "hall_print_town", "hall_print_sea"] as const;
const OWN_MATS = ["hall_flat_mat_red", "hall_flat_mat_green", "hall_flat_mat_blue"] as const;
const CUPBOARD = { w: 0.6, h: 1.5, casing: 0.06 } as const;
const HALF_PI = Math.PI / 2;

const wainscot = (color: number): Finish => ({ kind: "inside", color, plan: [STRIPED, 0, 0, 0] });

interface Face {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly length: number;
}

function facesOf({ x0, x1, z0, z1 }: Quad): Readonly<Record<"back" | "front" | "left" | "right", Face>> {
  return {
    back: { x: x0, z: z0, turn: 0, length: x1 - x0 },
    front: { x: x1, z: z1, turn: Math.PI, length: x1 - x0 },
    left: { x: x0, z: z1, turn: HALF_PI, length: z1 - z0 },
    right: { x: x1, z: z0, turn: -HALF_PI, length: z1 - z0 },
  };
}

interface Hole extends Opening {
  readonly depth: number;
}

function lineWall(site: Site, { x, z, turn, length }: Face, y: number, height: number, holes: readonly Hole[]): void {
  const { stone } = site;
  site.within(x, y, z, turn, () => {
    const inOrder = holes.toSorted((a, b) => a.x - b.x);
    stone.pierced({ x0: 0, x1: length, y0: 0, y1: height }, inOrder, wainscot(PLASTER), inOrder[0] ? { depth: inOrder[0].depth, color: WHITE } : null);
    for (const hole of inOrder) {
      for (const side of [-1, 1]) stone.relief(hole.x + side * (hole.w / 2 + CASING.w / 2), hole.y, CASING.w, hole.h + CASING.w, CASING.out, WHITE);
      stone.relief(hole.x, hole.y + hole.h, hole.w, CASING.w, CASING.out, WHITE);
      if (hole.y > 0) stone.relief(hole.x, hole.y - 0.05, hole.w + 0.24, 0.05, 0.09, WHITE);
    }
    let from = 0;
    for (const { x: at, w } of [...inOrder.filter(({ y: sill }) => sill === 0), { x: length, w: 0 }]) {
      const to = at - w / 2 - (w > 0 ? CASING.w : 0);
      if (to - from > 0.02) {
        stone.relief((from + to) / 2, 0, to - from, SKIRTING.h, SKIRTING.out, WOOD);
        stone.relief((from + to) / 2, SKIRTING.h, to - from, 0.02, SKIRTING.out / 2, WOOD);
        stone.relief((from + to) / 2, CHAIR_RAIL.y, to - from, CHAIR_RAIL.h, CHAIR_RAIL.out / 2, WHITE);
        stone.relief((from + to) / 2, CHAIR_RAIL.y + 0.014, to - from, CHAIR_RAIL.h - 0.028, CHAIR_RAIL.out, WHITE);
      }
      from = at + w / 2 + CASING.w;
    }
  });
}

function slab(site: Site, { x0, x1, z0, z1 }: Quad, top: number): void {
  site.stone.box((x0 + x1) / 2, top - SLAB, (z0 + z1) / 2, x1 - x0, SLAB, z1 - z0, WHITE);
  site.stone.quad([x0, top - SLAB - SKIM, z0], [x1, top - SLAB - SKIM, z0], [x1, top - SLAB - SKIM, z1], [x0, top - SLAB - SKIM, z1], "inside", CEILING, BARE);
  site.stone.quad([x0, top + SKIM, z1], [x1, top + SKIM, z1], [x1, top + SKIM, z0], [x0, top + SKIM, z0], "planks", BOARDS, [x1 - x0, z1 - z0, 1, 0]);
}

interface Flight {
  readonly quad: Quad;
  readonly low: number;
  readonly riser: number;
  readonly isHighAtBack: boolean;
  readonly well: number;
  readonly newel: number;
}

function climb(site: Site, { quad: { x0, x1, z0, z1 }, low, riser, isHighAtBack, well, newel }: Flight): void {
  const { stone } = site;
  const treads = STAIR.risers / 2 - 1;
  const [deep, middle] = [(z1 - z0) / treads, (x0 + x1) / 2];
  const [from, to] = isHighAtBack ? [z1, z0] : [z0, z1];
  const [ahead, turn] = isHighAtBack ? [-1, 0] : [1, Math.PI];
  const slopeAt = (z: number) => low + (riser * treads * (z - from)) / (to - from);
  for (let i = 0; i <= treads; i += 1) {
    const z = from + ahead * (i + 0.5) * deep;
    const top = low + riser * (i + 1);
    site.hang("hall_tread", middle, top, z, 1, turn);
    site.hang(i % 3 === 1 ? "hall_runner_b" : "hall_runner_a", middle, top, z, 1, turn);
    site.hang("hall_stair_rod", middle, top - riser + 0.012, z - ahead * (deep / 2 + 0.014), 1, turn);
    if (i === treads) continue;
    stone.box(middle, top - riser * 1.2, z, x1 - x0, riser * 1.2 - NOSING, deep + 0.02, WHITE);
    for (const share of [0.25, 0.75]) {
      const at = from + ahead * (i + share) * deep;
      const foot = slopeAt(at) + STRING.w / 2;
      site.hang("hall_baluster", well, foot, at, [1, (slopeAt(at) + riser * 0.5 + BANISTER - foot) / BALUSTER, 1]);
    }
  }
  const [far, near] = [slopeAt(z0) - riser * 1.5, slopeAt(z1) - riser * 1.5];
  stone.quad([x0, far, z0], [x1, far, z0], [x1, near, z1], [x0, near, z1], "inside", CEILING, BARE);
  const wall = Math.abs(well - x0) < Math.abs(well - x1) ? x1 : x0;
  for (const x of [well, wall]) site.within(x, 0, 0, -HALF_PI, () => {
    for (const side of [0, 1]) site.within(0, 0, 0, side * Math.PI, () => {
      const along = side === 0 ? 1 : -1;
      const ends = [[from * along, slopeAt(from)], [to * along, slopeAt(to)]] as const;
      const [a, b] = ends.toSorted((p, q) => p[0] - q[0]);
      stone.beam(a!, b!, STRING.w, STRING.thick, WHITE);
      stone.beam([a![0], a![1] + STRING.w / 2 + 0.03], [b![0], b![1] + STRING.w / 2 + 0.03], 0.022, STRING.thick + 0.012, WOOD);
    });
  });
  site.hang("hall_handrail", well, low, from, [1, riser / CLIMB, 1], turn);
  site.hang("hall_newel", newel, low, from);
}

function guard(site: Site, x0: number, x1: number, z: number, y: number): void {
  const count = Math.round((x1 - x0) / 0.13);
  for (let i = 1; i < count; i += 1) site.hang("hall_baluster", x0 + ((x1 - x0) * i) / count, y, z, [1, GUARD / BALUSTER, 1]);
  site.stone.box((x0 + x1) / 2, y + GUARD, z, x1 - x0, 0.045, 0.06, WOOD);
}

function climbStorey(site: Site, stairs: StairLevel, isFromStreet: boolean, y: number, above: number): void {
  const riser = (above - y) / STAIR.risers;
  const half = STAIR.risers / 2;
  const newel = (Math.min(stairs.up.x0, stairs.down.x0) + Math.max(stairs.up.x1, stairs.down.x1)) / 2;
  const innerOf = ({ x0, x1 }: Quad, other: Quad) => (x0 < other.x0 ? x1 + ASIDE / 2 : x0 - ASIDE / 2);
  climb(site, { quad: stairs.up, low: y, riser, isHighAtBack: isFromStreet, well: innerOf(stairs.up, stairs.down), newel });
  slab(site, stairs.turn, y + riser * half);
  climb(site, { quad: stairs.down, low: y + riser * half, riser, isHighAtBack: !isFromStreet, well: innerOf(stairs.down, stairs.up), newel });
}

function closeUnderStairs(site: Site, face: Face, isFromStreet: boolean, long: number, riser: number, y: number): void {
  const { stone } = site;
  site.within(face.x, y, face.z, face.turn, () => {
    stone.upright(0, face.length, 0, riser * (STAIR.risers - 1.5), 0, wainscot(PLASTER));
    const door = { x: face.length / 2, y: 0, w: CUPBOARD.w, h: CUPBOARD.h };
    stone.lining(door, CUPBOARD.casing, 0.025, WHITE);
    site.hang("hall_cupboard_door", door.x, 0, 0);
  });
  const inner = face.x + (isFromStreet ? 0.01 : -0.01);
  site.within(inner, y, face.z, isFromStreet ? -HALF_PI : HALF_PI, () => stone.quad([-long, 0, 0], [0, 0, 0], [0, riser * (STAIR.risers - 2), 0], [-long, (riser * STAIR.risers) / 2, 0], "inside", PLASTER, BARE));
}

function buildStairwell(site: Site, { storeys, stair, flats }: HousePlan): void {
  const { stone } = site;
  const { entry, windows, x0, x1, z0, z1 } = stair;
  const stairs = layStairs(stair);
  const front = -THICK.street;
  const isFromStreet = stair.from === "street";
  const edge = isFromStreet ? stairs.landing.z0 : stairs.landing.z1;
  const doorsOn = (storey: number, side: "left" | "right", from: Quad): Hole[] =>
    flats.flatMap(({ door }) => {
      const isHere = door !== entry && door.storey === storey && Math.abs(door.x - (side === "left" ? x0 : x1)) < PARTITION && door.z > from.z0 && door.z < from.z1;
      return isHere ? [{ x: side === "left" ? from.z1 - door.z : door.z - from.z0, y: 0, w: door.w, h: door.h, depth: PARTITION }] : [];
    });
  const isLeftFree = doorsOn(stair.lowest, "left", stair).length === 0;
  const alongside = (quad: Quad, y: number, draw: (middle: number) => void) => {
    const { x, z, turn, length } = facesOf(quad)[isLeftFree ? "left" : "right"];
    site.within(x, y, z, turn, () => draw(length / 2));
  };
  const inYard: readonly Hole[] = isFromStreet ? [] : [{ x: entry.x - x0, y: 0, w: entry.w, h: entry.h, depth: THICK.street - BACK_REVEAL }];
  for (const [storey, { y, height }] of [...storeys.entries()].slice(stair.lowest)) {
    const above = storeys[storey + 1]?.y ?? y + height;
    const walls = facesOf(stair);
    const daylight = windows.filter((window) => window.storey === storey && Math.abs(window.z - z0) < 1).map((window) => ({ x: window.x - x0, y: window.y, w: window.w, h: window.h, arch: window.arch, depth: THICK.street - BACK_REVEAL }));
    lineWall(site, walls.back, y, above - y, storey === entry.storey ? [...daylight, ...inYard] : daylight);
    lineWall(site, walls.left, y, above - y, doorsOn(storey, "left", stair));
    lineWall(site, walls.right, y, above - y, doorsOn(storey, "right", stair));
    if (storey > 0) lineWall(site, walls.front, y, above - y, []);
    if (storey > stair.lowest) slab(site, stairs.landing, y);
    if (storeys[storey + 1]) climbStorey(site, stairs, isFromStreet, y, above);
  }
  const [{ y: ground, height }, first, top] = [storeys[stair.lowest]!, storeys[stair.lowest + 1]!, storeys.at(-1)!];
  const { x0: from, x1: to, z0: far, z1: near } = stairs.down;
  const face = isFromStreet ? { x: from, z: edge, turn: 0, length: to - from } : { x: to, z: edge, turn: Math.PI, length: to - from };
  closeUnderStairs(site, face, isFromStreet, near - far, (first.y - ground) / STAIR.risers, ground);
  stone.quad([x0, top.y + top.height, z0], [x1, top.y + top.height, z0], [x1, top.y + top.height, z1], [x0, top.y + top.height, z1], "inside", CEILING, BARE);
  const tile = (left: number, right: number, back: number, near: number) => stone.quad([left, ground, near], [right, ground, near], [right, ground, back], [left, ground, back], "tiles", TILES, [x1 - x0, 2.4, 1, 0]);
  if (isFromStreet) {
    const hall = { x0, x1, z0: z1, z1: front };
    const around = facesOf(hall);
    lineWall(site, around.left, ground, height, doorsOn(0, "left", hall));
    lineWall(site, around.right, ground, height, doorsOn(0, "right", hall));
    lineWall(site, around.front, ground, height, [{ x: x1 - entry.x, y: 0, w: entry.w, h: entry.h, depth: THICK.street - REVEAL }]);
    tile(x0, x1, z0, -REVEAL);
    stone.quad([entry.x - entry.w / 2, ground, 0], [entry.x + entry.w / 2, ground, 0], [entry.x + entry.w / 2, ground, -REVEAL], [entry.x - entry.w / 2, ground, -REVEAL], "plain", STONE);
    stone.quad([x0, ground + height, z1], [x1, ground + height, z1], [x1, ground + height, front], [x0, ground + height, front], "inside", CEILING, BARE);
    alongside(hall, ground, (middle) => {
      site.hang("hall_letterboxes", middle + 0.62, 0, 0);
      site.hang("hall_noticeboard", middle - 0.46, 0, 0);
    });
    site.hang("hall_ceiling_lamp", (x0 + x1) / 2, ground + height, (z1 + front) / 2);
    site.hang("hall_mat", entry.x, ground, front - 0.36);
    for (const { asset, x, z, turn } of thingsIn(stair)) site.hang(asset, x, ground, z, 1, turn);
    const lit = around[isLeftFree ? "right" : "left"];
    site.within(lit.x, ground, lit.z, lit.turn, () => site.hang("hall_switch", isLeftFree ? lit.length - 0.34 : 0.34, 0, 0));
  } else {
    tile(x0, x1, z0, z1);
    tile(entry.x - entry.w / 2, entry.x + entry.w / 2, entry.z, z0);
    site.hang("hall_mat", entry.x, ground, z0 + 0.32, [0.8, 1, 0.9], Math.PI);
  }
  flats.forEach(({ door }, i) => {
    if (door === entry) return;
    const side = Math.sign((x0 + x1) / 2 - door.x);
    site.hang(OWN_MATS[i % OWN_MATS.length]!, door.x + side * (PARTITION + 0.23), storeys[door.storey]!.y, door.z, 1, side * HALF_PI);
  });
  site.hang("hall_lantern", (x0 + x1) / 2, top.y + top.height, (z0 + z1) / 2);
  storeys.slice(stair.lowest).forEach(({ y }, i) => {
    if (y === top.y) alongside(stairs.landing, y, (middle) => site.hang("hall_coat_hooks", middle, 0, 0, [0.85, 1, 1]));
    else {
      alongside(stairs.landing, y, (middle) => site.hang(PRINTS[i % PRINTS.length]!, middle, 0, 0));
      site.hang("hall_ceiling_lamp", (stairs.landing.x0 + stairs.landing.x1) / 2, storeys.find((storey) => storey.y > y)!.y - SLAB, (stairs.landing.z0 + stairs.landing.z1) / 2, 0.8);
    }
  });
  guard(site, stairs.up.x0, stairs.up.x1, edge, top.y);
  site.hang("hall_newel", (x0 + x1) / 2, top.y, edge);
}

export function raiseStairwell(building: Building, plan: HousePlan): RaisedBlock {
  const site = new Site();
  const { stone, glass, shade } = site;
  site.clear(building.x, building.z);
  site.open(building, BLOCK_Y);
  stone.indoors(() => buildStairwell(site, plan));
  return { x: building.x, z: building.z, stone: stone.pack(), glass: glass.outline(), shade: shade.outline(), outdoors: site.outdoors };
}
