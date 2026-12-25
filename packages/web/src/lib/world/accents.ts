import { loft } from "./backdrop.ts";
import { clocks, drum, fourSided, spire } from "./landmarks.ts";
import { BLANK, type Finish, type Masonry } from "./masonry.ts";
import type { AccentKind, Building } from "./plan.ts";
import { type Site, STOREY, TRIM } from "./site.ts";

type Bulge = readonly [radius: number, y: number];

const SLATE: Finish = { kind: "slate", color: 0x55606f };
const TILE: Finish = { kind: "slate", color: 0x9a5f4a };
const VERDIGRIS = 0x7fa694;
const GILT = 0xc09a4e;
const LEAD = 0x4d5a5a;
const LANTERN = 0xffc878;

function turn(m: Masonry, z: number, y: number, profile: readonly Bulge[], color: number): void {
  for (let i = 1; i < profile.length; i += 1) {
    const [[low, from], [high, to]] = [profile[i - 1]!, profile[i]!];
    m.tube(0, y + from, z, to - from, low, high, 12, color, false);
  }
}

function lancets(site: Site, z: number, half: number, y: number, h: number): void {
  fourSided(site.stone, z, () => {
    for (const side of [-1, 1]) {
      site.glaze({ x: side * half * 0.42, y, w: half * 0.5, h, arch: half * 0.25 }, half + 0.03, { width: 3, sill: 0.4, seed: 0.4 }, "grid", LEAD);
    }
  });
}

function beacon(m: Masonry, z: number, half: number, y: number, h: number): void {
  fourSided(m, z, () => m.upright(-half * 0.45, half * 0.45, y, y + h, half + 0.04, { kind: "lamp", color: LANTERN }));
}

function pinnacles(m: Masonry, z: number, half: number, y: number, h: number): void {
  for (const x of [-half, half]) for (const deep of [-half, half]) m.within(x, 0, z + deep, 0, () => loft(m, 0, [[0.45, 0.45, y], [0.45, 0.45, y + h * 0.4], [0, 0, y + h]], { kind: "plain", color: TRIM }));
}

function raiseCathedral(site: Site, { w, d, color }: Building): void {
  const m = site.stone;
  const wall: Finish = { kind: "stone", color, plan: BLANK };
  const nave = w * 0.27;
  const [aisles, eaves, ridge, tower, high] = [8, 16, 24, w * 0.19, 26];
  m.walls(-w / 2, w / 2, -d, -tower, 0, aisles, wall, wall, wall);
  loft(m, -d / 2, [[w / 2, d / 2, aisles], [nave, d / 2, aisles + 3]], wall, SLATE);
  m.walls(-nave, nave, -d, -0.6, aisles, eaves, wall, { ...wall, plan: [2.6, 9, 0, 0.3] }, wall);
  loft(m, -d / 2 - 0.3, [[nave + 0.3, d / 2 - 0.3, eaves], [0, d / 2 - 0.3, ridge]], wall, SLATE);
  loft(m, -d * 0.66, [[w / 2, nave, 0], [w / 2, nave, eaves]], wall);
  loft(m, -d * 0.66, [[w / 2, nave + 0.3, eaves], [w / 2, 0, ridge]], SLATE, wall);
  spire(m, 1.1, ridge - 1, -d * 0.66, 11, VERDIGRIS);
  site.glaze({ x: 0, y: aisles + 1.5, w: 3.4, h: 5.4, arch: 1.7 }, -0.55, { width: 4, sill: 1, seed: 0.6 }, "grid", LEAD);
  for (const side of [-1, 1]) {
    m.within(side * (w / 2 - tower), 0, -tower, 0, () => {
      m.walls(-tower, tower, -tower, tower, 0, high, wall, wall, wall);
      for (const y of [aisles, eaves, high - 0.4]) m.box(0, y, 0, tower * 2 + 0.5, 0.4, tower * 2 + 0.5, TRIM);
      lancets(site, 0, tower, eaves + 1.4, 6.6);
      pinnacles(m, 0, tower - 0.2, high, 4.6);
      turn(m, 0, high, [[tower * 0.98, 0], [tower * 0.62, 7], [0.06, 20]], LEAD);
      m.tube(0, high + 19.8, 0, 2, 0.1, 0.02, 5, GILT);
    });
  }
}

function raiseMinster(site: Site, { w, d, color }: Building): void {
  const m = site.stone;
  const wall: Finish = { kind: "brick", color, plan: BLANK };
  const [eaves, ridge, half, high] = [15, 27, 4.4, 31];
  const z = 1 - half;
  m.walls(-w / 2, w / 2, -d, -1, 0, eaves, wall, { ...wall, plan: [3.2, eaves, 0, 0.2] }, wall);
  loft(m, -d / 2 - 0.5, [[w / 2 + 0.3, d / 2 - 0.5, eaves], [0, d / 2 - 0.5, ridge]], wall, TILE);
  m.walls(-half, half, z - half, z + half, 0, high, wall, wall, wall);
  for (const y of [eaves, 23, high - 0.4]) m.box(0, y, z, half * 2 + 0.6, 0.45, half * 2 + 0.6, TRIM);
  for (const y of [eaves + 1.6, 24.4]) lancets(site, z, half, y, 5);
  for (const x of [-half, half]) {
    for (const deep of [-half, half]) {
      m.tube(x, high - 4, z + deep, 8, 1.1, 1.1, 8, color, false);
      m.tube(x, high + 4, z + deep, 0.3, 1.35, 1.35, 8, TRIM);
      m.tube(x, high + 4.3, z + deep, 5.4, 1.3, 0.05, 8, VERDIGRIS, false);
    }
  }
  turn(m, z, high, [[half, 0], [2.7, 4], [2.3, 4.6], [0.06, 17]], VERDIGRIS);
  m.tube(0, high + 16.8, z, 1.6, 0.1, 0.02, 5, GILT);
}

function raiseBelfry(site: Site, { w, d, color, floors }: Building): void {
  const m = site.stone;
  const wall: Finish = { kind: "brick", color, plan: BLANK };
  const eaves = floors * STOREY;
  const [half, high, z] = [2.5, 27, -3.2];
  m.walls(-w / 2, w / 2, -d, 0, 0, eaves, { ...wall, plan: [2, STOREY, 0, 0.2] }, { ...wall, plan: [2, STOREY, 0, 0.6] }, wall);
  m.box(0, eaves - 0.2, -d / 2, w + 0.6, 0.4, d + 0.6, TRIM);
  loft(m, -d / 2, [[w / 2 + 0.3, d / 2 + 0.3, eaves], [w / 2 - 3, 0, eaves + 6.4]], TILE);
  m.walls(-half, half, z - half, z + half, 0, high, wall, wall, wall);
  loft(m, z, [[half, half, high - 1.4], [half + 0.8, half + 0.8, high - 0.2], [half + 0.8, half + 0.8, high + 1.2]], { kind: "plain", color: TRIM });
  m.box(0, high + 0.5, z, half * 2 + 1.4, 0.1, half * 2 + 1.4, LEAD);
  lancets(site, z, half, eaves + 7, 3.6);
  clocks(m, z, high - 4, half, 1.5);
  pinnacles(m, z, half + 0.4, high + 1.2, 3.4);
  drum(m, z, 1.9, high, high + 5.6, wall);
  beacon(m, z, 1.9, high + 2, 2.8);
  turn(m, z, high + 5.6, [[2.3, 0], [2.5, 0.9], [2.1, 2.1], [1.1, 3], [0.75, 3.8], [0.75, 5.2], [1.15, 5.8], [0.9, 6.7], [0.2, 7.8], [0.05, 10.4]], VERDIGRIS);
  m.tube(0, high + 15.6, z, 1.6, 0.08, 0.02, 5, GILT);
}

function raiseOpera(site: Site, { w, d, color }: Building): void {
  const m = site.stone;
  const wall: Finish = { kind: "stone", color, plan: [2.4, 6.5, 0, 0.3] };
  const [eaves, r, z] = [13, d * 0.41, -d / 2];
  m.walls(-w / 2, w / 2, -d, 0, 0, eaves, wall, wall, wall);
  for (const y of [6.4, eaves - 0.4]) m.box(0, y, z, w + 0.7, 0.5, d + 0.7, TRIM);
  loft(m, -1.4, [[w * 0.28, 1.9, eaves], [0, 1.9, eaves + 3.2]], { kind: "plain", color: TRIM }, { kind: "plain", color: VERDIGRIS });
  for (const side of [-1, 1]) m.within(side * (w / 2 - 2.2), 0, z, 0, () => loft(m, 0, [[2.2, d / 2, eaves], [1.5, d / 2 - 0.8, eaves + 2.6], [0, d / 2 - 2.4, eaves + 3.6]], { kind: "plain", color: VERDIGRIS }));
  const spring = eaves + 7;
  drum(m, z, r, eaves, spring, { kind: "stone", color, plan: [2 * r * Math.tan(Math.PI / 12), 7, 0, 0.7] });
  m.tube(0, spring - 0.2, z, 0.5, r + 0.35, r + 0.35, 12, TRIM);
  turn(m, z, spring + 0.3, [[r, 0], [r * 0.96, 2.4], [r * 0.8, 4.8], [r * 0.52, 6.8], [r * 0.2, 7.8]], VERDIGRIS);
  turn(m, z, spring + 8, [[1.3, 0], [1.3, 2.2], [1.6, 2.3], [1, 3.4], [0.1, 4.6]], TRIM);
  beacon(m, z, 1.3, spring + 8.3, 1.6);
  m.tube(0, spring + 12.4, z, 1.8, 0.09, 0.02, 5, GILT);
}

function raiseBrewery(site: Site, { w, d, color, floors }: Building): void {
  const m = site.stone;
  const wall: Finish = { kind: "brick", color, plan: BLANK };
  const eaves = floors * STOREY;
  const kiln = 2.8;
  m.walls(-w / 2, w / 2, -d, 0, 0, eaves, { ...wall, plan: [2.4, STOREY, 0, 0.4] }, wall, wall);
  loft(m, -d / 2, [[w / 2, d / 2 + 0.3, eaves], [w / 2, 0, eaves + 4.4]], SLATE, wall);
  m.within(-w / 2 + kiln, 0, -d / 2, 0, () => {
    m.walls(-kiln, kiln, -kiln, kiln, 0, eaves + 6, wall, wall, wall);
    loft(m, 0, [[kiln + 0.3, kiln + 0.3, eaves + 6], [0.8, 0.8, eaves + 11], [0.8, 0.8, eaves + 12.4], [1.1, 1.1, eaves + 12.5], [0, 0, eaves + 14]], SLATE);
  });
  m.within(w / 2 - 2, 0, -d / 2, 0, () => {
    m.tube(0, 0, 0, 38, 1.9, 1.1, 12, color, false);
    for (const [y, r] of [[28, 1.5], [36, 1.35], [37.6, 1.5]] as const) m.tube(0, y, 0, 0.5, r, r, 12, TRIM);
  });
}

export const ACCENTS: Readonly<Record<AccentKind, (site: Site, building: Building) => void>> = { cathedral: raiseCathedral, minster: raiseMinster, belfry: raiseBelfry, opera: raiseOpera, brewery: raiseBrewery };
