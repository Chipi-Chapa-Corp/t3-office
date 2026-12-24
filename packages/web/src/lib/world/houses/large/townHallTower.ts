import { BLANK, type Finish, type Opening } from "../../masonry.ts";
import { brackets } from "../../roofs.ts";
import type { Site } from "../../site.ts";
import { BRASS, IRON, keystone, sill, surround } from "../ornaments.ts";
import { frame, glaze, LAMPLIGHT } from "./hallWindows.ts";
import { BELFRY, BELL_ARCH, BELL_HATCH, DIAL, EAVES, SLAB, SLITS, STOREYS, TOWER, TOWN_HALL } from "./townHallPlan.ts";
import { without } from "./townHallInside.ts";
import { COPPER, JOINERY, lightRoom, quoins } from "./townHallWalls.ts";
import { around, finial, spin } from "./turning.ts";

const CROWN = BELFRY.y + BELFRY.h;
const DOME = [[0, 3.05], [0.35, 3], [1.1, 2.75], [1.9, 2.15], [2.6, 1.35], [3, 1.05]] as const;
const LANTERN = { y: CROWN + 3.3, h: 1.8, reach: 0.78, posts: 8 } as const;
const SPIRE = [[0, 1.2], [0.4, 0.95], [1.1, 0.42], [1.5, 0.34], [6, 0.03]] as const;
const TIP = LANTERN.y + LANTERN.h + 6;
const TURRET = { x: -TOWN_HALL.w / 2, z: 0, reach: 1.3, sides: 8, from: 3.6, foot: 5, top: EAVES + 1.2 } as const;
const HIDDEN = Math.cos((3 * Math.PI) / 8);

function raiseShaft(site: Site, brick: Finish): void {
  const { stone, trim } = site;
  const w = TOWER.half * 2;
  around(site, TOWER, TOWER.half, 4, () => {
    stone.pierced({ x0: -w / 2, x1: w / 2, y0: EAVES, y1: DIAL.from }, SLITS, brick, { depth: TOWN_HALL.wall, color: trim });
    stone.upright(-w / 2, w / 2, DIAL.from, TOWER.top, 0, brick);
    for (const slit of SLITS) {
      surround(site, slit, 0.16, 0.12);
      frame(site, slit, JOINERY);
      glaze(site, slit);
      sill(site, slit);
    }
    quoins(site, w, EAVES, TOWER.top - 0.7);
    stone.relief(0, DIAL.from - 0.2, w + 0.3, 0.28, 0.2, trim);
    stone.relief(0, DIAL.y - DIAL.half - 0.25, DIAL.half * 2 + 0.5, DIAL.half * 2 + 0.5, 0.14, trim, 0, "stone");
    stone.upright(-DIAL.half, DIAL.half, DIAL.y - DIAL.half, DIAL.y + DIAL.half, 0.16, { kind: "clock", color: 0xffffff });
    for (const side of [-1, 1]) stone.relief(side * (DIAL.half + 0.12), DIAL.y - DIAL.half - 0.12, 0.1, DIAL.half * 2 + 0.24, 0.2, BRASS);
    for (const y of [DIAL.y - DIAL.half - 0.17, DIAL.y + DIAL.half + 0.07]) stone.relief(0, y, DIAL.half * 2 + 0.34, 0.1, 0.2, BRASS);
    brackets(site, w, TOWER.top, 0.58, 0.62, 0.44);
    stone.relief(0, TOWER.top + 0.3, w + 0.9, 0.85, 0.45, brick.color, 0, "brick");
    stone.relief(0, TOWER.top + 1.15, w + 1.04, 0.14, 0.52, trim);
  });
  const reach = TOWER.half + 0.5;
  const deck = { x0: TOWER.x - reach, x1: TOWER.x + reach, z0: TOWER.z - reach, z1: TOWER.z + reach };
  for (const { x0, x1, z0, z1 } of without(deck, [BELL_HATCH])) stone.box((x0 + x1) / 2, TOWER.top, (z0 + z1) / 2, x1 - x0, SLAB, z1 - z0, trim);
  for (const across of [-1, 1]) for (const deep of [-1, 1]) {
    const at = { x: TOWER.x + across * TOWER.half, z: TOWER.z + deep * TOWER.half };
    spin(site, at, TOWER.top + 0.3, [[0, 0.62], [2.3, 0.62]], 8, trim);
    spin(site, at, TOWER.top + 2.6, [[0, 0.78], [0.2, 0.78], [0.7, 0.55], [2.2, 0.04]], 8, COPPER);
    finial(site, at, TOWER.top + 4.7, 0.12);
  }
}

function raiseBelfry(site: Site, brick: Finish): void {
  const { stone, trim } = site;
  const { half, y, h, wall } = BELFRY;
  around(site, TOWER, half, 4, () => {
    stone.pierced({ x0: -half, x1: half, y0: y, y1: y + h }, [BELL_ARCH], brick, { depth: wall, color: trim });
    surround(site, BELL_ARCH, 0.24, 0.12);
    keystone(site, BELL_ARCH);
    quoins(site, half * 2, y, y + h - 0.3);
    stone.quad([-BELL_ARCH.w / 2, BELL_ARCH.y, -0.1], [BELL_ARCH.w / 2, BELL_ARCH.y, -0.1], [BELL_ARCH.w / 2, BELL_ARCH.y + 0.95, -0.1], [-BELL_ARCH.w / 2, BELL_ARCH.y + 0.95, -0.1], "rail", IRON);
    stone.relief(0, CROWN - 0.3, half * 2 + 0.5, 0.3, 0.26, trim);
  });
  around(site, TOWER, wall - half, 4, () => stone.pierced({ x0: wall - half, x1: half - wall, y0: y, y1: y + h }, [BELL_ARCH], { ...brick, plan: BLANK }, null));
  stone.box(TOWER.x, CROWN, TOWER.z, half * 2 + 1.1, 0.3, half * 2 + 1.1, trim);
}

function hangBell(site: Site): void {
  const { half, y, wall } = BELFRY;
  spin(site, TOWER, y + 2.1, [[0, 0.98], [0.12, 0.92], [0.5, 0.66], [1.05, 0.55], [1.3, 0.3], [1.4, 0.05]], 14, 0x9a7338);
  site.stone.box(TOWER.x, y + 3.5, TOWER.z, (half - wall) * 2, 0.22, 0.24, IRON);
}

function crownTower(site: Site): void {
  const { stone } = site;
  spin(site, TOWER, CROWN + 0.3, DOME, 8, COPPER);
  around(site, TOWER, LANTERN.reach, LANTERN.posts, () => stone.box(0, LANTERN.y, 0, 0.12, LANTERN.h, 0.12, COPPER));
  stone.box(TOWER.x, LANTERN.y + 0.3, TOWER.z, 0.7, 1.1, 0.7, LAMPLIGHT, "lamp");
  spin(site, TOWER, LANTERN.y + LANTERN.h, SPIRE, 8, COPPER);
  finial(site, TOWER, TIP - 0.1, 0.22);
  site.within(TOWER.x, TIP + 0.75, TOWER.z, 0.7, () => {
    for (const turn of [0, Math.PI]) site.within(0, 0, 0, turn, () => {
      const nose = turn === 0 ? 1 : -1;
      stone.beam([-0.9 * nose, 0], [0.9 * nose, 0], 0.06, 0.02, BRASS);
      stone.quad([nose * 0.55 - 0.25, -0.02, 0.03], [nose * 0.55 + 0.25, -0.02, 0.03], [nose * 0.55 + 0.1, 0.42, 0.03], [nose * 0.55 - 0.1, 0.42, 0.03], "plain", BRASS);
      stone.quad([-nose * 0.75 - 0.22, -0.2, 0.03], [-nose * 0.75 + 0.22, -0.2, 0.03], [-nose * 0.75 + 0.22, 0.3, 0.03], [-nose * 0.75 - 0.22, 0.3, 0.03], "plain", BRASS);
    });
  });
}

const turretWindow = (y: number, h: number): Opening => ({ x: 0, y, w: 0.56, h, arch: 0.28 });
const TURRET_WINDOWS = [turretWindow(STOREYS[1].y + 0.75, 3.1), turretWindow(10.8, 1.7)] as const;
const isOutside = (turn: number): boolean => -Math.sin(turn) > HIDDEN || Math.cos(turn) > HIDDEN;

function raiseTurret(site: Site, brick: Finish): void {
  const { stone, trim } = site;
  const { reach, sides, from, foot, top } = TURRET;
  const half = reach * Math.tan(Math.PI / sides);
  const split = STOREYS[1].top;
  const ring = (y: number, grow: number, h: number) => around(site, TURRET, reach, sides, () => stone.relief(0, y, (reach + grow) * Math.tan(Math.PI / sides) * 2, h, grow, trim));
  around(site, TURRET, reach, sides, (turn) => {
    if (!isOutside(turn)) return stone.upright(-half, half, EAVES, top, 0, brick);
    TURRET_WINDOWS.forEach((opening, i) => {
      stone.pierced({ x0: -half, x1: half, y0: i ? split : foot, y1: i ? top : split }, [opening], brick, { depth: 0.2, color: trim });
      surround(site, opening, 0.1, 0.05);
      sill(site, opening, trim, 0.1);
    });
  });
  spin(site, TURRET, from, [[0, 0.08], [0.35, 0.5], [0.8, 1], [foot - from, reach * 1.08]], sides, trim);
  for (const [y, grow] of [[foot, 0.14], [split - 0.13, 0.12], [top - 0.3, 0.22]] as const) ring(y, grow, 0.28);
  spin(site, TURRET, top, [[0, reach + 0.42], [0.35, reach + 0.1], [1.2, 0.95], [4.4, 0.05]], sides, COPPER);
  finial(site, TURRET, top + 4.3, 0.16);
}

export function raiseTownHallTower(site: Site, brick: Finish): void {
  raiseShaft(site, brick);
  raiseBelfry(site, brick);
  crownTower(site);
  raiseTurret(site, brick);
  site.shade.box(TOWER.x, EAVES, TOWER.z, TOWER.half * 2, CROWN - EAVES + 3, TOWER.half * 2, 0);
}

export function glazeTownHallTower(site: Site, rnd: () => number): void {
  hangBell(site);
  around(site, TOWER, TOWER.half, 4, () => SLITS.forEach((slit) => lightRoom(site, slit, rnd)));
  around(site, TURRET, TURRET.reach, TURRET.sides, (turn) => {
    if (isOutside(turn)) for (const opening of TURRET_WINDOWS) lightRoom(site, opening, rnd);
  });
}
