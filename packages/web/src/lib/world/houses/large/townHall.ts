import { TOWN_HALL_NAME } from "../../houseRow.ts";
import { BLANK, type Finish, type Plan, type Point } from "../../masonry.ts";
import type { Building } from "../../plan.ts";
import { seeded } from "../../random.ts";
import { stack } from "../roofLife.ts";
import { blend } from "../../sculptor.ts";
import type { Site } from "../../site.ts";
import { balcony, BRASS, IRON, sill, surround } from "../ornaments.ts";
import { LAMPLIGHT, litHall } from "./hallWindows.ts";
import { DOOR, EAVES, PORTAL, STEPS, STOREYS, TOWER, TOWN_HALL } from "./townHallPlan.ts";
import { raiseTownHallInside } from "./townHallInside.ts";
import { glazeTownHallTower, raiseTownHallTower } from "./townHallTower.ts";
import { COPPER, glazeTownHallWalls, hangPortalLamps, JOINERY, raiseTownHallWalls } from "./townHallWalls.ts";
import { banner, nameBoard, TRADE } from "./tradeDress.ts";

const SLATE = 0x4b5661;
const SLATED: Plan = [1, 1, 0, 0.35];
const ROOF = { over: 0.5, ridge: 19.6, hip: 6.4 } as const;
const GABLE = { steps: 5, rise: 1.2, shrink: 0.82, thick: 0.5 } as const;
const [HALF, MIDDLE] = [TOWN_HALL.w / 2, -TOWN_HALL.d / 2];
const SHAFT = TOWN_HALL.wall / 2;
const PITCH = (ROOF.ridge - EAVES) / -MIDDLE;
const HIP_PITCH = (ROOF.ridge - EAVES) / ROOF.hip;
const DORMER = { half: 0.68, h: 1.35, setBack: 1.7, rise: 0.75 } as const;
const LIGHTS = 41;
const BALCONY = { w: 8.3, out: 1.05 } as const;

function coverRoof(site: Site): void {
  const { stone } = site;
  const { over, ridge, hip } = ROOF;
  const [x0, x1, near, far] = [-HALF - over, HALF + over, over, -TOWN_HALL.d - over];
  const [r0, r1] = [hip - HALF, HALF - hip];
  const slope = (...corners: readonly [Point, Point, Point, Point]) => stone.quad(...corners, "slate", SLATE, SLATED);
  const front = (x: number, up: number): Point => [x, EAVES + (ridge - EAVES) * up, near + (MIDDLE - near) * up];
  const [leftHip, rightHip] = [(up: number) => front(x0 + (r0 - x0) * up, up), (up: number) => front(x1 + (r1 - x1) * up, up)];
  const [west, east, north] = [TOWER.x - TOWER.half + SHAFT, TOWER.x + TOWER.half - SHAFT, TOWER.z - TOWER.half + SHAFT];
  const [behind, beside] = [(north - near) / (MIDDLE - near), (east - x1) / (r1 - x1)];
  slope(leftHip(0), front(west, 0), front(west, behind), leftHip(behind));
  slope(front(east, 0), rightHip(0), rightHip(beside), rightHip(beside));
  slope(leftHip(behind), rightHip(behind), rightHip(1), leftHip(1));
  slope([x1, EAVES, far], [x0, EAVES, far], [r0, ridge, MIDDLE], [r1, ridge, MIDDLE]);
  const [, height, hipZ] = rightHip(beside);
  const backHip: Point = [east, height, MIDDLE * 2 - hipZ];
  slope(rightHip(0), [x1, EAVES, far], backHip, rightHip(beside));
  slope([east, height, north], backHip, rightHip(1), rightHip(behind));
  slope([x0, EAVES, far], [x0, EAVES, near], [r0, ridge, MIDDLE], [r0, ridge, MIDDLE]);
  stone.box(0, ridge - 0.08, MIDDLE, r1 - r0, 0.2, 0.3, COPPER);
  for (let x = r0 + 0.3; x < r1; x += 0.6) stone.tube(x, ridge + 0.12, MIDDLE, 0.34, 0.06, 0.01, 4, COPPER);
  for (const x of [r0, r1]) {
    stone.tube(x, ridge, MIDDLE, 0.9, 0.16, 0.05, 6, COPPER);
    stone.tube(x, ridge + 0.9, MIDDLE, 0.3, 0.14, 0.14, 8, BRASS);
  }
}

function dormer(site: Site, x: number, y: number, z: number, turn: number, pitch: number): void {
  const { half, h, rise } = DORMER;
  const opening = { x: 0, y: 0.2, w: 0.8, h: 1.05, arch: 0.2 };
  const cheek: Finish = { kind: "plain", color: COPPER };
  const [deep, top] = [h / pitch, (h + rise) / pitch];
  site.within(x, y, z, turn, () => {
    const { stone, trim } = site;
    stone.walls(-half, half, -deep, 0, 0, h, null, cheek, null);
    stone.pierced({ x0: -half, x1: half, y0: 0, y1: h }, [opening], { kind: "plain", color: trim }, { depth: 0.12, color: trim });
    stone.upright(-opening.w / 2, opening.w / 2, opening.y, opening.y + opening.h, -0.11, { kind: "pane", color: JOINERY, plan: litHall(opening.arch / (opening.w / 2)) });
    sill(site, opening, trim, 0.1);
    stone.quad([-half - 0.12, h, 0.1], [half + 0.12, h, 0.1], [0, h + rise, 0.1], [0, h + rise, 0.1], "plain", trim);
    stone.quad([half + 0.14, h - 0.06, 0.16], [half + 0.14, h - 0.06, -deep], [0, h + rise, -top], [0, h + rise, 0.16], "plain", COPPER);
    stone.quad([-half - 0.14, h - 0.06, -deep], [-half - 0.14, h - 0.06, 0.16], [0, h + rise, 0.16], [0, h + rise, -top], "plain", COPPER);
    stone.tube(0, h + rise, 0.1, 0.3, 0.05, 0.01, 5, BRASS);
  });
}

function lightRoof(site: Site, brick: Finish): void {
  const { setBack } = DORMER;
  const [low, lowAtHip] = [EAVES + setBack * PITCH, EAVES + setBack * HIP_PITCH];
  for (const x of [-10.6, 4]) dormer(site, x, low, -setBack, 0, PITCH);
  for (const x of [-9, -5.4, -1.8, 1.8, 5.4, 9]) dormer(site, x, low, setBack - TOWN_HALL.d, Math.PI, PITCH);
  for (const side of [-1, 1]) for (const z of [-3, 0, 3]) dormer(site, side * (HALF - setBack), lowAtHip, MIDDLE + z, (side * Math.PI) / 2, HIP_PITCH);
  for (const [x, z] of [[-7.4, -13.2], [6.4, -13.2]] as const) stack(site, x, ROOF.ridge - 3.4, z, 4.6, 1.7, brick.color);
}

function stepGable(site: Site, brick: Finish): void {
  const { stone, trim } = site;
  const { steps, rise, shrink, thick } = GABLE;
  const peak = EAVES + rise * (steps - 1) + 0.4;
  site.within(PORTAL.x, 0, PORTAL.out, 0, () => {
    for (let i = 0; i < steps; i += 1) {
      const [half, y] = [PORTAL.half - i * shrink, EAVES + i * rise];
      stone.box(0, y, -thick / 2, half * 2, rise, thick, brick.color, "brick");
      for (const side of [-1, 1]) {
        const x = side * (half - shrink / 2);
        stone.box(x, y + rise, -thick / 2, shrink + 0.16, 0.14, thick + 0.2, trim);
        stone.box(x + side * 0.14, y + rise + 0.14, -thick / 2, 0.26, 0.34, 0.26, trim);
        stone.tube(x + side * 0.14, y + rise + 0.48, -thick / 2, 0.24, 0.13, 0.02, 6, trim);
      }
    }
    const crest = EAVES + steps * rise;
    stone.box(0, crest, -thick / 2, 0.9, 0.9, thick, trim);
    stone.box(0, crest + 0.9, -thick / 2, 1.1, 0.14, thick + 0.16, trim);
    stone.tube(0, crest + 1.04, -thick / 2, 0.5, 0.24, 0.24, 8, BRASS);
    stone.tube(0, crest + 1.54, -thick / 2, 0.9, 0.03, 0.02, 5, BRASS);
    for (const [x, y, w, h] of [[0, EAVES + 0.55, 1.35, 3], [-1.95, EAVES + 0.55, 1, 1.9], [1.95, EAVES + 0.55, 1, 1.9]] as const) {
      const opening = { x, y, w, h, arch: w / 2 };
      stone.upright(x - w / 2, x + w / 2, y, y + h, 0.02, { kind: "pane", color: JOINERY, plan: litHall(1) });
      surround(site, opening, 0.18, 0.12);
      sill(site, opening);
    }
    for (const side of [-1, 1]) {
      const [eave, back] = [side * (PORTAL.half - 0.1), -(PORTAL.out + 0.1)];
      const [low, deep] = [EAVES, -PORTAL.out - (peak - EAVES) / PITCH];
      const slope = side > 0
        ? ([[eave, low, back], [eave, low, back - 0.01], [0, peak, deep], [0, peak, back]] as const)
        : ([[eave, low, back - 0.01], [eave, low, back], [0, peak, back], [0, peak, deep]] as const);
      stone.quad(...slope, "slate", SLATE, SLATED);
    }
  });
}

function layApproach(site: Site): void {
  const { stone, trim } = site;
  const { half, out, treads, cheek, cheekTop } = STEPS;
  const rise = STOREYS[0].y / treads;
  const worn = blend(trim, 0, 0.12);
  site.within(PORTAL.x, 0, 0, 0, () => {
    for (let i = 0; i < treads; i += 1) {
      const reach = out - i * 0.36;
      stone.box(0, 0, reach / 2, half * 2, rise * (i + 1), reach, i % 2 ? worn : trim, "plain", "stone");
    }
    for (const side of [-1, 1]) {
      const x = side * (half + cheek / 2);
      stone.box(x, 0, out / 2, cheek, cheekTop - 0.12, out, trim, "stone");
      stone.box(x, cheekTop - 0.12, out / 2, cheek + 0.12, 0.12, out + 0.12, trim);
      const lamp = out - 0.3;
      stone.tube(x, cheekTop, lamp, 0.16, 0.15, 0.09, 8, IRON);
      stone.tube(x, cheekTop + 0.16, lamp, 1.5, 0.055, 0.04, 8, IRON);
      stone.tube(x, cheekTop + 1.66, lamp, 0.1, 0.06, 0.16, 8, IRON);
      stone.tube(x, cheekTop + 1.76, lamp, 0.2, 0.13, 0.2, 10, LAMPLIGHT, false);
      stone.tube(x, cheekTop + 1.96, lamp, 0.16, 0.2, 0.09, 10, LAMPLIGHT);
      stone.tube(x, cheekTop + 2.12, lamp, 0.16, 0.12, 0.02, 8, BRASS);
      site.hang("small_plant", x, cheekTop, 0.55, 1.5);
    }
  });
}

function dressPortal(site: Site): void {
  site.within(PORTAL.x, 0, PORTAL.out, 0, () => {
    nameBoard(site, TOWN_HALL_NAME, 0, STOREYS[0].y + DOOR.h + 0.18, 5, 0.12, JOINERY, 0.56);
    balcony(site, 0, STOREYS[1].y, BALCONY.w, BALCONY.out);
    for (const [i, x] of [-3.1, -1.9, 0, 1.9, 3.1].entries()) site.hang(i % 2 ? "window_box_mixed" : "window_box_red", x, STOREYS[1].y + 0.66, BALCONY.out);
    for (const [x, color] of [[-1.5, TRADE.coral], [1.5, TRADE.teal]] as const) banner(site, x, 9.75, 0.24, 0.62, 3.3, color);
  });
}

export function raiseTownHall(site: Site, { seed, color }: Building): void {
  const brick: Finish = { kind: "brick", color, plan: BLANK };
  raiseTownHallWalls(site, brick, seeded(seed));
  hangPortalLamps(site);
  raiseTownHallInside(site);
  dressPortal(site);
  layApproach(site);
  coverRoof(site);
  lightRoof(site, brick);
  stepGable(site, brick);
  raiseTownHallTower(site, brick);
}

export function glazeTownHall(site: Site): void {
  const rnd = seeded(LIGHTS);
  glazeTownHallWalls(site, rnd);
  glazeTownHallTower(site, rnd);
}
