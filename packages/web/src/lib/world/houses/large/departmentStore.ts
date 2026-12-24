import { STORE_NAME } from "../../houseRow.ts";
import { BLANK, type Finish, type Opening } from "../../masonry.ts";
import type { Building } from "../../plan.ts";
import { seeded } from "../../random.ts";
import { blend } from "../../sculptor.ts";
import type { Site } from "../../site.ts";
import { BRASS, IRON } from "../ornaments.ts";
import { hatch } from "../roofLife.ts";
import { bayOf, CORNER, DOORS, FLOORS, type Front, FRONT, FRONTS, isEntrance, PARAPET, ROOF, STAGE, STORE } from "./departmentPlan.ts";
import { GLASS, LAMPLIGHT, LINING, paint } from "./hallWindows.ts";
import { nameBoard } from "./tradeDress.ts";
import { finial, spin } from "./turning.ts";

const JADE = 0x2c776c;
const BRONZE = 0x43342b;
const MARBLE = 0x2e3f3c;
const BACKCLOTHS = [0x7a3d4d, 0x33506b, 0xb98a3e, 0x4b6b57] as const;
const FIN = { w: 0.6, out: 0.42, above: 1.5 } as const;
const WINDOW = { from: 0.75, h: 3.1, beside: 1.05 } as const;
const CANOPY = { y: 4.3, h: 0.24, out: 1.7, step: 0.55 } as const;
const DRUM = { y: ROOF + PARAPET, h: 2.6, reach: 3.9, sides: 16 } as const;
const DOME = [[0, 4.2], [0.3, 4.2], [0.7, 4], [1.6, 3.55], [2.5, 2.7], [3.2, 1.5], [3.5, 0.75]] as const;
const LIGHTS = 97;
const FACET = Math.PI / 2 / CORNER.facets;
const FACET_WIDTH = 2 * CORNER.reach * Math.tan(FACET / 2);
const STOREY_TOPS = [...FLOORS.slice(1), ROOF] as const;

const showWindow = (x: number, w: number): Opening => ({ x, y: STAGE.y, w, h: STAGE.h });
const upstairs = (x: number, w: number, storey: number): Opening => ({ x, y: FLOORS[storey]! + WINDOW.from, w, h: Math.min(WINDOW.h, STOREY_TOPS[storey]! - FLOORS[storey]! - WINDOW.from - 0.35) });
const entrance: Opening = { x: DOORS.x - FRONT.x, y: 0, w: DOORS.w, h: DOORS.h };
const openingsOn = (front: Front, storey: number): readonly Opening[] =>
  Array.from({ length: front.bays }, (_, i) => {
    const x = bayOf(front, i);
    if (storey > 0) return upstairs(x, front.w / front.bays - WINDOW.beside, storey);
    if (isEntrance(front, i)) return entrance;
    return front.isStreet ? showWindow(x, front.w / front.bays - 0.8) : { x, y: 2.4, w: 1.6, h: 1.1 };
  });

function aroundCorner(site: Site, reach: number, draw: () => void): void {
  for (let i = 0; i < CORNER.facets; i += 1) {
    const turn = (i + 0.5) * FACET;
    site.within(CORNER.x + Math.sin(turn) * reach, 0, CORNER.z + Math.cos(turn) * reach, turn, draw);
  }
}

function mullions({ stone }: Site, { x, y, w, h }: Opening, panes: number, transom: number): void {
  for (let i = 0; i <= panes; i += 1) stone.box(x - w / 2 + (i * w) / panes, y, GLASS + 0.04, i % panes ? 0.05 : 0.09, h, 0.09, BRONZE);
  for (const at of [y, y + h * transom, y + h - 0.08]) stone.box(x, at, GLASS + 0.04, w, 0.08, 0.09, BRONZE);
}

function spandrel({ stone }: Site, x: number, y: number, w: number, h: number): void {
  stone.relief(x, y, w, h, 0.05, JADE);
  stone.relief(x, y + h - 0.07, w, 0.07, 0.09, BRASS);
  stone.relief(x, y, w, 0.05, 0.09, BRASS);
  const [half, middle] = [Math.min(w / 2 - 0.1, h * 0.9), y + 0.1];
  for (let i = 0; i < 3; i += 1) for (const side of [-1, 1]) stone.beam([x + side * half * (1 - i * 0.3), middle], [x, middle + (h - 0.22) * (1 - i * 0.3)], 0.045, 0.085, BRASS);
}

function fin({ stone, trim }: Site, x: number): void {
  const from = CANOPY.y + CANOPY.h;
  stone.relief(x, from, FIN.w, ROOF + PARAPET - from, FIN.out, trim);
  stone.relief(x, from, FIN.w * 0.36, ROOF + PARAPET - 0.5 - from, FIN.out + 0.07, blend(trim, 0, 0.1));
  stone.box(x, ROOF + PARAPET, FIN.out / 2 - 0.15, FIN.w * 0.8, FIN.above * 0.5, FIN.out + 0.3, trim);
  stone.box(x, ROOF + PARAPET + FIN.above * 0.5, FIN.out / 2 - 0.15, FIN.w * 0.5, FIN.above * 0.5, FIN.out + 0.1, trim);
  stone.box(x, ROOF + PARAPET + FIN.above, FIN.out / 2 - 0.15, FIN.w * 0.58, 0.07, FIN.out + 0.2, BRASS);
}

function setStage(site: Site, { x, w }: Opening, cloth: number): void {
  const { stone } = site;
  const [half, near, far, top] = [w / 2 + 0.1, -STORE.wall, -STORE.wall - STAGE.deep, STAGE.y + STAGE.h];
  const cloths: Finish = { kind: "inside", color: cloth, plan: [2, 1.4, 0, 0] };
  stone.quad([x - half, STAGE.y, near], [x + half, STAGE.y, near], [x + half, STAGE.y, far], [x - half, STAGE.y, far], "tiles", LINING, [3, 3, 0, 0]);
  stone.quad([x - half, top, far], [x + half, top, far], [x + half, top, near], [x - half, top, near], "inside", LINING, [0, 0, 0, 0]);
  stone.upright(x - half, x + half, STAGE.y, top, far, cloths);
  stone.quad([x - half, STAGE.y, near], [x - half, STAGE.y, far], [x - half, top, far], [x - half, top, near], cloths.kind, cloths.color, cloths.plan);
  stone.quad([x + half, STAGE.y, far], [x + half, STAGE.y, near], [x + half, top, near], [x + half, top, far], cloths.kind, cloths.color, cloths.plan);
  for (const at of [-0.3, 0, 0.3]) stone.box(x + at * w, top - 0.07, near - 0.3, 0.16, 0.07, 0.16, LAMPLIGHT, "lamp");
}

function raiseFront(site: Site, front: Front, wall: Finish): void {
  const { stone, trim, glass } = site;
  const { w, bays, isStreet } = front;
  site.within(front.x, 0, front.z, front.turn, () => {
    STOREY_TOPS.forEach((y1, storey) => {
      const openings = openingsOn(front, storey);
      stone.pierced({ x0: -w / 2, x1: w / 2, y0: FLOORS[storey]!, y1 }, openings, wall, { depth: STORE.wall, color: storey === 0 ? MARBLE : trim });
      for (const opening of openings) {
        if (storey > 0) {
          mullions(site, opening, 4, 0.72);
          if (isStreet) spandrel(site, opening.x, FLOORS[storey]! - 0.35, opening.w, WINDOW.from + 0.35);
          else stone.relief(opening.x, opening.y - 0.12, opening.w + 0.2, 0.12, 0.12, trim);
        } else if (opening === entrance) hangDoors(site);
        else if (isStreet) {
          mullions(site, opening, 1, 0.82);
          setStage(site, opening, BACKCLOTHS[Math.floor(Math.abs(front.x + opening.x) * 3) % BACKCLOTHS.length]!);
          glass.upright(opening.x - opening.w / 2, opening.x + opening.w / 2, opening.y, opening.y + opening.h, GLASS, { kind: "plain", color: 0xffffff });
        } else mullions(site, opening, 2, 0.5);
      }
    });
    stone.box(0, ROOF, -STORE.wall / 2, w, PARAPET, STORE.wall, trim, "stone");
    stone.box(0, ROOF + PARAPET, -STORE.wall / 2, w, 0.1, STORE.wall + 0.16, trim);
    if (!isStreet) return stone.relief(0, 0, w, 0.5, 0.08, MARBLE);
    const bay = w / bays;
    for (let i = 0; i <= bays; i += 1) {
      const x = Math.min(Math.max(i * bay - w / 2, FIN.w / 2 - w / 2), w / 2 - FIN.w / 2);
      fin(site, x);
      stone.relief(x, 0, 0.72, CANOPY.y, 0.1, MARBLE);
      stone.relief(x, 0.5, 0.05, CANOPY.y - 0.7, 0.13, BRASS);
    }
    const doors = openingsOn(front, 0).filter(({ y }) => y === 0).flatMap(({ x, w: wide }) => [x - wide / 2, x + wide / 2]);
    const plinth = [-w / 2, ...doors, w / 2];
    for (let i = 0; i < plinth.length; i += 2) stone.relief((plinth[i]! + plinth[i + 1]!) / 2, 0, plinth[i + 1]! - plinth[i]!, STAGE.y - 0.03, 0.09, MARBLE);
    canopy(site, w);
  });
}

function canopy(site: Site, w: number): void {
  const { stone, shade } = site;
  stone.box(0, CANOPY.y, CANOPY.out / 2, w, CANOPY.h, CANOPY.out, BRONZE);
  stone.box(0, CANOPY.y + CANOPY.h, CANOPY.out / 2, w, 0.05, CANOPY.out + 0.08, blend(BRONZE, 0xffffff, 0.25));
  for (const y of [CANOPY.y + 0.02, CANOPY.y + CANOPY.h - 0.05]) stone.relief(0, y, w, 0.035, 0.03, BRASS, CANOPY.out);
  const bulbs = Math.max(1, Math.round(w / CANOPY.step));
  for (let i = 0; i < bulbs; i += 1) stone.box(((i + 0.5) * w) / bulbs - w / 2, CANOPY.y - 0.06, CANOPY.out - 0.2, 0.11, 0.06, 0.11, LAMPLIGHT, "lamp");
  shade.box(0, CANOPY.y, CANOPY.out / 2, w, CANOPY.h, CANOPY.out, 0);
}

function hangDoors(site: Site): void {
  const { stone } = site;
  const { x, w, h } = entrance;
  mullions(site, entrance, 4, 0.74);
  for (const side of [-1, 1]) {
    stone.relief(x + side * (w / 2 + 0.16), 0, 0.24, h + 0.2, 0.16, BRASS);
    for (const leaf of [0.26, w / 2 - 0.26]) stone.relief(x + side * leaf, 0.75, 0.05, 0.9, 0.1, BRASS, GLASS + 0.06);
    stone.relief((x + side * w) / 4 + x * 0.75, 0.08, w / 2 - 0.16, 0.24, 0.03, BRASS, GLASS + 0.06);
  }
  stone.relief(x, h, w + 0.56, 0.2, 0.2, BRASS);
}

function raiseCorner(site: Site, wall: Finish): void {
  const { stone, trim, glass } = site;
  const [half, floor, ceiling] = [FACET_WIDTH / 2, STAGE.y, STAGE.y + STAGE.h];
  aroundCorner(site, CORNER.reach, () => {
    STOREY_TOPS.forEach((y1, storey) => {
      const opening = storey === 0 ? showWindow(0, FACET_WIDTH - 0.02) : upstairs(0, FACET_WIDTH - 0.16, storey);
      stone.pierced({ x0: -half, x1: half, y0: FLOORS[storey]!, y1 }, [opening], wall, { depth: STORE.wall, color: storey === 0 ? MARBLE : trim });
      mullions(site, opening, 1, storey === 0 ? 0.82 : 0.72);
      if (storey === 0) glass.upright(-half, half, floor, ceiling, GLASS, { kind: "plain", color: 0xffffff });
      else spandrel(site, 0, FLOORS[storey]! - 0.35, FACET_WIDTH - 0.12, WINDOW.from + 0.35);
    });
    for (const side of [-1, 1]) stone.relief(side * half, FLOORS[1], 0.1, ROOF - FLOORS[1], 0.16, trim);
    stone.relief(0, 0, FACET_WIDTH + 0.02, floor - 0.03, 0.09, MARBLE);
    stone.relief(0, ROOF, FACET_WIDTH + 0.06, PARAPET, 0.2, trim);
    stone.relief(0, ROOF + 0.2, FACET_WIDTH, 0.4, 0.24, JADE);
  });
  const outer = CORNER.reach + CANOPY.out;
  aroundCorner(site, CORNER.reach, () => {
    const wide = (outer * FACET_WIDTH) / CORNER.reach / 2;
    const y = CANOPY.y + CANOPY.h;
    stone.quad([-half, y + 0.05, 0], [-wide, y + 0.05, CANOPY.out], [wide, y + 0.05, CANOPY.out], [half, y + 0.05, 0], "plain", blend(BRONZE, 0xffffff, 0.25));
    stone.quad([half, CANOPY.y, 0], [wide, CANOPY.y, CANOPY.out], [-wide, CANOPY.y, CANOPY.out], [-half, CANOPY.y, 0], "plain", BRONZE);
    stone.upright(-wide, wide, CANOPY.y, y + 0.05, CANOPY.out, { kind: "plain", color: BRONZE });
    for (const at of [CANOPY.y + 0.02, y - 0.05]) stone.relief(0, at, wide * 2, 0.035, 0.03, BRASS, CANOPY.out);
    for (const at of [-0.33, 0.33]) stone.box(at, CANOPY.y - 0.06, CANOPY.out - 0.2, 0.11, 0.06, 0.11, LAMPLIGHT, "lamp");
  });
  const { x, z, reach } = CORNER;
  const inner = reach - STORE.wall;
  const cloth: Finish = { kind: "inside", color: BACKCLOTHS[1], plan: [2, 1.4, 0, 0] };
  stone.quad([x, floor, z + inner], [x + inner, floor, z + inner], [x + inner, floor, z], [x, floor, z], "tiles", LINING, [3, 3, 0, 0]);
  stone.quad([x, ceiling, z], [x + inner, ceiling, z], [x + inner, ceiling, z + inner], [x, ceiling, z + inner], "inside", LINING, [0, 0, 0, 0]);
  stone.upright(x, x + inner, floor, ceiling, z, cloth);
  stone.quad([x, floor, z + inner], [x, floor, z], [x, ceiling, z], [x, ceiling, z + inner], cloth.kind, cloth.color, cloth.plan);
  for (const [across, out] of [[1.2, 3.4], [2.6, 2.6], [3.4, 1.2]] as const) stone.box(x + across, ceiling - 0.07, z + out, 0.2, 0.07, 0.2, LAMPLIGHT, "lamp");
}

function crownCorner(site: Site): void {
  const { stone, trim } = site;
  const { y, h, reach, sides } = DRUM;
  const half = reach * Math.tan(Math.PI / sides);
  spin(site, CORNER, y - 0.05, [[0, reach + 0.6], [0.3, reach + 0.6]], sides, trim);
  for (let i = 0; i < sides; i += 1) {
    const turn = (i * Math.PI * 2) / sides;
    site.within(CORNER.x + Math.sin(turn) * reach, y + 0.25, CORNER.z + Math.cos(turn) * reach, turn, () => {
      const opening = { x: 0, y: 0.35, w: half * 2 - 0.4, h: h - 0.8, arch: 0.4 };
      stone.pierced({ x0: -half, x1: half, y0: 0, y1: h }, [opening], { kind: "plain", color: trim }, { depth: 0.16, color: trim });
      stone.upright(-opening.w / 2, opening.w / 2, opening.y, opening.y + opening.h, -0.12, { kind: "lamp", color: 0xf0b860 });
      for (const side of [-1, 1]) stone.relief(side * half, 0, 0.18, h, 0.12, trim);
      stone.relief(0, h - 0.24, half * 2 + 0.1, 0.24, 0.22, BRASS);
    });
  }
  const top = y + 0.25 + h;
  spin(site, CORNER, top, DOME, sides, JADE);
  for (let i = 0; i < sides; i += 1) {
    const turn = ((i + 0.5) * Math.PI * 2) / sides;
    site.within(CORNER.x, top, CORNER.z, turn, () => {
      for (let k = 2; k < DOME.length; k += 1) {
        const [[low, wide], [high, narrow]] = [DOME[k - 1]!, DOME[k]!];
        stone.quad([-0.07, low, wide + 0.05], [0.07, low, wide + 0.05], [0.07, high, narrow + 0.05], [-0.07, high, narrow + 0.05], "plain", BRASS);
      }
    });
  }
  spin(site, CORNER, top + 3.5, [[0, 0.95], [0.18, 0.95], [0.3, 0.6], [0.9, 0.5], [1, 0.72], [1.15, 0.72]], 12, BRASS);
}

export const PERCH = DRUM.y + 0.25 + DRUM.h + 3.5 + 1.15;

function coverRoof(site: Site): void {
  const { stone } = site;
  const pave = (x0: number, x1: number, z0: number, z1: number) => stone.quad([x0, ROOF, z1], [x1, ROOF, z1], [x1, ROOF, z0], [x0, ROOF, z0], "tiles", 0xb9a98e, [4, 4, 0, 0]);
  pave(-STORE.w / 2, CORNER.x, -STORE.d, 0);
  pave(CORNER.x, STORE.w / 2, -STORE.d, CORNER.z);
  for (const [x, z] of [[-9, -4], [-5.4, -4.6], [-1.8, -4], [8.6, -13], [8.2, -17]] as const) {
    site.hang("cafe_set", x, ROOF, z, 1, x);
    site.hang("parasol", x, ROOF, z, 1, z);
  }
  stone.box(-6, ROOF, -18, 7, 3, 6, site.trim, "stucco", "gravel");
  stone.box(-6, ROOF + 3, -18, 7.3, 0.16, 6.3, site.trim, "plain", "gravel");
  hatch(site, 5, ROOF, -22);
  for (const x of [1.5, 3.2]) spin(site, { x, z: -21 }, ROOF, [[0, 0.5], [0.9, 0.5], [1, 0.7], [1.2, 0.7]], 10, IRON);
}

export function raiseDepartmentStore(site: Site, { color }: Building): void {
  const wall: Finish = { kind: "stone", color, plan: BLANK };
  for (const front of FRONTS) raiseFront(site, front, wall);
  raiseCorner(site, wall);
  crownCorner(site);
  coverRoof(site);
  site.within(DOORS.x, 0, 0, 0, () => nameBoard(site, STORE_NAME, 0, CANOPY.y + CANOPY.h + 0.05, 9, CANOPY.out - 0.1, BRONZE));
  finial(site, { x: -STORE.w / 2 + 0.3, z: -0.3 }, ROOF + PARAPET + 0.1, 0.2);
}

export function glazeDepartmentStore(site: Site): void {
  const rnd = seeded(LIGHTS);
  const light = (opening: Opening, width: number) => site.glaze(opening, GLASS - 0.02, { width, sill: 0.8, seed: rnd() }, "single", BRONZE);
  for (const front of FRONTS) site.within(front.x, 0, front.z, front.turn, () => {
    for (let storey = 0; storey < FLOORS.length; storey += 1) for (const opening of openingsOn(front, storey)) {
      if (opening === entrance) paint(site, opening, BRONZE);
      else if (storey > 0 || !front.isStreet) light(opening, opening.w * 1.5);
    }
  });
  for (let storey = 1; storey < FLOORS.length; storey += 1) aroundCorner(site, CORNER.reach, () => light(upstairs(0, FACET_WIDTH - 0.16, storey), 4));
}
