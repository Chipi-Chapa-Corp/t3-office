import { ARCHWAY } from "./levels.ts";
import { LOOKOUT, raiseLookout } from "./lookout.ts";
import { BLANK, type Finish, type Masonry } from "./masonry.ts";
import type { Building, LandmarkKind } from "./plan.ts";
import { seeded } from "./random.ts";
import { cornice, FREE, gableWall, pitched } from "./roofs.ts";
import { type Site, TRIM } from "./site.ts";

export const CHURCH_TOWER = { half: 1.9, out: 1.2 } as const;
const SILO = 15.4;
const THRESHOLD = 0.02;
const UNDER_TILES = 0.12;
const LEAD = 0x4d5a5a;
const FAR_FROM_CORNERS = 30;
const GILT = 0xc09a4e;
const FOOTING = 0xb9ae9c;
const IRON = 0x2a2e36;

export function spire(m: Masonry, half: number, y: number, z: number, h: number, color: number): void {
  for (let side = 0; side < 4; side += 1) {
    m.within(0, 0, z, (side * Math.PI) / 2, () => m.quad([-half, y, half], [half, y, half], [0, y + h, 0], [0, y + h, 0], "slate", color, [1, 1, 0, 0.6]));
  }
  m.tube(0, y + h - 0.1, z, 1.1, 0.05, 0.01, 5, GILT);
}

export function fourSided(m: Masonry, z: number, draw: () => void): void {
  for (let side = 0; side < 4; side += 1) m.within(0, 0, z, (side * Math.PI) / 2, draw);
}

export function clocks(m: Masonry, z: number, y: number, half: number, size: number): void {
  fourSided(m, z, () => m.upright(-size, size, y - size, y + size, half + 0.05, { kind: "clock", color: 0xffffff }));
}

function belfry(site: Site, z: number, half: number, y: number, seed: number): void {
  const { stone } = site;
  fourSided(stone, z, () => {
    const opening = { x: 0, y, w: half * 0.8, h: 2.3, arch: half * 0.4 };
    site.glaze(opening, half + 0.03, { width: 3, sill: 0.4, seed }, "grid", LEAD);
    stone.archway(opening, 0.16, 0.12, TRIM, half);
    stone.relief(0, y - 0.14, opening.w + 0.5, 0.14, 0.18, TRIM, half);
  });
}

function coverHall(site: Site, hall: Building, eaves: number, wall: Finish, pitch: number): number {
  const h = pitched(site, hall, eaves, seeded(hall.seed), pitch, FREE, 0.36);
  gableWall(site, hall, eaves, h, wall);
  const { w, d } = hall;
  site.shade.box(0, 0, -d / 2, w, eaves - UNDER_TILES, d, 0);
  for (const side of [-1, 1]) site.shade.quad([(side * w) / 2, eaves - UNDER_TILES, 0], [0, eaves + h - UNDER_TILES, 0], [0, eaves + h - UNDER_TILES, -d], [(side * w) / 2, eaves - UNDER_TILES, -d], "plain", 0);
  return h;
}

function raiseTownGate(site: Site, { w, d, color }: Building): void {
  const { stone: m, shade } = site;
  const wall: Finish = { kind: "brick", color, plan: BLANK };
  const [top, half, high] = [7.6, 2.9, 18];
  const arch = { x: 0, y: THRESHOLD, w: ARCHWAY.w, h: ARCHWAY.h - THRESHOLD, arch: 2 };
  const face = { x0: -w / 2, x1: w / 2, y0: 0, y1: top };
  m.pierced(face, [arch], wall, { depth: d, color: 0xcabfab });
  m.within(0, 0, -d, Math.PI, () => m.pierced(face, [arch], wall, null));
  for (const [z, turn] of [[0, 0], [-d, Math.PI]] as const) {
    m.within(0, 0, z, turn, () => {
      m.archway(arch, 0.34, 0.12, TRIM);
      for (const side of [-1, 1]) m.relief(side * (arch.w / 2 + 0.17), 0, 0.34, ARCHWAY.h - 2, 0.12, TRIM);
      m.relief(0, ARCHWAY.h - 0.1, 0.5, 0.75, 0.2, TRIM);
    });
  }
  m.walls(-w / 2, w / 2, -d, 0, 0, top, null, wall, wall);
  cornice(site, { w, d }, top);
  for (const x of [-1, 1]) for (const z of [-0.2, -d + 0.2]) for (let i = 0; i < 2; i += 1) m.box(x * (w / 2 - 0.35 - i * 0.95), top, z, 0.55, 0.6, 0.4, color, "brick");
  m.walls(-half, half, -d / 2 - half, -d / 2 + half, top, high, wall, wall, wall);
  m.box(0, high - 0.1, -d / 2, half * 2 + 0.7, 0.34, half * 2 + 0.7, TRIM);
  for (const y of [top + 0.9, top + 5]) belfry(site, -d / 2, half, y, 0.4);
  clocks(m, -d / 2, high - 1.7, half, 1.15);
  spire(m, half + 0.3, high + 0.24, -d / 2, 8, 0x9a5f4a);
  for (const side of [-1, 1]) shade.box(side * (w / 2 + arch.w / 2) / 2, 0, -d / 2, (w - arch.w) / 2, top, d, 0);
  shade.box(0, ARCHWAY.h, -d / 2, w, top - ARCHWAY.h, d, 0);
  shade.box(0, top, -d / 2, half * 2, high - top + 1.6, half * 2, 0);
}

function raiseChurch(site: Site, b: Building): void {
  const { stone: m, shade } = site;
  const { w, d, color } = b;
  const wall: Finish = { kind: "stone", color, plan: BLANK };
  const [eaves, half, high] = [6.7, CHURCH_TOWER.half, 14.2];
  m.walls(-w / 2, w / 2, -d, 0, 0, eaves, wall, wall, wall);
  m.box(0, 0, -d / 2, w + 0.3, 0.5, d + 0.3, FOOTING, "stone");
  coverHall(site, b, eaves, wall, 0.62);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i += 1) {
      const back = d * ((i + 0.6) / 4.2);
      if (side > 0 && back < LOOKOUT.terrace + 2) continue;
      m.within((side * w) / 2, 0, -back, (side * Math.PI) / 2, () => {
        const opening = { x: 0, y: 2.2, w: 1, h: 3.2, arch: 0.5 };
        site.glaze(opening, 0.03, { width: 4, sill: 1.4, seed: 0.3 + i * 0.1 }, "grid", LEAD);
        m.archway(opening, 0.14, 0.1, TRIM);
        m.relief(0, 2.06, 1.4, 0.14, 0.16, TRIM);
        if (side < 0) m.relief(1.35, 0, 0.45, eaves - 1, 0.5, color, 0, "stone");
      });
    }
  }
  raiseLookout(site, b);
  const front = CHURCH_TOWER.out;
  m.walls(-half, half, front - half * 2, front, 0, high, wall, wall, wall);
  for (const y of [eaves + 0.8, high - 0.1]) m.box(0, y, front - half, half * 2 + 0.4, 0.24, half * 2 + 0.4, TRIM);
  const door = { x: 0, y: 0.1, w: 1.6, h: 2.9, arch: 0.8 };
  m.upright(-0.8, 0.8, 0.1, 2.2, front + 0.03, { kind: "planks", color: 0x5b3a26 });
  m.archway(door, 0.26, 0.16, TRIM, front);
  site.glaze({ x: 0, y: 2.2, w: 1.6, h: 0.8, arch: 0.8 }, front + 0.03, { width: 3, sill: 1, seed: 0.7 }, "grid", LEAD);
  belfry(site, front - half, half, eaves + 1.6, 0.6);
  clocks(m, front - half, high - 1.9, half, 0.9);
  spire(m, half + 0.2, high + 0.14, front - half, 8.6, LEAD);
  shade.box(0, 0, front - half, half * 2, high + 2.6, half * 2, 0);
}

export function drum(m: Masonry, z: number, r: number, y0: number, y1: number, finish: Finish): void {
  const half = r * Math.tan(Math.PI / 12);
  const h = y1 - y0;
  for (let i = 0; i < 12; i += 1) {
    const [u0, u1] = [FAR_FROM_CORNERS + i * half * 2, FAR_FROM_CORNERS + (i + 1) * half * 2];
    m.within(0, 0, z, (i * Math.PI) / 6, () => m.face([[-half, y0, r], [half, y0, r], [half, y1, r], [-half, y1, r]], [[u0, 0], [u1, 0], [u1, h], [u0, h]], [FAR_FROM_CORNERS * 3, h], finish));
  }
}

function raiseWaterTower(site: Site, { d, color }: Building): void {
  const { stone: m, shade } = site;
  const z = -d / 2;
  const [shaft, tank] = [d / 2 - 0.8, d / 2];
  const wall: Finish = { kind: "brick", color, plan: BLANK };
  m.tube(0, 0, z, 0.6, shaft + 0.25, shaft + 0.2, 12, FOOTING);
  drum(m, z, shaft, 0, 18, wall);
  for (const y of [4.6, 9.2, 13.8]) m.tube(0, y, z, 0.2, shaft + 0.12, shaft + 0.12, 12, TRIM);
  m.tube(0, 18, z, 1, shaft, tank, 12, TRIM, false);
  drum(m, z, tank, 19, 22.4, { kind: "planks", color: 0x9c7354 });
  for (const y of [19, 20.6, 22.2]) m.tube(0, y, z, 0.2, tank + 0.12, tank + 0.12, 12, y === 20.6 ? LEAD : TRIM);
  m.tube(0, 22.4, z, 2.8, tank + 0.5, 0.3, 12, LEAD, false);
  m.tube(0, 25.1, z, 1.2, 0.08, 0.02, 6, GILT);
  fourSided(m, z, () => {
    for (const [i, y] of [1.8, 6.2, 10.8, 15.2].entries()) {
      const opening = { x: 0, y, w: 0.8, h: 1.5, arch: 0.4 };
      site.glaze(opening, shaft + 0.03, { width: 2.4, sill: 0.9, seed: 0.1 + i * 0.2 }, "grid", 0x23272e);
      m.archway(opening, 0.14, 0.1, TRIM, shaft);
      m.relief(0, y - 0.12, 1.1, 0.12, 0.14, TRIM, shaft);
    }
  });
  shade.tube(0, 0, z, 19, shaft, shaft, 8, 0, false);
  shade.tube(0, 19, z, 4, tank, tank, 8, 0);
}

function raiseSkybridge(site: Site, { w, d, color }: Building): void {
  const { stone: m, shade } = site;
  const [low, eaves, ridge] = [4.9, 8.3, 9.7];
  const wall: Finish = { kind: "brick", color, plan: BLANK };
  const openings = Array.from({ length: 4 }, (_, i) => ({ x: ((i - 1.5) * w) / 4, y: low + 0.95, w: 1.7, h: 1.9, arch: 0.3 }));
  for (const [z, turn] of [[0, 0], [-d, Math.PI]] as const) {
    m.within(0, 0, z, turn, () => {
      m.pierced({ x0: -w / 2, x1: w / 2, y0: low, y1: eaves }, openings, wall, { depth: 0.16, color: TRIM });
      for (const [i, opening] of openings.entries()) {
        site.glaze(opening, -0.16, { width: 2.3, sill: 0.9, seed: 0.15 + i * 0.2 }, "grid", 0x23272e);
        m.archway(opening, 0.14, 0.08, TRIM);
      }
      for (const [y, h] of [[low - 0.1, 0.34], [eaves - 0.2, 0.24]] as const) m.relief(0, y, w, h, 0.16, TRIM);
      for (const side of [-1, 1]) m.beam([side * (w / 2), low - 1.5], [side * (w / 2 - 1.7), low], 0.2, 0.2, IRON, -0.4);
      m.quad([-w / 2, eaves, 0.3], [w / 2, eaves, 0.3], [w / 2, ridge, -d / 2], [-w / 2, ridge, -d / 2], "slate", LEAD, [1, 1, 0, 0.5]);
    });
  }
  m.box(0, low - 0.1, -d / 2, w, 0.12, d, FOOTING);
  shade.box(0, low, -d / 2, w, ridge - low - 0.5, d, 0);
}

function raiseBarn(site: Site, b: Building): void {
  const { stone: m, shade } = site;
  const { w, d, color } = b;
  const wall: Finish = { kind: "planks", color };
  const eaves = 4;
  m.walls(-w / 2, w / 2, -d, 0, 0, eaves, wall, wall, wall);
  m.box(0, 0, -d / 2, w + 0.1, 0.4, d + 0.1, FOOTING, "stone");
  const h = coverHall(site, b, eaves, wall, 0.6);
  const frame = (x: number, y: number, width: number, tall: number) => {
    m.relief(x, y, width, tall, 0.06, color);
    for (const side of [-1, 1]) m.relief(x + side * (width / 2), y, 0.16, tall, 0.1, TRIM);
    for (const level of [y, y + tall - 0.16]) m.relief(x, level, width, 0.16, 0.1, TRIM);
    for (const side of [-1, 1]) m.beam([x - (side * width) / 2, y + 0.1], [x + (side * width) / 2, y + tall - 0.1], 0.14, 0.09, TRIM);
  };
  for (const side of [-1, 1]) frame(side * 0.95, 0.1, 1.8, 3);
  frame(0, eaves + h * 0.12, 1.3, h * 0.42);
  const [x, z, r] = [w / 2 + 2, -d * 0.6, 1.6];
  m.tube(x, 0, z, SILO, r, r, 14, 0xd9d6cc, false);
  for (let y = 2.2; y < SILO; y += 2.2) m.tube(x, y, z, 0.12, r + 0.05, r + 0.05, 14, 0xa9a59d, false);
  for (const [y, up, low, high] of [[SILO, 0.9, r + 0.08, r * 0.72], [SILO + 0.9, 0.6, r * 0.72, 0.12]] as const) m.tube(x, y, z, up, low, high, 14, 0x9aa6ad, false);
  shade.tube(x, 0, z, SILO + 0.6, r, r, 8, 0);
}

export const LANDMARKS: Readonly<Record<LandmarkKind, (site: Site, building: Building) => void>> = { gate: raiseTownGate, church: raiseChurch, water_tower: raiseWaterTower, skybridge: raiseSkybridge, barn: raiseBarn };
