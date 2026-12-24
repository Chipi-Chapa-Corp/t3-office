import type { FacadeKind } from "./facadeShader.ts";
import { BLANK, type Finish, type Masonry, type Plan } from "./masonry.ts";
import { type Site, TRIM } from "./site.ts";

export const SLATES = [0x55606f, 0x6b5a55, 0x4d5a5a] as const;
const TILES = [0x9a5f4a, 0x8a5240, 0xa8705a] as const;
const POT = 0xb0705a;

interface Block {
  readonly w: number;
  readonly d: number;
}

export function cornice(m: Masonry, w: number, d: number, y: number, color: number, scale = 1): void {
  m.box(0, y - 0.34 * scale, -d / 2, w + 0.16, 0.14 * scale, d + 0.16, color);
  m.box(0, y - 0.2 * scale, -d / 2, w + 0.5 * scale, 0.2 * scale, d + 0.5 * scale, color);
}

export function brackets(m: Masonry, w: number, y: number, step: number, h: number, out: number, color: number): void {
  const count = Math.round(w / step);
  for (let i = 0; i < count; i += 1) m.relief(-w / 2 + ((i + 0.5) * w) / count, y - h, Math.min(0.12, step * 0.42), h, out, color);
}

function chimney(m: Masonry, x: number, y: number, z: number, h: number, color: number): void {
  m.box(x, y, z, 0.62, h, 0.5, color, "brick");
  m.box(x, y + h, z, 0.76, 0.1, 0.64, TRIM);
  for (const side of [-0.14, 0.14]) m.tube(x + side, y + h + 0.1, z, 0.26, 0.09, 0.08, 6, POT);
}

export function flatRoof(m: Masonry, { w, d }: Block, y: number, rnd: () => number, color: number): void {
  const rim = 0.46;
  m.quad([-w / 2, y, 0], [w / 2, y, 0], [w / 2, y, -d], [-w / 2, y, -d], "gravel", 0x9b968d, [1, 1, 0, rnd()]);
  for (const z of [-0.12, -d + 0.12]) m.box(0, y, z, w, rim, 0.24, color);
  for (const x of [-w / 2 + 0.12, w / 2 - 0.12]) m.box(x, y, -d / 2, 0.24, rim, d, color);
  const pick = rnd();
  if (pick < 0.36) {
    m.box(0, y, -d / 2, w - 1.5, 0.12, d - 1.7, 0x6f8a4a, "plain", "turf");
    m.box(-w * 0.2, y + 0.12, -d * 0.6, 1.5, 0.4, 0.5, 0x8c684e);
    m.box(w * 0.18, y + 0.12, -d * 0.42, 0.5, 0.4, 1.4, 0x8c684e);
    for (const x of [-0.9, 0.9]) for (const z of [-0.8, 0.8]) m.box(x + w * 0.1, y, -d / 2 + z, 0.1, 2.1, 0.1, 0x7a5c44);
    for (let i = 0; i < 6; i += 1) m.box(w * 0.1, y + 2.1, -d / 2 - 1 + i * 0.4, 2.2, 0.08, 0.1, 0x7a5c44);
  } else if (pick < 0.62) {
    const [x, z] = [w * 0.22, -d * 0.62];
    for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]] as const) m.box(x + dx, y, z + dz, 0.09, 1.3, 0.09, 0x4a4d55);
    m.tube(x, y + 1.3, z, 1.5, 0.92, 0.88, 14, 0x9c7354);
    for (const hoop of [1.5, 2, 2.5]) m.tube(x, y + hoop, z, 0.05, 0.94, 0.94, 14, 0x4a4d55, false);
    m.tube(x, y + 2.8, z, 0.6, 1, 0.02, 14, 0x55606f);
  } else {
    m.box(-w * 0.22, y, -d * 0.6, 1.8, 1.9, 1.5, color, "stucco", "gravel");
    m.box(w * 0.2, y + 0.1, -d * 0.45, 1.1, 0.7, 0.8, 0xc6c4be);
    m.tube(w * 0.2, y + 0.8, -d * 0.45, 0.06, 0.3, 0.3, 12, 0x6c6f75);
    m.box(w * 0.2, y + 0.1, -d * 0.7, 1.1, 0.7, 0.8, 0xc6c4be);
  }
}

function dormer(site: Site, x: number, y: number, slate: number, plan: Plan, isRound: boolean, seed: number): void {
  const { stone } = site;
  const opening = { x, y: y + 0.24, w: 0.66, h: 1.06, arch: isRound ? 0.33 : 0 };
  const cheek = { kind: "plain", color: TRIM } as const;
  stone.walls(x - 0.52, x + 0.52, -1.1, -0.04, y + 0.1, y + 1.46, null, cheek, cheek);
  stone.pierced({ x0: x - 0.52, x1: x + 0.52, y0: y + 0.1, y1: y + 1.46, z: -0.04 }, [opening], cheek, { depth: 0.12, color: TRIM });
  site.glaze(opening, -0.16, { width: 1.8, sill: 0.9, seed }, "sash", 0xe9e2d2);
  stone.relief(x, y + 0.12, 0.86, 0.09, 0.14, TRIM, -0.04);
  const [low, high] = [y + 1.44, y + (isRound ? 1.74 : 1.92)];
  const ridge = isRound ? 0.3 : 0;
  for (const side of [-1, 1]) {
    stone.quad([x + side * 0.7, low, 0.08], [x + side * ridge, high, 0.08], [x + side * ridge, high, -1.3], [x + side * 0.7, low, -1.3], "slate", slate, plan);
  }
  if (isRound) stone.quad([x - ridge, high, 0.08], [x + ridge, high, 0.08], [x + ridge, high, -1.3], [x - ridge, high, -1.3], "slate", slate, plan);
  stone.quad([x - 0.7, low, 0.02], [x + 0.7, low, 0.02], [x + ridge, high, 0.02], [x - ridge, high, 0.02], "plain", TRIM);
}

export function mansard(site: Site, { w, d }: Block, y: number, rnd: () => number, columns: number): void {
  const m = site.stone;
  const slate = SLATES[Math.floor(rnd() * SLATES.length)]!;
  const [h, lean] = [1.95, 0.72];
  const [x0, x1, i0, i1] = [-w / 2 - 0.05, w / 2 + 0.05, -w / 2 + lean, w / 2 - lean];
  const plan: Plan = [1, 1, 0, rnd()];
  m.quad([x0, y, 0.05], [x1, y, 0.05], [i1, y + h, -lean], [i0, y + h, -lean], "slate", slate, plan);
  m.quad([x1, y, 0.05], [x1, y, -d - 0.05], [i1, y + h, -d + lean], [i1, y + h, -lean], "slate", slate, plan);
  m.quad([x0, y, -d - 0.05], [x0, y, 0.05], [i0, y + h, -lean], [i0, y + h, -d + lean], "slate", slate, plan);
  m.quad([x1, y, -d - 0.05], [x0, y, -d - 0.05], [i0, y + h, -d + lean], [i1, y + h, -d + lean], "slate", slate, plan);
  m.box(0, y + h - 0.04, -d / 2, w - lean * 2 + 0.2, 0.14, d - lean * 2 + 0.2, TRIM, "plain", "gravel");
  const rail = y + h + 0.1;
  m.quad([i0, rail, -lean], [i1, rail, -lean], [i1, rail + 0.34, -lean], [i0, rail + 0.34, -lean], "rail", 0x2f3643);
  const isRound = rnd() < 0.5;
  for (let i = 0; i < columns; i += 1) dormer(site, ((i + 0.5) * w) / columns - w / 2, y, slate, plan, isRound, rnd());
  chimney(m, -w / 2 + 0.7, y + 0.9, -d * 0.62, 1.9, 0x9b6a56);
  if (rnd() < 0.6) chimney(m, w / 2 - 0.7, y + 0.9, -d * 0.4, 1.9, 0x9b6a56);
}

export function gable(site: Site, { w, d }: Block, y: number, rnd: () => number, front: Finish | null, pitch = 0.5): number {
  const m = site.stone;
  const h = w * pitch;
  const over = front ? 0.36 : 0;
  const tile = rnd() < 0.55 ? TILES[Math.floor(rnd() * TILES.length)]! : SLATES[Math.floor(rnd() * SLATES.length)]!;
  const plan: Plan = [1, 1, 0, rnd()];
  const drop = (over * h) / (w / 2);
  for (const side of [-1, 1]) {
    const eave = side * (w / 2 + over);
    m.quad([eave, y - drop, over], [0, y + h, over], [0, y + h, -d - over], [eave, y - drop, -d - over], "slate", tile, plan);
    if (front) {
      m.beam([eave, y - drop - 0.07], [0, y + h - 0.07], 0.22, 0.07, TRIM, over - 0.03);
      m.quad([eave, y - drop - 0.17, over], [0, y + h - 0.17, over], [0, y + h - 0.17, 0], [eave, y - drop - 0.17, 0], "plain", TRIM);
    }
  }
  if (front) m.face([[-w / 2, y, 0], [w / 2, y, 0], [0, y + h, 0], [0, y + h, 0]], [[0, 0], [w, 0], [w / 2, h], [w / 2, h]], [w, 99], front);
  m.quad([w / 2, y, -d], [-w / 2, y, -d], [0, y + h, -d], [0, y + h, -d], "plain", front?.color ?? TRIM);
  chimney(m, w * 0.24, y + h * 0.36, -d * 0.6, h * 0.5 + 0.7, 0x9b6a56);
  return h;
}

export function steppedGable(site: Site, { w, d }: Block, y: number, rnd: () => number, wall: FacadeKind, color: number): void {
  const m = site.stone;
  const steps = 5;
  const rise = 0.56;
  gable(site, { w: w - 0.1, d }, y, rnd, null, 0.42);
  for (let i = 0; i < steps; i += 1) {
    const span = w * (1 - i / (steps + 0.4));
    const level = y + i * rise;
    m.box(0, level, -0.16, span, rise, 0.36, color, wall);
    m.box(0, level + rise - 0.02, -0.16, span + 0.14, 0.09, 0.5, TRIM);
  }
  attic(site, y + 0.5, rnd());
}

export function bellGable(site: Site, { w, d }: Block, y: number, rnd: () => number, wall: FacadeKind, color: number): void {
  const m = site.stone;
  gable(site, { w: w - 0.1, d }, y, rnd, null, 0.44);
  const profile = [[0.5, 0], [0.49, 0.3], [0.42, 0.62], [0.33, 0.95], [0.275, 1.4], [0.25, 1.9], [0.25, 2.3]].map(([share, up]) => [share! * w, y + up!] as const);
  const finish: Finish = { kind: wall, color, plan: BLANK };
  for (let i = 1; i < profile.length; i += 1) {
    const [[a, low], [b, high]] = [profile[i - 1]!, profile[i]!];
    m.face([[-a, low, 0.02], [a, low, 0.02], [b, high, 0.02], [-b, high, 0.02]], [[w / 2 - a, low - y], [w / 2 + a, low - y], [w / 2 + b, high - y], [w / 2 - b, high - y]], [w, 99], finish);
    m.quad([a, low, -0.34], [-a, low, -0.34], [-b, high, -0.34], [b, high, -0.34], "plain", color);
    for (const side of [-1, 1]) {
      m.quad([side * a, low, 0.02], [side * a, low, -0.34], [side * b, high, -0.34], [side * b, high, 0.02], "plain", TRIM);
      m.beam([side * a, low], [side * b, high], 0.17, 0.09, TRIM, 0.02);
    }
  }
  const [crown] = profile.at(-1)!;
  m.box(0, y + 2.3, -0.16, crown * 2 + 0.3, 0.14, 0.56, TRIM);
  m.quad([-crown - 0.1, y + 2.44, 0.06], [crown + 0.1, y + 2.44, 0.06], [0, y + 2.95, 0.06], [0, y + 2.95, 0.06], "plain", TRIM);
  m.quad([-crown - 0.1, y + 2.44, -0.34], [0, y + 2.95, -0.34], [0, y + 2.95, 0.06], [-crown - 0.1, y + 2.44, 0.06], "plain", TRIM);
  m.quad([crown + 0.1, y + 2.44, 0.06], [0, y + 2.95, 0.06], [0, y + 2.95, -0.34], [crown + 0.1, y + 2.44, -0.34], "plain", TRIM);
  attic(site, y + 0.55, rnd());
}

function attic(site: Site, y: number, seed: number): void {
  const opening = { x: 0, y, w: 0.72, h: 1.15, arch: 0.36 };
  site.glaze(opening, 0.05, { width: 2.2, sill: 0.9, seed }, "cross", 0xeae3d3);
  site.stone.archway(opening, 0.12, 0.08, TRIM, 0.02);
  for (const side of [-1, 1]) site.stone.relief(side * 0.42, y, 0.12, 0.79, 0.08, TRIM, 0.02);
  site.stone.relief(0, y - 0.1, 1.1, 0.1, 0.14, TRIM, 0.02);
  site.stone.box(0, y + 1.5, 0.3, 0.12, 0.14, 0.9, 0x4a3426);
}

export function decoCrown(site: Site, { w, d }: Block, y: number, rnd: () => number, color: number): void {
  flatRoof(site.stone, { w, d }, y, rnd, color);
  const m = site.stone;
  for (const [share, h] of [[0.74, 0.8], [0.48, 1.2], [0.24, 1.65]] as const) {
    m.box(0, y, -0.14, w * share, h, 0.36, color);
    m.box(0, y + h, -0.14, w * share + 0.08, 0.07, 0.44, TRIM);
  }
  for (let i = -2; i <= 2; i += 1) m.beam([i * 0.05, y + 0.35], [i * 0.24, y + 1.3 - Math.abs(i) * 0.12], 0.06, 0.06, 0xc9a053, 0.04);
}
