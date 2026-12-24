import type { RaisedBlock } from "../../architecture.ts";
import { BLOCK_Y } from "../../levels.ts";
import type { Finish, Opening } from "../../masonry.ts";
import type { Building, Quad } from "../../plan.ts";
import { Site } from "../../site.ts";
import { type HousePlan, PARTITION, STAIR, THICK } from "../housePlan.ts";
import { layStairs, type StairLevel } from "../houseFloors.ts";
import { REVEAL } from "../house.ts";
import { BRASS, IRON, WHITE } from "../ornaments.ts";
import { seeded } from "../../random.ts";
import { hangLantern, hangLetterboxes, hangPrint, lightUnderLanding, pinNotices } from "./hallway.ts";

const PLASTER = 0xe6dcc6;
const CEILING = 0xf2ece0;
const STONE = 0xd8c7a6;
const RUNNER = { w: 0.54, color: 0x9a3f3a } as const;
const UNDERSIDE = 0xddd4c3;
const TILES = 0x7c4a3c;
const WOOD = 0x6b4128;
const WAINSCOT = 1;
const BARE = [0, 0, 0, 0] as const;
const SLAB = 0.16;
const CASING = { w: 0.08, out: 0.02 } as const;
const SKIRTING = { h: 0.12, out: 0.015 } as const;
const RAIL = { h: 0.92, w: 0.055, bar: 0.018, post: 0.075, aside: 0.03 } as const;
const MAT = { w: 0.9, d: 0.55 } as const;
const OWN_MAT = { w: 0.68, d: 0.42, colors: [0x8a3b34, 0x3f5d4a, 0x3a4a6b] } as const;
const NOSING = 0.025;
const CUPBOARD = { w: 0.6, h: 1.5, casing: 0.06 } as const;
const HALF_PI = Math.PI / 2;

const wainscot = (color: number): Finish => ({ kind: "inside", color, plan: [WAINSCOT, 0, 0, 0] });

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
      if (to - from > 0.02) stone.relief((from + to) / 2, 0, to - from, SKIRTING.h, SKIRTING.out, WOOD);
      from = at + w / 2 + CASING.w;
    }
  });
}

function slab(site: Site, { x0, x1, z0, z1 }: Quad, top: number): void {
  site.stone.box((x0 + x1) / 2, top - SLAB, (z0 + z1) / 2, x1 - x0, SLAB, z1 - z0, STONE);
}

interface Flight {
  readonly quad: Quad;
  readonly low: number;
  readonly riser: number;
  readonly isHighAtBack: boolean;
  readonly well: number;
}

function climb(site: Site, { quad: { x0, x1, z0, z1 }, low, riser, isHighAtBack, well }: Flight): void {
  const { stone } = site;
  const treads = STAIR.risers / 2 - 1;
  const [deep, middle] = [(z1 - z0) / treads, (x0 + x1) / 2];
  for (let i = 0; i < treads; i += 1) {
    const z = isHighAtBack ? z1 - (i + 0.5) * deep : z0 + (i + 0.5) * deep;
    const top = low + riser * (i + 1);
    stone.box(middle, top - riser * 1.5, z, x1 - x0, riser * 1.5 - NOSING, deep + 0.02, UNDERSIDE);
    stone.box(middle, top - NOSING, z + (isHighAtBack ? 0.012 : -0.012), x1 - x0, NOSING, deep + 0.03, WOOD);
    stone.box(middle, top - riser, z + (isHighAtBack ? 0.015 : -0.015), RUNNER.w, riser + 0.008, deep + 0.045, RUNNER.color);
    stone.box(well, top, z, RAIL.bar, RAIL.h, RAIL.bar, IRON);
  }
  const [from, to] = isHighAtBack ? [z1, z0] : [z0, z1];
  const lean = (z: number) => low + riser * (0.5 + (treads * (z - from)) / (to - from)) + RAIL.h;
  site.within(well, 0, 0, -HALF_PI, () => {
    for (const side of [0, 1]) site.within(0, 0, 0, side * Math.PI, () => {
      const along = side === 0 ? 1 : -1;
      const ends = [[from * along, lean(from)], [to * along, lean(to)]] as const;
      const [a, b] = ends.toSorted((p, q) => p[0] - q[0]);
      stone.beam(a!, b!, RAIL.w, RAIL.w / 2, WOOD);
    });
  });
  for (const [z, y] of [[from, low], [to, low + riser * (treads + 1)]] as const) {
    stone.box(well, y, z, RAIL.post, RAIL.h + 0.12, RAIL.post, WOOD);
    stone.box(well, y + RAIL.h + 0.12, z, RAIL.post + 0.03, 0.05, RAIL.post + 0.03, BRASS);
  }
}

function guard(site: Site, x0: number, x1: number, z: number, y: number): void {
  const { stone } = site;
  const bars = Math.round((x1 - x0) / 0.13);
  for (let i = 1; i < bars; i += 1) stone.box(x0 + ((x1 - x0) * i) / bars, y, z, RAIL.bar, RAIL.h, RAIL.bar, IRON);
  stone.box((x0 + x1) / 2, y + RAIL.h, z, x1 - x0, RAIL.w, RAIL.w, WOOD);
}

function climbStorey(site: Site, stairs: StairLevel, isFromStreet: boolean, y: number, above: number): void {
  const riser = (above - y) / STAIR.risers;
  const half = STAIR.risers / 2;
  const innerOf = ({ x0, x1 }: Quad, other: Quad) => (x0 < other.x0 ? x1 + RAIL.aside / 2 : x0 - RAIL.aside / 2);
  climb(site, { quad: stairs.up, low: y, riser, isHighAtBack: isFromStreet, well: innerOf(stairs.up, stairs.down) });
  slab(site, stairs.turn, y + riser * half);
  climb(site, { quad: stairs.down, low: y + riser * half, riser, isHighAtBack: !isFromStreet, well: innerOf(stairs.down, stairs.up) });
}

function closeUnderStairs(site: Site, face: Face, isFromStreet: boolean, long: number, riser: number, y: number): void {
  const { stone } = site;
  site.within(face.x, y, face.z, face.turn, () => {
    stone.upright(0, face.length, 0, riser * (STAIR.risers - 1.5), 0, wainscot(PLASTER));
    const door = { x: face.length / 2, y: 0, w: CUPBOARD.w, h: CUPBOARD.h };
    stone.upright(door.x - door.w / 2, door.x + door.w / 2, 0, door.h, 0.01, { kind: "planks", color: WOOD });
    stone.lining(door, CUPBOARD.casing, 0.025, WHITE);
    stone.relief(door.x + door.w * 0.36, 0.8, 0.04, 0.04, 0.05, BRASS);
  });
  const inner = face.x + (isFromStreet ? 0.01 : -0.01);
  site.within(inner, y, face.z, isFromStreet ? -HALF_PI : HALF_PI, () => stone.quad([-long, 0, 0], [0, 0, 0], [0, riser * (STAIR.risers - 2), 0], [-long, (riser * STAIR.risers) / 2, 0], "inside", PLASTER, BARE));
}

export function raiseStairwell(building: Building, { storeys, stair, flats }: HousePlan): RaisedBlock {
  const site = new Site();
  const { stone } = site;
  site.clear(building.x, building.z);
  site.open(building, BLOCK_Y);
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
  for (const [storey, { y, height }] of storeys.entries()) {
    const above = storeys[storey + 1]?.y ?? y + height;
    const walls = facesOf(stair);
    const daylight = windows.filter((window) => window.storey === storey && Math.abs(window.z - z0) < 1);
    lineWall(site, walls.back, y, above - y, daylight.map((window) => ({ x: window.x - x0, y: window.y, w: window.w, h: window.h, arch: window.arch, depth: THICK.street - REVEAL })));
    lineWall(site, walls.left, y, above - y, doorsOn(storey, "left", stair));
    lineWall(site, walls.right, y, above - y, doorsOn(storey, "right", stair));
    if (storey > 0) {
      lineWall(site, walls.front, y, above - y, []);
      slab(site, stairs.landing, y);
    }
    if (storeys[storey + 1]) climbStorey(site, stairs, isFromStreet, y, above);
    if (storey === stair.lowest) {
      const { x0: from, x1: to, z0: far, z1: near } = stairs.down;
      const face = isFromStreet ? { x: from, z: edge, turn: 0, length: to - from } : { x: to, z: edge, turn: Math.PI, length: to - from };
      closeUnderStairs(site, face, isFromStreet, near - far, (above - y) / STAIR.risers, y);
    }
  }
  const [{ y: ground, height }, top] = [storeys[0]!, storeys.at(-1)!];
  const hall = { x0, x1, z0: z1, z1: front };
  const around = facesOf(hall);
  lineWall(site, around.left, ground, height, doorsOn(0, "left", hall));
  lineWall(site, around.right, ground, height, doorsOn(0, "right", hall));
  lineWall(site, around.front, ground, height, [{ x: x1 - entry.x, y: 0, w: entry.w, h: entry.h, depth: THICK.street - REVEAL }]);
  stone.quad([x0, ground, -REVEAL], [x1, ground, -REVEAL], [x1, ground, z0], [x0, ground, z0], "tiles", TILES, [x1 - x0, 2.4, 1, 0]);
  stone.quad([entry.x - entry.w / 2, ground, 0], [entry.x + entry.w / 2, ground, 0], [entry.x + entry.w / 2, ground, -REVEAL], [entry.x - entry.w / 2, ground, -REVEAL], "plain", STONE);
  stone.box(entry.x, ground, front - 0.12 - MAT.d / 2, MAT.w, 0.015, MAT.d, 0x3f3a34);
  stone.quad([x0, ground + height, z1], [x1, ground + height, z1], [x1, ground + height, front], [x0, ground + height, front], "inside", CEILING, BARE);
  stone.quad([x0, top.y + top.height, z0], [x1, top.y + top.height, z0], [x1, top.y + top.height, z1], [x0, top.y + top.height, z1], "inside", CEILING, BARE);
  const rnd = seeded(building.seed + 63);
  const isLeftFree = doorsOn(stair.lowest, "left", stair).length === 0;
  const alongside = (quad: Quad, y: number, draw: (middle: number) => void) => {
    const { x, z, turn, length } = facesOf(quad)[isLeftFree ? "left" : "right"];
    site.within(x, y, z, turn, () => draw(length / 2));
  };
  if (isFromStreet) {
    alongside(hall, ground, (middle) => {
      hangLetterboxes(site, middle + 0.62, flats.length);
      pinNotices(site, middle - 0.42, rnd);
    });
    lightUnderLanding(site, hall, ground + height);
  }
  flats.forEach(({ door }, i) => {
    if (door === entry) return;
    const { w, d, colors } = OWN_MAT;
    stone.box(door.x + Math.sign((x0 + x1) / 2 - door.x) * (PARTITION + d / 2), storeys[door.storey]!.y, door.z, d, 0.018, w, colors[i % colors.length]!);
  });
  hangLantern(site, (x0 + x1) / 2, (z0 + z1) / 2, top.y + top.height);
  for (const { y } of storeys.slice(stair.lowest)) {
    alongside(stairs.landing, y, (middle) => hangPrint(site, middle, 0, rnd));
    if (y < top.y) lightUnderLanding(site, stairs.landing, storeys.find((storey) => storey.y > y)!.y - SLAB);
  }
  guard(site, stairs.up.x0, stairs.up.x1, edge, top.y);
  return { x: building.x, z: building.z, stone: stone.pack(), glass: site.glass.outline(), shade: site.shade.outline(), outdoors: [] };
}
