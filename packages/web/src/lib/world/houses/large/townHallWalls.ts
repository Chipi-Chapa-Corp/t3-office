import { BLANK, type Finish, fromLeft, type Opening } from "../../masonry.ts";
import { brackets } from "../../roofs.ts";
import { blend } from "../../sculptor.ts";
import type { Site } from "../../site.ts";
import { BRASS, keystone, planted, sill, surround } from "../ornaments.ts";
import { frame, GLASS, paint } from "./hallWindows.ts";
import { DOOR, EAVES, PORTAL, STOREYS, TOWN_HALL, TOWER } from "./townHallPlan.ts";

export const COPPER = 0x74a08e;
export const JOINERY = 0x2f4b45;
const QUOIN = { w: 0.62, out: 0.07 } as const;
const PLINTH = { h: 1.05, out: 0.14 } as const;
const COURSE = { h: 0.26, out: 0.2 } as const;
const BAY = 2.6;
const FROM_CORNER = 1.7;
const PIPE = { w: 0.12, hopper: 0.34, from: 0.2 } as const;

const low = (x: number): Opening => ({ x, y: 1.55, w: 1.5, h: 2.8, arch: 0.75 });
const tall = (x: number): Opening => ({ x, y: 5.95, w: 1.5, h: 3.4, arch: 0.75 });
const grand = (x: number): Opening => ({ x, y: 5.45, w: 1.8, h: 4, arch: 0.9 });
const attic = (x: number): Opening[] => [-0.46, 0.46].map((aside) => ({ x: x + aside, y: 10.8, w: 0.64, h: 1.45, arch: 0.32 }));
const portal = (x: number): Opening => ({ x, y: STOREYS[0].y, ...DOOR });

export interface Face {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly w: number;
  readonly storeys: readonly (readonly Opening[])[];
  readonly pipes: readonly number[];
  readonly isStreet: boolean;
}

const HALF = TOWN_HALL.w / 2;
const rows = (columns: readonly number[]) => [columns.map(low), columns.map(tall), columns.flatMap(attic)];
const along = (w: number): readonly number[] => {
  const bays = Math.round((w - FROM_CORNER * 2) / BAY);
  return Array.from({ length: bays + 1 }, (_, i) => FROM_CORNER + (i * (w - FROM_CORNER * 2)) / bays - w / 2);
};
const side = (heading: number): Face => ({ x: heading * HALF, z: -TOWN_HALL.d / 2, turn: (heading * Math.PI) / 2, w: TOWN_HALL.d, storeys: rows(along(TOWN_HALL.d)), pipes: [], isStreet: false });

const FACES: readonly Face[] = [
  { x: 0, z: 0, turn: 0, w: TOWN_HALL.w, storeys: rows([-12.4, -9.4, 3.05, 5.25]), pipes: [-7.85, 1.85, 13.4], isStreet: true },
  side(-1),
  side(1),
  { x: 0, z: -TOWN_HALL.d, turn: Math.PI, w: TOWN_HALL.w, storeys: rows(along(TOWN_HALL.w)), pipes: [-6.65, 6.65], isStreet: false },
];
const BAYS = [-PORTAL.bay, 0, PORTAL.bay] as const;
const CENTRE: Face = { x: PORTAL.x, z: PORTAL.out, turn: 0, w: PORTAL.half * 2, storeys: [BAYS.map(portal), BAYS.map(grand), BAYS.flatMap(attic)], pipes: [], isStreet: true };
const FOOT: Face = { x: TOWER.x, z: TOWER.z + TOWER.half, turn: 0, w: TOWER.half * 2, storeys: [[low(0)], [grand(0)], attic(0)], pipes: [], isStreet: true };

export function quoins({ stone, trim }: Site, w: number, from: number, to: number): void {
  for (const edge of [-1, 1]) stone.relief(edge * (w / 2 - QUOIN.w / 2), from, QUOIN.w, to - from, QUOIN.out, trim, 0, "stone");
}

function raiseFace(site: Site, face: Face, brick: Finish, rnd: () => number): void {
  const { stone, trim } = site;
  const { w, storeys, pipes, isStreet } = face;
  site.within(face.x, 0, face.z, face.turn, () => {
    storeys.forEach((openings, i) => {
      stone.pierced({ x0: -w / 2, x1: w / 2, y0: i === 0 ? 0 : STOREYS[i - 1]!.top, y1: STOREYS[i]!.top }, openings.toSorted(fromLeft), brick, { depth: TOWN_HALL.wall, color: trim });
      for (const opening of openings) {
        surround(site, opening, i === 2 ? 0.12 : 0.2, i === 2 ? 0.06 : 0.12);
        if (opening.y === STOREYS[0].y) continue;
        frame(site, opening, JOINERY);
        sill(site, opening);
        if (i === 1) keystone(site, opening);
        if (i === 1 && isStreet) planted(site, opening, 0.16, rnd());
      }
    });
    const doors = storeys[0]!.filter(({ y }) => y === STOREYS[0].y);
    const plinth = [-w / 2, ...doors.flatMap(({ x, w: wide }) => [x - wide / 2 - 0.2, x + wide / 2 + 0.2]), w / 2];
    for (let i = 0; i < plinth.length; i += 2) stone.relief((plinth[i]! + plinth[i + 1]!) / 2, 0, plinth[i + 1]! - plinth[i]!, PLINTH.h, PLINTH.out, blend(trim, 0, 0.22), 0, "stone");
    quoins(site, w, PLINTH.h, EAVES - 0.8);
    for (const y of [STOREYS[0].top, STOREYS[1].top]) stone.relief(0, y - COURSE.h / 2, w, COURSE.h, COURSE.out, trim);
    brackets(site, w, EAVES - 0.32, 0.62, 0.42, 0.32);
    stone.relief(0, EAVES - 0.32, w + 0.6, 0.3, 0.52, trim);
    for (const x of pipes) {
      stone.relief(x, PIPE.from, PIPE.w, EAVES - 0.7 - PIPE.from, PIPE.w, COPPER);
      stone.relief(x, EAVES - 1.05, PIPE.hopper, PIPE.hopper, 0.24, COPPER);
      for (const y of [1.2, 4.2, 7.4, 9.3]) stone.relief(x, y, PIPE.w + 0.1, 0.07, PIPE.w + 0.03, blend(COPPER, 0, 0.3));
    }
  });
}

export function raiseTownHallWalls(site: Site, brick: Finish, rnd: () => number): void {
  for (const face of [...FACES, CENTRE, FOOT]) raiseFace(site, face, brick, rnd);
  for (const { x, z, w } of [CENTRE, FOOT]) site.stone.walls(x - w / 2, x + w / 2, 0, z, 0, EAVES, null, { ...brick, plan: BLANK }, null);
}

export function lightRoom(site: Site, opening: Opening, rnd: () => number): void {
  site.glaze(opening, GLASS - 0.02, { width: opening.w * 1.7, sill: 0.95, seed: rnd() }, "single", JOINERY);
}

export function glazeTownHallWalls(site: Site, rnd: () => number): void {
  for (const { x, z, turn, storeys } of [...FACES, CENTRE, FOOT]) site.within(x, 0, z, turn, () => {
    for (const opening of storeys.flat()) if (opening.y !== STOREYS[0].y) lightRoom(site, opening, rnd);
  });
}

const LEAF = { h: 2.6, deep: -0.24, panel: 0.62 } as const;

export function hangPortals(site: Site): void {
  const { stone } = site;
  site.within(PORTAL.x, 0, PORTAL.out, 0, () => {
    for (const x of BAYS) {
      const { y, w, h, arch } = portal(x);
      stone.upright(x - w / 2, x + w / 2, y, y + LEAF.h, LEAF.deep, { kind: "planks", color: JOINERY });
      stone.box(x, y + LEAF.h, LEAF.deep, w, 0.14, 0.16, JOINERY);
      paint(site, { x, y: y + LEAF.h, w, h: h - LEAF.h, arch }, JOINERY);
      for (const spoke of [-0.55, 0, 0.55]) stone.beam([x, y + LEAF.h + 0.1], [x + Math.sin(spoke) * arch, y + LEAF.h + Math.cos(spoke) * arch], 0.05, 0.05, JOINERY, LEAF.deep);
      for (const half of [-1, 1]) {
        const at = x + (half * w) / 4;
        for (const [from, tall] of [[0.34, 0.62], [1.12, 0.36], [1.64, 0.76]] as const) {
          stone.relief(at, y + from, LEAF.panel, tall, 0.045, blend(JOINERY, 0xffffff, 0.1), LEAF.deep);
          stone.relief(at, y + from + 0.07, LEAF.panel - 0.14, tall - 0.14, 0.06, JOINERY, LEAF.deep);
        }
        stone.relief(at, y + 0.04, LEAF.panel + 0.14, 0.2, 0.055, BRASS, LEAF.deep);
        stone.relief(x + half * 0.13, y + 0.95, 0.05, 0.62, 0.1, BRASS, LEAF.deep);
      }
      stone.box(x, y, LEAF.deep + 0.03, 0.05, LEAF.h, 0.06, blend(JOINERY, 0, 0.3));
    }
    for (const x of [-1, 1]) site.hang("wall_lantern", (x * PORTAL.bay) / 2, 2.75, 0);
  });
}
