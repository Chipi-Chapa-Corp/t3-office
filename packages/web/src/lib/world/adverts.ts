import { SIGNS } from "./houseRow.ts";
import type { Masonry } from "./masonry.ts";
import { PAINT } from "./paints.ts";
import { signPaint } from "./shopfront.ts";
import { type Site, STOREY } from "./site.ts";

const { cream, ink, amber, orange, oak, walnut, teal, mint, red, lemon, pink, sand, white } = PAINT;
const COAT = 0.02;
const RIM = 0.16;
const LETTERING = 0.66;
type Spot = readonly [number, number];

class Painter {
  constructor(
    readonly wall: Masonry,
    readonly ground: number,
  ) {}

  shape(a: Spot, b: Spot, c: Spot, d: Spot, coat: number, color: number): void {
    const z = coat * COAT;
    this.wall.quad([...a, z], [...b, z], [...c, z], [...d, z], "plain", color);
  }

  oval([x, y]: Spot, rx: number, ry: number, coat: number, color: number): void {
    const rim = (i: number): Spot => [x + Math.cos((i * Math.PI) / 10) * rx, y + Math.sin((i * Math.PI) / 10) * ry];
    for (let i = 0; i < 20; i += 2) this.shape([x, y], rim(i), rim(i + 1), rim(i + 2), coat, color);
  }

  hoop(at: Spot, r: number, width: number, coat: number, color: number): void {
    this.oval(at, r, r, coat, color);
    this.oval(at, r - width, r - width, coat + 1, this.ground);
  }

  stroke([ax, ay]: Spot, [bx, by]: Spot, width: number, coat: number, color: number): void {
    const half = width / 2 / Math.hypot(bx - ax, by - ay);
    const [nx, ny] = [(ay - by) * half, (bx - ax) * half];
    this.shape([ax - nx, ay - ny], [bx - nx, by - ny], [bx + nx, by + ny], [ax + nx, ay + ny], coat, color);
  }
}

function paintCup(p: Painter): void {
  p.oval([0, 0.2], 1.5, 1.5, 1, amber);
  p.oval([0.92, 0], 0.46, 0.42, 2, white);
  p.oval([0.92, 0], 0.27, 0.24, 3, amber);
  p.shape([-0.62, -0.75], [0.62, -0.75], [1, 0.45], [-1, 0.45], 4, white);
  p.shape([-0.94, 0.27], [0.94, 0.27], [1, 0.45], [-1, 0.45], 5, walnut);
  p.shape([-1.05, -1], [1.05, -1], [1.35, -0.78], [-1.35, -0.78], 4, cream);
  for (const x of [-0.45, 0, 0.45]) for (const [i, lean] of [0.1, -0.1, 0.1].entries()) p.stroke([x - lean, 0.62 + i * 0.28], [x + lean, 0.9 + i * 0.28], 0.09, 4, white);
}

function paintCone(p: Painter): void {
  p.shape([0, -1.6], [0.72, 0.1], [0, 0.1], [-0.72, 0.1], 1, oak);
  for (const x of [-0.36, 0, 0.36]) for (const lean of [-1, 1]) p.stroke([x * 0.5, -0.9 - Math.abs(x)], [x + lean * 0.3, 0.05], 0.05, 2, walnut);
  p.oval([-0.42, 0.42], 0.56, 0.52, 3, pink);
  p.oval([0.42, 0.42], 0.56, 0.52, 3, mint);
  p.oval([0, 1.05], 0.58, 0.55, 4, cream);
  p.oval([0.1, 1.68], 0.15, 0.15, 5, red);
}

function paintBicycle(p: Painter): void {
  const [rear, front, crank, seat, head]: readonly Spot[] = [[-1.15, -0.6], [1.15, -0.6], [-0.15, -0.6], [-0.5, 0.45], [0.75, 0.5]];
  for (const hub of [rear!, front!]) p.hoop(hub, 0.82, 0.11, 1, ink);
  for (const hub of [rear!, front!]) for (let i = 0; i < 4; i += 1) {
    const [dx, dy] = [Math.cos((i * Math.PI) / 4) * 0.72, Math.sin((i * Math.PI) / 4) * 0.72];
    p.stroke([hub[0] - dx, hub[1] - dy], [hub[0] + dx, hub[1] + dy], 0.025, 3, ink);
  }
  for (const [from, to] of [[rear!, crank!], [rear!, seat!], [crank!, seat!], [crank!, head!], [seat!, head!], [head!, front!]] as const) p.stroke(from, to, 0.12, 4, red);
  p.stroke([-0.8, 0.62], [-0.2, 0.62], 0.16, 4, ink);
  p.stroke(seat!, [-0.52, 0.6], 0.07, 4, ink);
  p.stroke(head!, [0.68, 0.86], 0.07, 4, ink);
  p.stroke([0.68, 0.86], [1.08, 0.96], 0.09, 4, ink);
}

function paintRecord(p: Painter): void {
  p.oval([0, 0.1], 1.55, 1.55, 1, ink);
  for (const [i, r] of [1.35, 1.1, 0.85].entries()) {
    p.oval([0, 0.1], r, r, 2 + i * 2, 0x43588a);
    p.oval([0, 0.1], r - 0.04, r - 0.04, 3 + i * 2, ink);
  }
  p.oval([0, 0.1], 0.55, 0.55, 8, orange);
  p.oval([0, 0.1], 0.08, 0.08, 9, cream);
  p.stroke([1.6, 1.5], [0.8, 0.5], 0.09, 9, sand);
}

function paintLoaf(p: Painter): void {
  p.oval([0, 0.7], 1.1, 1.1, 1, lemon);
  p.oval([0, -0.2], 1.7, 0.78, 2, walnut);
  p.oval([0, -0.14], 1.62, 0.7, 3, oak);
  for (const x of [-0.9, -0.3, 0.3, 0.9]) p.stroke([x - 0.16, -0.4], [x + 0.16, 0.2], 0.15, 4, sand);
  p.shape([-1.7, -1.1], [1.7, -1.1], [1.5, -0.86], [-1.5, -0.86], 2, white);
}

function paintReel(p: Painter): void {
  p.shape([0, -1.45], [1.9, -1.45], [1.9, -1.1], [0, -1.1], 1, ink);
  p.oval([0, 0], 1.45, 1.45, 2, ink);
  p.oval([0, 0], 0.18, 0.18, 3, cream);
  for (let i = 0; i < 5; i += 1) p.oval([Math.sin((i * Math.PI) / 2.5) * 0.85, Math.cos((i * Math.PI) / 2.5) * 0.85], 0.36, 0.36, 3, lemon);
}

interface Advert {
  readonly trade: (typeof SIGNS)[number];
  readonly ground: number;
  readonly board: number;
  readonly paint: (painter: Painter) => void;
}

const ADVERTS: readonly Advert[] = [
  { trade: "BICYCLES", ground: lemon, board: ink, paint: paintBicycle },
  { trade: "TEA HOUSE", ground: teal, board: 0x2f5a5e, paint: paintCup },
  { trade: "GELATO", ground: 0xa3d0ea, board: 0x743c38, paint: paintCone },
  { trade: "RECORDS", ground: amber, board: 0x2f3f5c, paint: paintRecord },
  { trade: "BAKERY", ground: 0xd9785c, board: 0x4c3527, paint: paintLoaf },
  { trade: "CINEMA", ground: 0xd9534a, board: ink, paint: paintReel },
];

export const ADVERT = { w: 4.6, h: STOREY * 2 - 0.7 } as const;

export function paintAdvert(site: Site, seed: number, y: number): void {
  const { trade, ground, board, paint } = ADVERTS[Math.floor(seed * ADVERTS.length)]!;
  const { stone } = site;
  const { w, h } = ADVERT;
  stone.upright(-w / 2, w / 2, y, y + h, COAT, { kind: "plain", color: cream });
  stone.upright(-w / 2 + RIM, w / 2 - RIM, y + RIM, y + h - RIM, COAT * 2, { kind: "plain", color: ground });
  stone.within(0, y + LETTERING + (h - LETTERING) / 2, COAT * 2, 0, () => paint(new Painter(stone, ground)));
  signPaint(stone, SIGNS.indexOf(trade), 0, y + RIM, w - RIM * 2, LETTERING, COAT * 5, board);
}
