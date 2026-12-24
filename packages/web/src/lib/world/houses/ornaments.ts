import type { Masonry, Opening } from "../masonry.ts";
import { blend } from "../sculptor.ts";
import { SIGN_ROW } from "../shopfront.ts";
import type { Site } from "../site.ts";

export const IRON = 0x2a2e36;
export const BRASS = 0xc9a053;
export const WHITE = 0xece5d6;
export const LINEN = [0xe6dcc8, 0x7f9fb5, 0xc9604f, 0xe0b05a, 0x5f7f78] as const;
const FOLDS = 4;
const CHAIRS = [0xd98a5a, 0x5f8a86, 0xe8cf9a, 0xb8504a] as const;

export function shutters(site: Site, { x, y, w, h }: Opening, color: number, ajar: number): void {
  const { stone } = site;
  site.keepClear({ x, y, w: w * 2.06, h }, 0);
  const leaf = w * 0.48;
  for (const side of [-1, 1]) {
    stone.within(x + side * (w / 2 + 0.05), 0, 0.02, -side * ajar, () => {
      const at = (side * leaf) / 2;
      stone.relief(at, y, leaf, h, 0.05, color);
      for (const [from, tall] of [[0.08, 0.4], [0.54, 0.38]] as const) stone.relief(at, y + h * from, leaf - 0.12, h * tall, 0.075, color);
    });
  }
}

export function sill({ stone, trim }: Site, { x, y, w }: Opening, color = trim, out = 0.16): void {
  stone.relief(x, y - 0.1, w + 0.26, 0.1, out, color);
}

export function surround({ stone, trim }: Site, opening: Opening, width: number, out: number, color = trim): void {
  const { x, y, w, h, arch = 0 } = opening;
  if (arch === 0) return stone.lining(opening, width, out, color);
  for (const side of [-1, 1]) stone.relief(x + side * (w / 2 + width / 2), y, width, h - arch, out, color);
  stone.archway(opening, width, out, color);
}

export function keystone({ stone, trim }: Site, { x, y, w, h }: Opening): void {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i += 1) {
      const from = side * (0.12 + (i * (w / 2 + 0.06)) / 2);
      const to = side * (0.12 + ((i + 1) * (w / 2 + 0.06)) / 2);
      const [a, b] = [Math.min(from, to), Math.max(from, to)];
      const lean = (value: number) => value * 1.14;
      stone.quad([x + a + 0.008, y + h, 0.045], [x + b - 0.008, y + h, 0.045], [x + lean(b) - 0.008, y + h + 0.3, 0.045], [x + lean(a) + 0.008, y + h + 0.3, 0.045], "plain", i ? trim : 0xd9cdb8);
    }
  }
  stone.relief(x, y + h - 0.03, 0.22, 0.38, 0.1, trim);
}

export function pediment({ stone, trim }: Site, x: number, y: number, half: number, rise: number, out: number): void {
  stone.quad([x - half, y, out - 0.04], [x + half, y, out - 0.04], [x, y + rise, out - 0.04], [x, y + rise, out - 0.04], "plain", trim);
  for (const side of [-1, 1]) {
    stone.beam([x + side * (half + 0.06), y], [x, y + rise + 0.03], 0.1, out + 0.04, trim);
  }
}

export function hood(site: Site, { x, y, w, h }: Opening, isPeaked: boolean): void {
  const { stone, trim } = site;
  const top = y + h + 0.14;
  stone.relief(x, top, w + 0.44, 0.08, 0.24, trim);
  for (const side of [-1, 1]) stone.relief(x + side * (w / 2 + 0.08), top - 0.24, 0.1, 0.24, 0.16, trim);
  if (isPeaked) pediment(site, x, top + 0.08, w / 2 + 0.2, 0.34, 0.22);
}

export function balcony(site: Site, x: number, y: number, w: number, out = 0.68): void {
  const { stone, shade, trim } = site;
  site.balconies.push({ ...site.stance.at(x, y, 0), w, out });
  stone.box(x, y - 0.13, out / 2, w, 0.13, out + 0.04, trim);
  for (const side of [-1, 1]) stone.relief(x + side * (w / 2 - 0.22), y - 0.42, 0.13, 0.3, out * 0.6, trim);
  const [x0, x1, front, top] = [x - w / 2 + 0.03, x + w / 2 - 0.03, out - 0.03, y + 0.86];
  stone.quad([x0, y, front], [x1, y, front], [x1, top, front], [x0, top, front], "rail", IRON);
  for (const edge of [x0, x1]) {
    stone.quad([edge, y, front], [edge, y, 0], [edge, top, 0], [edge, top, front], "rail", IRON);
    stone.box(edge, y, front, 0.06, 0.94, 0.06, IRON);
  }
  stone.box(x, top - 0.02, front, w, 0.045, 0.06, IRON);
  shade.box(x, y - 0.13, out / 2, w, 0.13, out, 0);
}

function chair({ stone }: Site, x: number, y: number, color: number): void {
  stone.box(x, y + 0.42, 0.34, 0.42, 0.04, 0.38, color);
  stone.box(x, y + 0.46, 0.16, 0.42, 0.44, 0.03, color);
  for (const side of [-0.19, 0.19]) for (const [from, to] of [[0.16, 0.5], [0.5, 0.16]] as const) stone.quad([x + side, y, from], [x + side, y, from + 0.04], [x + side, y + 0.44, to + 0.04], [x + side, y + 0.44, to], "plain", IRON);
}

export function furnish(site: Site, x: number, y: number, w: number, out: number, rnd: () => number): void {
  const places = Math.floor(w / 0.95);
  for (let i = 0; i < places; i += 1) {
    const at = x + ((i + 0.5) / places - 0.5) * (w - 0.3);
    const pick = rnd();
    if (pick < 0.16) {
      const [half, drop, color] = [0.26 + rnd() * 0.16, 0.42 + rnd() * 0.26, LINEN[Math.floor(rnd() * LINEN.length)]!];
      site.stone.relief(at, y + 0.88 - drop, half * 2, drop, 0.03, color, out);
      for (const [from, tall] of [[0.05, 0.07], [0.16, 0.03]] as const) site.stone.relief(at, y + 0.88 - drop + from, half * 2, tall, 0.036, blend(color, 0xfff4e0, 0.7), out);
    } else if (pick < 0.5) site.hang(pick < 0.36 ? "window_box_red" : "window_box_mixed", at, y + 0.66, out, [0.82, 1, 1]);
    else if (pick < 0.68 && out > 0.55) site.hang("small_plant", at, y, out * 0.5, 0.9, rnd() * 6);
    else if (pick < 0.84 && out > 0.55) chair(site, at, y, CHAIRS[Math.floor(rnd() * CHAIRS.length)]!);
  }
}

export function drape(m: Masonry, x: number, y: number, z: number, w: number, h: number, color: number): void {
  for (let fold = 0; fold < FOLDS; fold += 1) {
    const [low, high] = [y - h + (h * fold) / FOLDS, y - h + (h * (fold + 1)) / FOLDS];
    for (const [from, to] of [[x, x + w / 2], [x + w / 2, x + w]] as const) m.quad([from, low, z], [to, low, z], [to, high, z], [from, high, z], "cloth", color, [1, 1 / FOLDS, fold / FOLDS, 0]);
  }
}

export function sunblind({ stone, shade }: Site, { x, y, w, h }: Opening, color: number, seed: number): void {
  const [half, top, out, drop] = [w / 2 + 0.12, y + h + 0.08, 0.42 + seed * 0.28, 0.44 + seed * 0.16];
  stone.quad([x - half, top - drop, out], [x + half, top - drop, out], [x + half, top, 0.05], [x - half, top, 0.05], "awning", color);
  stone.quad([x - half, top - drop - 0.17, out], [x + half, top - drop - 0.17, out], [x + half, top - drop, out], [x - half, top - drop, out], "awning", color, [1, 1, 0, 0]);
  for (const side of [-half, half]) stone.quad([x + side, top - drop, out], [x + side, top - drop, 0.05], [x + side, top, 0.05], [x + side, top - 0.01, 0.07], "awning", color, [0, 1, 0, 0]);
  shade.quad([x - half, top - drop, out], [x + half, top - drop, out], [x + half, top, 0], [x - half, top, 0], "plain", 0);
}

export function planted(site: Site, { x, y, w }: Opening, out: number, seed: number): void {
  site.hang(seed < 0.5 ? "window_box_red" : "window_box_mixed", x, y - 0.02, out, [w / 1.05, 1, 1]);
}

export function wallAnchor({ stone }: Site, x: number, y: number): void {
  for (const lean of [-0.13, 0.13]) stone.quad([x - lean - 0.03, y - 0.22, 0.03], [x - lean + 0.03, y - 0.22, 0.03], [x + lean + 0.03, y + 0.22, 0.03], [x + lean - 0.03, y + 0.22, 0.03], "plain", IRON);
}

export function houseNumber({ stone }: Site, number: number, x: number, y: number, z: number): void {
  const digits = [...String(number)];
  stone.relief(x, y, 0.13 * digits.length + 0.1, 0.25, 0.05, 0x2f3f5c, z);
  digits.forEach((digit, place) => {
    const at = x + (place - digits.length / 2) * 0.13;
    stone.upright(at, at + 0.13, y + 0.035, y + 0.215, z + 0.054, { kind: "digit", color: 0x2f3f5c, plan: [Number(digit), SIGN_ROW, 0, 0] });
  });
}

export function ironGate(stone: Masonry, { x, w, h, arch = 0 }: Opening): void {
  const open = h - arch;
  for (const side of [-1, 1]) {
    stone.quad([x, 0.04, -0.05], [x + (side * w) / 2, 0.04, -0.05], [x + (side * w) / 2, open, -0.05], [x, open, -0.05], "rail", IRON);
    stone.box(x + side * 0.03, 0.02, -0.05, 0.05, open, 0.05, IRON);
  }
  stone.box(x, 1.05, -0.05, w, 0.05, 0.05, IRON);
}
