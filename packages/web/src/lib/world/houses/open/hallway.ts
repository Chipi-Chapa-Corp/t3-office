import type { Quad } from "../../plan.ts";
import type { Site } from "../../site.ts";
import { BRASS, IRON, WHITE } from "../ornaments.ts";

const LAMPLIGHT = 0xffd9a0;
const FRAMES = [0x6b4128, 0x2b2f38, 0xb98f4a] as const;
const SKIES = [0xe9c9a0, 0xa9c8d6, 0xf0dcb0, 0xc9a7b4] as const;
const HILLS = [0x6f8f6a, 0x3f6f78, 0xb9654c, 0x4a5f86] as const;
const PAPERS = [0xf4efe2, 0xf0d98a, 0xcfe0e6, 0xf2c3b4] as const;
const CORK = 0xb98a5a;
const BOX = { w: 0.3, h: 0.36, out: 0.1, y: 1.12, gap: 0.04 } as const;
const BOARD = { w: 0.72, h: 0.56, y: 1.3 } as const;
const PRINT = { w: 0.52, h: 0.66, y: 1.3 } as const;
const LANTERN = { w: 0.2, h: 0.26, cord: 0.32 } as const;

export function hangLetterboxes({ stone }: Site, x: number, count: number): void {
  for (let i = 0; i < count; i += 1) {
    const at = x + (i - (count - 1) / 2) * (BOX.w + BOX.gap);
    stone.relief(at, BOX.y, BOX.w, BOX.h, BOX.out, 0x2f5a5e);
    stone.relief(at, BOX.y + BOX.h * 0.7, BOX.w * 0.66, 0.035, 0.012, BRASS, BOX.out);
    stone.relief(at, BOX.y + BOX.h * 0.4, BOX.w * 0.4, 0.07, 0.006, WHITE, BOX.out);
    stone.relief(at + BOX.w * 0.3, BOX.y + BOX.h * 0.18, 0.03, 0.03, 0.012, BRASS, BOX.out);
  }
}

export function pinNotices({ stone }: Site, x: number, rnd: () => number): void {
  stone.relief(x, BOARD.y, BOARD.w, BOARD.h, 0.03, FRAMES[0]);
  stone.relief(x, BOARD.y + 0.03, BOARD.w - 0.06, BOARD.h - 0.06, 0.004, CORK, 0.03);
  PAPERS.forEach((color, i) => {
    const h = 0.16 + rnd() * 0.08;
    const [left, top] = [x + (i - 1.5) * 0.16, BOARD.y + BOARD.h - 0.08 - rnd() * 0.12];
    stone.relief(left, top - h, 0.13, h, 0.004, color, 0.034);
    stone.relief(left, top - 0.03, 0.018, 0.018, 0.01, 0xb9443c, 0.038);
  });
}

export function hangPrint({ stone }: Site, x: number, y: number, rnd: () => number): void {
  const pick = (list: readonly number[]) => list[Math.floor(rnd() * list.length)]!;
  const { w, h } = PRINT;
  const [low, inner, tall] = [y + PRINT.y, w - 0.16, h - 0.16];
  stone.relief(x, low, w, h, 0.035, pick(FRAMES));
  stone.relief(x, low + 0.035, w - 0.07, h - 0.07, 0.003, WHITE, 0.035);
  stone.relief(x, low + 0.08, inner, tall, 0.003, pick(SKIES), 0.038);
  const ridge = Array.from({ length: 5 }, () => 0.25 + rnd() * 0.35);
  const color = pick(HILLS);
  for (let i = 0; i < 4; i += 1) {
    const [from, to] = [i, i + 1].map((step) => x - inner / 2 + (step * inner) / 4) as [number, number];
    stone.quad([from, low + 0.08, 0.042], [to, low + 0.08, 0.042], [to, low + 0.08 + ridge[i + 1]! * tall, 0.042], [from, low + 0.08 + ridge[i]! * tall, 0.042], "plain", color);
  }
  stone.relief(x + (rnd() - 0.5) * inner * 0.6, low + 0.08 + tall * 0.72, 0.07, 0.07, 0.003, 0xf6e7b8, 0.041);
}

export function hangLantern({ stone }: Site, x: number, z: number, ceiling: number): void {
  const { w, h, cord } = LANTERN;
  const low = ceiling - cord - h;
  stone.box(x, ceiling - 0.03, z, 0.14, 0.03, 0.14, BRASS);
  stone.box(x, ceiling - cord, z, 0.02, cord, 0.02, IRON);
  stone.box(x, low, z, w - 0.03, h, w - 0.03, LAMPLIGHT, "lamp");
  for (const y of [low - 0.02, low + h]) stone.box(x, y, z, w + 0.03, 0.03, w + 0.03, BRASS);
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) stone.box(x + (dx * w) / 2, low, z + (dz * w) / 2, 0.02, h, 0.02, BRASS);
}

export function lightUnderLanding({ stone }: Site, { x0, x1, z0, z1 }: Quad, ceiling: number): void {
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  stone.box(x, ceiling - 0.04, z, 0.34, 0.04, 0.34, BRASS);
  stone.box(x, ceiling - 0.09, z, 0.27, 0.05, 0.27, LAMPLIGHT, "lamp");
}
