import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { mop } from "../typist.ts";
import { type Cell, cellsOf } from "./cells.ts";
import { BARREL, CABINET, CARD, FILE, HALL } from "./sizes.ts";

const [WALNUT, UMBER, MOSS, SEAM, BRASS, BRASS_DARK, PAPER, INK, IRON, GLOW, SHADE, WOOL, WOOL_DARK, WOOL_EDGE, GREEN, BULB] = [0x6e4529, 0x3b2417, 0x40584f, 0x120b07, 0xb98f45, 0x6d5226, 0xe3d6b4, 0x17130f, 0x23262a, 0xffb45a, 0x1d4a3d, 0x7a2430, 0x4a141d, 0xc79a4b, 0x2f5a43, 0xeaf6f4] as const;
const SIDES = [-1, 1] as const;
const [TAU, UP] = [Math.PI * 2, Math.PI / 2];
const LIT = { glow: true } as const;
const JUTS = 0.09;

const toneOf = ({ tone }: Cell): number => (tone > 0.93 ? MOSS : blend(UMBER, WALNUT, tone));

function front(a: Carver, cell: Cell, y: number): void {
  const { x, z, wide, high, isAjar } = cell;
  const [w, h, out] = [wide / 2 - 0.012, high / 2 - 0.012, y - (isAjar ? JUTS : 0.018)];
  const [bevel, color] = [0.022, toneOf(cell)];
  const loop = (inset: number, depth: number): Vec[] => [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([sx, sz]): Vec => [x + sx! * (w - inset), depth, z + sz! * (h - inset)]);
  a.sheet([loop(0, y), loop(0, out + 0.008), loop(bevel, out)], [x, y + 9, z], (row, side) => ({ color: row === 0 ? blend(color, SEAM, 0.45) : blend(color, side === 2 ? 0xffffff : SEAM, side === 2 ? 0.1 : 0.12) }), 1);
  a.quad((w - bevel) * 2, (h - bevel) * 2, [x, out, z], color);
  if (isAjar) a.quad(w * 1.9, 0.03, [x, out + 0.03, z + h + 0.002], GLOW, { ...LIT, turn: [-UP, 0, 0] });
  const [labelAt, pullAt] = high > 0.3 ? [z + h * 0.42, z - h * 0.18] : [z + h * 0.34, z - h * 0.4];
  const [labelWide, labelHigh] = [Math.min(0.17, w * 0.8), Math.min(0.062, h * 0.5)];
  a.quad(labelWide + 0.022, labelHigh + 0.02, [x, out - 0.003, labelAt], BRASS_DARK);
  a.quad(labelWide, labelHigh, [x, out - 0.0045, labelAt], PAPER);
  for (const line of [0.16, -0.18]) a.quad(labelWide * 0.68, 0.006, [x, out - 0.006, labelAt + line * labelHigh], INK);
  const reach = Math.min(0.055, w * 0.4);
  a.sheet([0, 0.5, 1].map((share) => Array.from({ length: 7 }, (_, i): Vec => {
    const angle = (i / 6) * Math.PI;
    return [x + Math.cos(angle) * reach * (1 - share * 0.25), out - Math.sin(share * UP) * 0.026, pullAt + Math.sin(angle) * 0.03 * (1 - share * 0.35)];
  })), [x, y + 9, pullAt - 0.4], () => ({ color: BRASS }), 60);
}

function plain(a: Carver, cell: Cell): void {
  const { x, z, wide, high, isAjar } = cell;
  a.quad(wide - 0.03, high - 0.03, [x, isAjar ? -JUTS : -0.018, z], toneOf(cell));
  a.quad(Math.min(0.17, wide * 0.4), Math.min(0.06, high * 0.25), [x, isAjar ? -JUTS - 0.005 : -0.023, z + high * 0.2], blend(PAPER, UMBER, 0.25));
  if (isAjar) a.quad(wide * 0.92, 0.035, [x, -JUTS + 0.03, z + high / 2 - 0.01], GLOW, { ...LIT, turn: [-UP, 0, 0] });
}

const panel = (seed: number, isFine: boolean) => () => {
  const a = new Carver(seed, 0);
  a.quad(HALL.tile, HALL.tile, [0, 0, 0], SEAM);
  for (const cell of cellsOf(seed, HALL.tile, 0.055)) if (isFine) front(a, cell, 0);
  else plain(a, cell);
  return a;
};

const cabinet = (seed: number, ajar: number) => () => {
  const a = new Carver(seed, 0.3);
  const { long, deep, high } = CABINET;
  a.box([long, deep - 0.08, high - 0.2], [0, 0, high / 2], UMBER);
  a.box([long + 0.05, deep + 0.03, 0.12], [0, 0, 0.06], SEAM, 0.02);
  a.box([long + 0.09, deep + 0.09, 0.07], [0, 0, high - 0.05], WALNUT, 0.025);
  a.box([long + 0.03, deep + 0.03, 0.06], [0, 0, high - 0.13], UMBER, 0.02);
  for (const side of SIDES) a.at([0, side * (deep / 2 - 0.04), 0], [0, 0, side > 0 ? Math.PI : 0], () => {
    for (let row = 0; row < 6; row += 1) for (let column = 0; column < 4; column += 1) front(a, { x: (column - 1.5) * (long / 4), z: 0.36 + row * 0.42, wide: long / 4, high: 0.42, tone: a.random() * 0.9, isAjar: a.random() < ajar }, 0);
  });
  return a;
};

const desk = (seed: number, isBusy: boolean) => () => {
  const a = new Carver(seed, 0.4);
  a.box([1.5, 0.78, 0.05], [0, 0, 0.75], WALNUT, 0.014);
  a.box([1.36, 0.62, 0.004], [0, -0.01, 0.777], GREEN, 0);
  for (const side of SIDES) {
    a.box([0.38, 0.68, 0.66], [side * 0.52, 0, 0.39], UMBER, 0.01);
    for (let i = 0; i < 3; i += 1) front(a, { x: side * 0.52, z: 0.17 + i * 0.215, wide: 0.36, high: 0.21, tone: 0.5 + i * 0.15, isAjar: isBusy && i === 1 && side > 0 }, -0.34);
  }
  a.at([-0.5, 0.18, 0.778], [0, 0, 0.3], () => {
    a.lathe([[0.1, 0], [0.095, 0.016], [0.03, 0.03], [0.012, 0.05], [0.011, 0.3], [0.02, 0.32]], [0, 0, 0], BRASS, 18, { smooth: 50 });
    a.sheet([-1, 1].flatMap((side) => (side < 0 ? [0, 1, 2, 3, 4, 5, 6] : [])).map((i): Vec[] => {
      const angle = (i / 6) * Math.PI;
      return [-0.15, 0.15].map((x): Vec => [x, -Math.cos(angle) * 0.075, 0.31 + Math.sin(angle) * 0.07]);
    }), [0, 0, 0.29], () => ({ color: SHADE }), 80);
    a.box([0.24, 0.07, 0.012], [0, 0, 0.318], BULB, 0, LIT);
  });
  const sheaf = (x: number, y: number, count: number) => {
    for (let i = 0; i < count; i += 1) a.box([0.21, 0.29, 0.006], [x + (a.random() - 0.5) * 0.02, y + (a.random() - 0.5) * 0.02, 0.783 + i * 0.0065], blend(PAPER, 0xffffff, a.random() * 0.3), 0, { turn: [0, 0, (a.random() - 0.5) * 0.24] });
  };
  sheaf(0.08, -0.08, isBusy ? 4 : 2);
  if (isBusy) {
    sheaf(0.48, 0.05, 14);
    a.lathe([[0.03, 0], [0.036, 0.075], [0.032, 0.076], [0.03, 0.06], [0, 0.06]], [-0.2, -0.2, 0.778], PAPER, 14, { smooth: 40 });
  }
  a.tube([[0.2, -0.24, 0.786], [0.33, -0.17, 0.79]], 0.004, INK, 5);
  return a;
};

function rug(a: Carver): void {
  const [w, l] = [1.2, 2];
  a.quad(w * 2, l * 2, [0, 0, 0], WOOL_DARK, { turn: [-UP, 0, 0] });
  a.quad(w * 2 - 0.12, l * 2, [0, 0, 0.002], WOOL_EDGE, { turn: [-UP, 0, 0] });
  a.quad(w * 2 - 0.2, l * 2, [0, 0, 0.004], WOOL, { turn: [-UP, 0, 0] });
  for (const side of SIDES) for (let i = 0; i < 8; i += 1) a.quad(0.12, 0.12, [side * (w - 0.32), -l + (i + 0.5) * 0.5, 0.006], i % 2 ? WOOL_EDGE : WOOL_DARK, { turn: [-UP, 0, UP / 2] });
  for (let i = 0; i < 4; i += 1) for (const [size, color, lift] of [[0.62, WOOL_DARK, 0.006], [0.46, WOOL_EDGE, 0.008], [0.38, WOOL, 0.01], [0.15, WOOL_EDGE, 0.012]] as const) a.quad(size, size, [0, -l + i + 0.5, lift], color, { turn: [-UP, 0, UP / 2] });
}

export const JOINERY = {
  drawers_a: panel(6101, true), drawers_b: panel(6102, true), drawers_c: panel(6103, true),
  plain_a: panel(6101, false), plain_b: panel(6102, false), plain_c: panel(6103, false),
  drawers_far: () => {
    const a = new Carver(6110, 0);
    a.quad(16, 16, [0, 0, 0], SEAM);
    for (let row = 0; row < 16; row += 1) for (let column = 0; column < 16; column += 1) {
      const at = [column - 7.5, row - 7.5] as const;
      a.quad(0.95, 0.95, [at[0], -0.02, at[1]], blend(UMBER, WALNUT, a.random()));
      if (a.random() < 0.3) a.quad(0.5, 0.05, [at[0], -0.05, at[1] + (a.random() - 0.5) * 0.6], GLOW, LIT);
    }
    return a;
  },
  cabinet: cabinet(6120, 0.03),
  cabinet_open: cabinet(6121, 0.22),
  reading_desk: desk(6130, false),
  reading_desk_busy: desk(6131, true),
  carpet: () => {
    const a = new Carver(6140, 0);
    rug(a);
    return a;
  },
  tall_lamp: () => {
    const a = new Carver(6150, 0.3);
    a.lathe([[0.2, 0], [0.2, 0.04], [0.15, 0.07], [0.06, 0.12], [0.045, 0.3], [0.055, 0.34], [0.035, 0.4], [0.028, 2.2], [0.042, 2.24], [0.028, 2.3], [0.024, 3.9]], [0, 0, 0], IRON, 14, { smooth: 40 });
    a.lathe([[0.03, 4.22], [0.1, 4.2], [0.34, 4.03], [0.42, 3.9], [0.425, 3.88]], [0, 0, 0], SHADE, 26, { smooth: 60, isOpen: true });
    a.sheet([[0.1, 4.17], [0.33, 4.01], [0.418, 3.885]].map(([radius, up]) => Array.from({ length: 27 }, (_, i): Vec => [Math.cos((i / 26) * TAU) * radius!, Math.sin((i / 26) * TAU) * radius!, up!])), [0, 0, 9], () => ({ color: PAPER }), 80);
    a.ball(0.09, [0, 0, 3.98], BULB, 2, { ...LIT, stretch: [1, 1, 1.25] });
    for (const side of SIDES) a.tube([[side * 0.028, 0, 3.6], [side * 0.14, 0, 3.72], [side * 0.3, 0, 3.98]], 0.009, BRASS, 6);
    return a;
  },
  rail: () => {
    const a = new Carver(6160, 0.2);
    for (const x of [-1.96, 0, 1.96]) {
      a.lathe([[0.07, 0], [0.07, 0.02], [0.03, 0.05], [0.022, 0.1], [0.022, 0.98], [0.036, 1], [0.036, 1.03], [0.02, 1.06]], [x, 0, 0], BRASS, 12, { smooth: 40 });
      a.ball(0.038, [x, 0, 1.09], BRASS, 1);
    }
    for (const side of SIDES) a.tube(Array.from({ length: 7 }, (_, i): Vec => [side * (0.02 + (i / 6) * 1.92), 0, 0.96 - Math.sin((i / 6) * Math.PI) * 0.16]), 0.022, WOOL, 7, { smooth: 80 });
    return a;
  },
  barrel: () => {
    const a = new Carver(6170, 0);
    const { inside, long } = BARREL;
    const [staves, half] = [18, long / 2];
    const point = (angle: number, radius: number, y: number): Vec => [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
    for (let i = 0; i < staves; i += 1) {
      const [from, to] = [(i / staves) * TAU + 0.008, ((i + 1) / staves) * TAU - 0.008];
      a.sheet([-half, half].map((y) => [from, to].map((angle) => point(angle, inside, y))), point((from + to) / 2, 9, 0), () => ({ color: blend(UMBER, WALNUT, 0.35 + a.random() * 0.65) }));
      a.sheet([-half, half].map((y) => [from, to].map((angle) => point(angle, inside + 0.06, y))), [0, 0, 0], () => ({ color: blend(UMBER, WALNUT, a.random() * 0.6) }));
    }
    for (const y of [-half, half]) {
      const rim = [[inside - 0.03, y * 0.94], [inside - 0.03, y * 1.02], [inside + 0.1, y * 1.02], [inside + 0.1, y * 0.94]] as const;
      a.sheet(rim.map(([radius, depth]) => Array.from({ length: 37 }, (_, i) => point((i / 36) * TAU, radius, depth))), null, () => ({ color: BRASS }), 30);
      for (let i = 0; i < 12; i += 1) a.ball(0.018, point((i / 12) * TAU, inside + 0.035, y * 1.025), BRASS_DARK, 1);
    }
    for (const y of [-0.62, 0, 0.62]) a.sheet([y - 0.025, y + 0.025].map((depth) => Array.from({ length: 37 }, (_, i) => point((i / 36) * TAU, inside - 0.012, depth))), [0, 0, 0], () => ({ color: BRASS_DARK }), 30);
    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 4) * TAU + TAU / 8;
      a.at(point(angle, inside - 0.05, 0), [0, UP - angle, 0], () => a.box([0.16, 0.5, 0.05], [0, 0, 0], BULB, 0.02, LIT));
    }
    return a;
  },
  grate: () => {
    const a = new Carver(6171, 0);
    a.ring(BARREL.inside - 0.02, 0.022, [0, 0, 0], BRASS, 30, 6, [UP, 0, 0]);
    for (let i = -3; i <= 3; i += 1) {
      const reach = Math.sqrt((BARREL.inside - 0.03) ** 2 - (i * 0.34) ** 2);
      a.tube([[i * 0.34, 0, -reach], [i * 0.34, 0, reach]], 0.014, BRASS, 6, { smooth: 80 });
      a.tube([[-reach, 0.014, i * 0.34], [reach, 0.014, i * 0.34]], 0.01, BRASS_DARK, 5, { smooth: 80 });
    }
    return a;
  },
  bell_post: () => {
    const a = new Carver(6180, 0.3);
    a.lathe([[0.17, 0], [0.17, 0.03], [0.06, 0.07], [0.04, 0.12], [0.036, 0.92], [0.13, 0.95], [0.13, 0.98]], [0, 0, 0], IRON, 16, { smooth: 40 });
    a.lathe([[0.115, 0], [0.112, 0.02], [0.09, 0.07], [0.045, 0.1], [0.012, 0.106], [0.012, 0.13], [0.022, 0.14], [0.016, 0.155], [0, 0.158]], [0, 0, 0.985], BRASS, 24, { smooth: 60 });
    a.box([0.16, 0.012, 0.08], [0, -0.14, 0.88], PAPER, 0.004);
    a.print("RING", 0.042, [0, -0.147, 0.88], INK, [0, 0, 0], 0.0032);
    return a;
  },
  lever_stand: () => {
    const a = new Carver(6181, 0.3);
    a.box([0.34, 0.3, 0.06], [0, 0, 0.03], IRON, 0.015);
    a.box([0.24, 0.2, 0.84], [0, 0, 0.46], IRON, 0.02);
    a.box([0.3, 0.26, 0.05], [0, 0, 0.9], BRASS, 0.012);
    a.box([0.22, 0.012, 0.3], [0, -0.106, 0.58], PAPER, 0.004);
    ["TWO HANDS", "TWO WALLS", "ONE LIGHT"].forEach((line, i) => a.print(line, 0.036, [0, -0.1135, 0.66 - i * 0.075], INK, [0, 0, 0], 0.0028));
    return a;
  },
  lever_arm: () => {
    const a = new Carver(6182, 0.1);
    a.tube([[0, 0, 0], [0, 0, 0.5]], 0.018, BRASS, 9, { smooth: 80 });
    a.ball(0.05, [0, 0, 0.53], WOOL, 2);
    a.cylinder(0.05, 0.08, [-0.04, 0, 0], BRASS_DARK, 0.008, 14, { turn: [0, UP, 0] });
    return a;
  },
  ladder: () => {
    const a = new Carver(6183, 0.3);
    const at = (up: number): number => -0.95 + (up / 5.6) * 0.86;
    for (const side of SIDES) {
      a.tube([[side * 0.27, at(0), 0.06], [side * 0.24, at(5.7), 5.7]], 0.03, WALNUT, 7);
      a.lathe([[0.065, -0.018], [0.065, 0.018]], [side * 0.27, at(0), 0.065], IRON, 14, { turn: [0, UP, 0] });
    }
    for (let i = 0; i < 15; i += 1) a.box([0.5, 0.075, 0.024], [0, at(0.36 + i * 0.37), 0.36 + i * 0.37], WALNUT, 0.006);
    a.tube([[-1.6, -0.08, 5.5], [1.6, -0.08, 5.5]], 0.022, BRASS, 8);
    return a;
  },
  mop: () => {
    const a = new Carver(6184, 0.3);
    mop(a);
    return a;
  },
  way_in: () => {
    const a = new Carver(6185, 0.3);
    for (const side of SIDES) a.box([0.5, 0.2, 4], [side * 1.75, -0.02, 2], WALNUT, 0.03);
    a.box([4, 0.24, 0.9], [0, -0.04, 3.55], WALNUT, 0.03);
    a.box([3, 0.1, 3.1], [0, 0.22, 1.55], SEAM);
    for (let i = 0; i < 9; i += 1) a.tube([[-1.4 + i * 0.35, 0.1, 0], [-1.4 + i * 0.35, 0.1, 3.1]], 0.018, BRASS_DARK, 6);
    for (const up of [0.9, 2.2]) a.box([2.9, 0.03, 0.05], [0, 0.09, up], BRASS_DARK);
    a.print("THE ARCHIVE", 0.3, [0, -0.17, 3.58], BRASS, [0, 0, 0], 0.017);
    return a;
  },
  sign_first: () => notice(6186, ["SILENCE", "HE HEARS EVERY", "BARE BOARD"]),
  sign_again: () => notice(6187, ["WELCOME BACK", "HE KEPT YOUR", "DRAWER OPEN"]),
  file_room: () => {
    const a = new Carver(6190, 0);
    const { wide, long, high } = FILE;
    const [w, h] = [wide / 2, high];
    for (const side of SIDES) for (let i = 0; i < 6; i += 1) a.box([0.08, long, h / 6 - 0.012], [side * (w + 0.04), long / 2, (i + 0.5) * (h / 6)], blend(WALNUT, UMBER, a.random() * 0.5), 0.006);
    for (let i = 0; i < 10; i += 1) a.box([wide / 10 - 0.008, long, 0.05], [-w + (i + 0.5) * (wide / 10), long / 2, -0.03], blend(WALNUT, UMBER, 0.2 + a.random() * 0.5));
    a.box([wide + 0.3, 0.12, h + 0.3], [0, -0.06, h / 2], UMBER, 0.02);
    a.box([wide + 0.1, 0.1, h], [0, long + 0.05, h / 2], WALNUT, 0.01);
    for (const side of SIDES) a.tube([[side * (w - 0.02), 0.1, h - 0.25], [side * (w - 0.02), long - 0.1, h - 0.25]], 0.016, BRASS, 7);
    a.box([wide + 0.3, long, 0.06], [0, long / 2, h + 0.5], SEAM);
    a.at([0, long - 0.02, 0], [0, 0, 0], () => {
      a.box([1.16, 0.06, 2.2], [0, -0.03, 1.1], UMBER, 0.02);
      a.box([0.96, 0.03, 2], [0, -0.07, 1.06], blend(MOSS, SEAM, 0.3), 0.012);
      for (const up of [0.6, 1.5]) a.box([0.7, 0.02, 0.7], [0, -0.09, up], MOSS, 0.012);
      a.ball(0.04, [0.38, -0.13, 1.02], BRASS, 2);
      a.box([0.9, 0.02, 0.016], [0, -0.09, 0.03], GLOW, 0, LIT);
      a.print("THE FIRST ROOM", 0.085, [0, -0.012, 2.38], BRASS, [0, 0, 0], 0.0065);
      a.print("STILL OCCUPIED", 0.055, [0, -0.11, 1.98], PAPER, [0, 0, 0], 0.004);
    });
    return a;
  },
  card: () => {
    const a = new Carver(6191, 0.05);
    a.box([CARD.wide, 0.012, CARD.high], [0, 0, 0], PAPER, 0.004);
    a.quad(CARD.wide * 0.9, 0.004, [0, -0.0072, CARD.high / 2 - 0.2], 0x9b3b32);
    for (const side of SIDES) a.box([0.05, 0.02, 0.09], [side * CARD.wide * 0.32, -0.004, CARD.high / 2], BRASS, 0.006);
    return a;
  },
  goal_drawer: () => {
    const a = new Carver(6192, 0.2);
    front(a, { x: 0, z: 1.25, wide: 2.2, high: 2.4, tone: 0.95, isAjar: false }, 0.03);
    a.box([2.4, 0.1, 0.16], [0, -0.02, 2.55], BRASS, 0.02);
    a.box([1.3, 0.02, 0.44], [0, -0.04, 2.06], BRASS, 0.008);
    a.box([1.2, 0.02, 0.36], [0, -0.052, 2.06], PAPER, 0.004);
    a.print("YOU", 0.2, [0, -0.064, 2.12], INK, [0, 0, 0], 0.013);
    a.print("NO 0000001", 0.065, [0, -0.064, 1.95], 0x9b3b32, [0, 0, 0], 0.0045);
    for (const side of SIDES) a.box([0.05, 2, 2.2], [side * 1.05, 1.02, 1.22], WALNUT);
    a.box([2.1, 2, 0.05], [0, 1.02, 0.15], UMBER);
    a.box([2.0, 0.02, 0.05], [0, 0.03, 2.4], GLOW, 0, LIT);
    return a;
  },
} satisfies Recipes;

function notice(seed: number, [title, ...lines]: readonly string[]): Carver {
  const a = new Carver(seed, 0.2);
  a.lathe([[0.2, 0], [0.2, 0.03], [0.05, 0.07], [0.025, 0.12], [0.022, 1.2]], [0, 0.03, 0], IRON, 14, { smooth: 40 });
  a.box([0.92, 0.04, 0.6], [0, 0, 1.45], WALNUT, 0.012);
  a.box([0.84, 0.02, 0.52], [0, -0.016, 1.45], PAPER, 0.004);
  a.print(title!, 0.1, [0, -0.0275, 1.6], INK, [0, 0, 0], 0.0075);
  lines.forEach((line, i) => a.print(line, 0.062, [0, -0.0275, 1.44 - i * 0.1], 0x9b3b32, [0, 0, 0], 0.0045));
  return a;
}
