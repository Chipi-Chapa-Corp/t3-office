import { BLANK, type Finish, type Plan } from "./masonry.ts";
import type { Bulge } from "./houses/groundPlan.ts";
import { liveOnRoof, stack } from "./houses/roofLife.ts";
import type { Site } from "./site.ts";

export const SLATES = [0x55606f, 0x6b5a55, 0x4d5a5a] as const;
export const TILES = [0x9a5f4a, 0x8a5240, 0xa8705a] as const;
const FIREWALLS = [0x9b6a56, 0x8a5f52, 0xa8806a] as const;
const FIREWALL = 0.26;

export interface Block {
  readonly w: number;
  readonly d: number;
}

export interface Ends {
  readonly left: boolean;
  readonly right: boolean;
}

export const FREE: Ends = { left: true, right: true };

function span({ w }: Block, ends: Ends, grow: number): readonly [x: number, w: number] {
  const [x0, x1] = [-w / 2 - (ends.left ? grow : 0), w / 2 + (ends.right ? grow : 0)];
  return [(x0 + x1) / 2, x1 - x0];
}

export function cornice({ stone, trim }: Site, block: Block, y: number, scale = 1, ends = FREE): void {
  for (const [from, h, grow] of [[-0.34, 0.14, 0.08], [-0.2, 0.2, 0.25]] as const) {
    const [x, w] = span(block, ends, grow * scale);
    stone.box(x, y + from * scale, -block.d / 2, w, h * scale, block.d + grow * 2 * scale, trim);
  }
}

export function brackets({ stone, trim }: Site, w: number, y: number, step: number, h: number, out: number, behind: Bulge | null = null): void {
  const count = Math.round(w / step);
  for (let i = 0; i < count; i += 1) {
    const x = -w / 2 + ((i + 0.5) * w) / count;
    if (behind === null || Math.abs(x - behind.x) > behind.half + behind.out) stone.relief(x, y - h, Math.min(0.12, step * 0.42), h, out, trim);
  }
}

function firewalls(site: Site, { w, d }: Block, y: number, h: number, ends: Ends, rnd: () => number): void {
  const color = FIREWALLS[Math.floor(rnd() * FIREWALLS.length)]!;
  for (const [side, isFree] of [[-1, ends.left], [1, ends.right]] as const) {
    const x = side * (w / 2 - FIREWALL / 2);
    if (!isFree) {
      site.stone.box(x, y, -d / 2 - 0.05, FIREWALL, h + 0.28, d - 0.3, color, "brick");
      site.stone.box(x, y + h + 0.28, -d / 2 - 0.05, FIREWALL + 0.1, 0.08, d - 0.24, site.trim);
    }
    const length = 0.8 + rnd() * 1.1;
    const base = isFree ? h * 0.35 : h + 0.3;
    stack(site, isFree ? side * (w / 2 - 0.95) : x - side * 0.1, y + base, -d * (0.35 + rnd() * 0.3), h * 1.34 + 0.5 - base, length, color);
  }
}

export function flatRoof(site: Site, block: Block, y: number, rnd: () => number, color: number): void {
  const { stone } = site;
  const { w, d } = block;
  const rim = 0.46;
  stone.quad([-w / 2, y, 0], [w / 2, y, 0], [w / 2, y, -d], [-w / 2, y, -d], "gravel", 0x9b968d, [1, 1, 0, rnd()]);
  for (const z of [-0.12, -d + 0.12]) stone.box(0, y, z, w, rim, 0.24, color);
  for (const x of [-w / 2 + 0.12, w / 2 - 0.12]) stone.box(x, y, -d / 2, 0.24, rim, d, color);
  liveOnRoof(site, block, y, rnd, color);
}

function dormer(site: Site, x: number, y: number, slate: number, plan: Plan, isRound: boolean, seed: number): void {
  const { stone, trim } = site;
  const opening = { x, y: y + 0.24, w: 0.66, h: 1.06, arch: isRound ? 0.33 : 0 };
  const cheek = { kind: "plain", color: trim } as const;
  stone.walls(x - 0.52, x + 0.52, -1.1, -0.04, y + 0.1, y + 1.46, null, cheek, cheek);
  stone.pierced({ x0: x - 0.52, x1: x + 0.52, y0: y + 0.1, y1: y + 1.46, z: -0.04 }, [opening], cheek, { depth: 0.12, color: trim });
  site.glaze(opening, -0.16, { width: 1.8, sill: 0.9, seed }, "sash", 0xe9e2d2);
  stone.relief(x, y + 0.12, 0.86, 0.09, 0.14, trim, -0.04);
  const [low, high] = [y + 1.44, y + (isRound ? 1.74 : 1.92)];
  const ridge = isRound ? 0.3 : 0;
  for (const side of [-1, 1]) {
    stone.quad([x + side * 0.7, low, 0.08], [x + side * ridge, high, 0.08], [x + side * ridge, high, -1.3], [x + side * 0.7, low, -1.3], "slate", slate, plan);
  }
  if (isRound) stone.quad([x - ridge, high, 0.08], [x + ridge, high, 0.08], [x + ridge, high, -1.3], [x - ridge, high, -1.3], "slate", slate, plan);
  stone.quad([x - 0.7, low, 0.02], [x + 0.7, low, 0.02], [x + ridge, high, 0.02], [x - ridge, high, 0.02], "plain", trim);
}

export function mansard(site: Site, block: Block, y: number, rnd: () => number, dormers: readonly number[], ends = FREE): void {
  const { stone, trim } = site;
  const { w, d } = block;
  const slate = SLATES[Math.floor(rnd() * SLATES.length)]!;
  const [h, lean] = [1.95, 0.72];
  const [x0, x1] = [-w / 2 - (ends.left ? 0.05 : 0), w / 2 + (ends.right ? 0.05 : 0)];
  const [i0, i1] = [ends.left ? x0 + lean : x0, ends.right ? x1 - lean : x1];
  const plan: Plan = [1, 1, 0, rnd()];
  stone.quad([x0, y, 0.05], [x1, y, 0.05], [i1, y + h, -lean], [i0, y + h, -lean], "slate", slate, plan);
  if (ends.right) stone.quad([x1, y, 0.05], [x1, y, -d - 0.05], [i1, y + h, -d + lean], [i1, y + h, -lean], "slate", slate, plan);
  if (ends.left) stone.quad([x0, y, -d - 0.05], [x0, y, 0.05], [i0, y + h, -lean], [i0, y + h, -d + lean], "slate", slate, plan);
  stone.quad([x1, y, -d - 0.05], [x0, y, -d - 0.05], [i0, y + h, -d + lean], [i1, y + h, -d + lean], "slate", slate, plan);
  stone.box((i0 + i1) / 2, y + h - 0.04, -d / 2, i1 - i0 + 0.1, 0.14, d - lean * 2 + 0.2, trim, "plain", "gravel");
  const rail = y + h + 0.1;
  stone.quad([i0, rail, -lean], [i1, rail, -lean], [i1, rail + 0.34, -lean], [i0, rail + 0.34, -lean], "rail", 0x2f3643);
  const isRound = rnd() < 0.5;
  for (const x of dormers) dormer(site, x, y, slate, plan, isRound, rnd());
  firewalls(site, block, y, h, ends, rnd);
}

export function pitched(site: Site, { w, d }: Block, y: number, rnd: () => number, pitch: number, ends: Ends, over = 0): number {
  const { stone, trim } = site;
  const h = w * pitch;
  const tile = rnd() < 0.55 ? TILES[Math.floor(rnd() * TILES.length)]! : SLATES[Math.floor(rnd() * SLATES.length)]!;
  const plan: Plan = [1, 1, 0, rnd()];
  for (const [side, isFree] of [[-1, ends.left], [1, ends.right]] as const) {
    const reach = isFree ? over : 0;
    const [eave, low] = [side * (w / 2 + reach), y - (reach * h) / (w / 2)];
    stone.quad([eave, low, over], [0, y + h, over], [0, y + h, -d - over], [eave, low, -d - over], "slate", tile, plan);
    if (over > 0) {
      stone.beam([eave, low - 0.07], [0, y + h - 0.07], 0.22, 0.07, trim, over - 0.03);
      stone.quad([eave, low - 0.17, over], [0, y + h - 0.17, over], [0, y + h - 0.17, 0], [eave, low - 0.17, 0], "plain", trim);
    }
  }
  stack(site, w * 0.24, y + h * 0.36, -d * 0.6, h * 0.5 + 0.8, 0.8, FIREWALLS[Math.floor(rnd() * FIREWALLS.length)]!);
  return h;
}

export function gableWall({ stone }: Site, { w, d }: Block, y: number, h: number, front: Finish): void {
  stone.face([[-w / 2, y, 0], [w / 2, y, 0], [0, y + h, 0], [0, y + h, 0]], [[0, 0], [w, 0], [w / 2, h], [w / 2, h]], [w, 99], front);
  stone.quad([w / 2, y, -d], [-w / 2, y, -d], [0, y + h, -d], [0, y + h, -d], front.kind, front.color, BLANK);
}

export function decoCrown(site: Site, { w, d }: Block, y: number, rnd: () => number, color: number): void {
  flatRoof(site, { w, d }, y, rnd, color);
  const { stone: m, trim } = site;
  for (const [share, h] of [[0.74, 0.8], [0.48, 1.2], [0.24, 1.65]] as const) {
    m.box(0, y, -0.14, w * share, h, 0.36, color);
    m.box(0, y + h, -0.14, w * share + 0.08, 0.07, 0.44, trim);
  }
  for (let i = -2; i <= 2; i += 1) m.beam([i * 0.05, y + 0.35], [i * 0.24, y + 1.3 - Math.abs(i) * 0.12], 0.06, 0.06, 0xc9a053, 0.04);
}
