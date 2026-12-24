import { IRON, LINEN } from "./ornaments.ts";
import type { Masonry } from "../masonry.ts";
import { seeded } from "../random.ts";
import type { Block } from "../roofs.ts";
import type { Site } from "../site.ts";

const POTS = [0xb0705a, 0xa05f48, 0xc99a72] as const;
const DECK = 0x8c684e;
const SMOKE = 0xd9d6d0;
const PUFFS = 9;
const SPARK = 0.04;
const HEARTHS_IN_USE = 0.4;

function smoke({ stance, stone }: Site, x: number, y: number, z: number): void {
  const pot = stance.at(x, y, z);
  const hearth = seeded(1 + Math.abs(Math.round(pot.x * 97 + pot.z * 9973)))();
  if (hearth > HEARTHS_IN_USE) return;
  for (let i = 0; i < PUFFS; i += 1) stone.quad([x - SPARK, y, z + SPARK], [x + SPARK, y, z + SPARK], [x + SPARK, y, z - SPARK], [x - SPARK, y, z - SPARK], "smoke", SMOKE, [1, 1, i / PUFFS, hearth]);
}

export function stack(site: Site, x: number, y: number, z: number, h: number, length: number, color: number): void {
  const { stone, trim } = site;
  stone.box(x, y, z, 0.5, h, length, color, "brick");
  stone.box(x, y + h - 0.24, z, 0.6, 0.1, length + 0.1, trim);
  stone.box(x, y + h, z, 0.62, 0.1, length + 0.12, trim);
  const pots = Math.max(2, Math.round(length / 0.36));
  for (let i = 0; i < pots; i += 1) {
    const tall = 0.3 + 0.16 * ((i * 7) % 3);
    stone.tube(x, y + h + 0.1, z + ((i + 0.5) / pots - 0.5) * (length - 0.1), tall, 0.1, 0.085, 5, POTS[i % POTS.length]!);
  }
  smoke(site, x, y + h + 0.5, z);
}

export function aerial(m: Masonry, x: number, y: number, z: number): void {
  m.tube(x, y, z, 1.9, 0.022, 0.018, 4, IRON);
  for (const [level, reach] of [[1.8, 0.3], [1.62, 0.38], [1.44, 0.46]] as const) m.box(x, y + level, z, reach * 2, 0.02, 0.02, IRON);
}

export function hatch({ stone, trim }: Site, x: number, y: number, z: number): void {
  stone.box(x, y, z, 0.9, 0.26, 0.9, trim);
  stone.quad([x - 0.45, y + 0.26, z + 0.45], [x + 0.45, y + 0.26, z + 0.45], [x + 0.45, y + 0.72, z - 0.3], [x - 0.45, y + 0.72, z - 0.3], "pane", 0x3a3d45, [2, 2, 0, 0.3]);
}

function washing(m: Masonry, x: number, y: number, z: number, rnd: () => number): void {
  for (const side of [-1, 1]) m.box(x + side * 1.3, y, z, 0.06, 1.75, 0.06, IRON);
  m.box(x, y + 1.7, z, 2.6, 0.015, 0.015, IRON);
  let at = x - 1.16;
  while (at < x + 0.9) {
    const [w, h] = [0.3 + rnd() * 0.42, 0.5 + rnd() * 0.6];
    m.quad([at, y + 1.7 - h, z + 0.07 * rnd()], [at + w, y + 1.7 - h, z + 0.07 * rnd()], [at + w, y + 1.7, z], [at, y + 1.7, z], "cloth", LINEN[Math.floor(rnd() * LINEN.length)]!);
    at += w + 0.08;
  }
}

function pergola(site: Site, { w, d }: Block, y: number, rnd: () => number): void {
  const { stone } = site;
  const [deckW, deckD] = [w - 1.3, d * 0.5];
  const z = -d * 0.56;
  stone.box(0, y, z, deckW, 0.1, deckD, DECK, "plain", "planks");
  for (const x of [-1, 1]) for (const dz of [-1, 1]) stone.box((x * deckW) / 2.3, y, z + (dz * deckD) / 2.4, 0.09, 2.15, 0.09, DECK);
  for (let i = 0; i < 6; i += 1) stone.box(0, y + 2.15, z + ((i / 5 - 0.5) * deckD) / 1.1, deckW * 0.98, 0.1, 0.06, DECK);
  for (let i = 0; i < 5; i += 1) stone.box((i / 4 - 0.5) * deckW * 0.8, y + 2.02, z + deckD / 2.4, 0.07, 0.08, 0.07, 0xffc878, "lamp");
  site.hang("cafe_table", -deckW * 0.2, y + 0.1, z, 1, rnd() * 3);
  for (const side of [-1, 1]) site.hang("bush_a", side * deckW * 0.38, y + 0.1, z + deckD * 0.34, 0.5, rnd() * 6);
}

function tank({ stone }: Site, { w, d }: Block, y: number): void {
  const [x, z] = [w * 0.2, -d * 0.55];
  for (const dx of [-0.6, 0.6]) for (const dz of [-0.6, 0.6]) stone.box(x + dx, y, z + dz, 0.09, 1.3, 0.09, 0x4a4d55);
  stone.tube(x, y + 1.3, z, 1.5, 0.92, 0.88, 14, 0x9c7354);
  for (const hoop of [1.5, 2, 2.5]) stone.tube(x, y + hoop, z, 0.05, 0.94, 0.94, 14, 0x4a4d55, false);
  stone.tube(x, y + 2.8, z, 0.6, 1, 0.02, 14, 0x55606f);
}

export function liveOnRoof(site: Site, block: Block, y: number, rnd: () => number, color: number): void {
  const { stone } = site;
  const { w, d } = block;
  const pick = rnd();
  if (pick < 0.42) pergola(site, block, y, rnd);
  else if (pick < 0.62) tank(site, block, y);
  else washing(stone, w * 0.12, y, -1.5, rnd);
  stone.box(-w * 0.24, y, -d * 0.74, 1.7, 2, 1.5, color, "stucco", "gravel");
  hatch(site, w * 0.24, y, -d * 0.82);
  aerial(stone, -w * 0.24, y + 2, -d * 0.8);
}
