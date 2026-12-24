import type { Carver } from "../carver.ts";
import { widthOfText } from "../lettering.ts";
import { blend, type Vec } from "../sculptor.ts";
import { any, BRASS, CREAM, REDS, SPINES, TAU, UP } from "../shopJoinery.ts";
import { arc, INK, PAPER, wrap } from "./fittings.ts";

const TITLES = ["TIDES", "NIGHT TRAM", "MOSS", "THE WELL", "ATLAS", "SALT", "NORTH", "PIGEONS", "LANTERN", "HARBOUR", "RAIN", "ORCHARD", "MAPS", "FEVER", "BREAD", "ROOFTOPS"] as const;
const BOARD = 0.003;
const HINGE = 0.008;
const GILT = 0xdab565;
const UNTURNED: Vec = [0, 0, 0];

const inkOn = (color: number): number => ((color >> 16) + ((color >> 8) & 255) + (color & 255) > 380 ? INK : GILT);

function spineOf(thick: number, lift: number): readonly (readonly [number, number])[] {
  const reach = Math.atan(0.42);
  const radius = thick / 2 / Math.sin(reach);
  return arc(radius + lift, UP * 3 - reach, UP * 3 + reach, 5).map(([x, y]) => [x, y + radius * Math.cos(reach)]);
}

function letter(a: Carver, title: string, room: number, tall: number, at: Vec, color: number, turn: Vec): void {
  const size = Math.min(tall, room / widthOfText(title));
  a.print(title, size, at, color, Math.max(0.0018, size * 0.13), { turn });
}

function decorate(a: Carver, thick: number, front: number, height: number, color: number): void {
  const ink = inkOn(color);
  const title = any(a, TITLES);
  const bulge = (thick / 2) * Math.tan(Math.atan(0.42) / 2);
  a.at([0, front, 0], UNTURNED, () => {
    const band = (z: number, tall: number, tone: number, lift = 0.0015) => wrap(a, spineOf(thick, lift), z - tall / 2, z + tall / 2, tone);
    const style = Math.floor(a.random() * 4);
    if (style === 0) {
      for (const share of [-0.36, -0.18, 0.02, 0.36]) band(height * share, 0.006, blend(color, INK, 0.35), 0.003);
      band(height * 0.19, height * 0.3, blend(color, INK, 0.45));
      letter(a, title, height * 0.26, thick * 0.4, [0, -bulge - 0.0035, height * 0.19], GILT, [0, UP, 0]);
      for (const share of [-0.42, 0.42]) band(height * share, 0.003, GILT);
      return;
    }
    if (style === 1) {
      band(height * 0.08, height * 0.56, CREAM);
      letter(a, title, height * 0.5, thick * 0.46, [0, -bulge - 0.0035, height * 0.08], INK, [0, UP, 0]);
      band(-height * 0.37, 0.012, blend(color, CREAM, 0.5));
      return;
    }
    letter(a, title, height * 0.56, thick * 0.5, [0, -bulge - 0.002, height * 0.1], ink, [0, UP, 0]);
    for (const share of style === 2 ? [-0.3, -0.33, 0.44] : [-0.4, 0.45]) band(height * share, 0.004, ink);
    if (style === 3) a.quad(thick * 0.34, thick * 0.34, [0, -bulge - 0.002, -height * 0.32], ink, { turn: [0, TAU / 8, 0] });
  });
}

function bind(a: Carver, [thick, depth, height]: Vec, color: number): void {
  const front = -depth / 2 + (thick / 2) * 0.23;
  const outline = [[-thick / 2, front + HINGE], ...spineOf(thick, 0).map(([x, y]) => [x, y + front] as const), [thick / 2, front + HINGE]] as const;
  a.plate(outline, height, [0, 0, -height / 2], color, 0, { smooth: 60 });
  a.box([thick - BOARD * 2, depth / 2 - front - 0.006, height - 0.01], [0, (depth / 2 + front - 0.006) / 2, 0], blend(PAPER, 0xd9c49a, a.random() * 0.7));
  for (const side of [-1, 1]) a.box([BOARD, depth / 2 - front - HINGE + 0.004, height], [(side * (thick - BOARD)) / 2, (depth / 2 + front + HINGE - 0.004) / 2, 0], color, 0.001);
  decorate(a, thick, front, height, color);
  if (a.random() < 0.16) a.box([0.006, 0.0015, 0.05], [0, front + 0.012, -height / 2 - 0.01], any(a, REDS), 0, { turn: [0.25, 0, 0] });
}

export function standing(a: Carver, size: Vec, [x, y, z]: Vec, color: number): void {
  a.good("book", () => a.closeUp(() => a.at([x, y + (a.random() - 0.7) * 0.014, z], UNTURNED, () => bind(a, size, color)), () => a.box(size, [x, y, z], color)));
}

export function lying(a: Carver, [long, deep, thick]: Vec, at: Vec, color: number, turn: Vec = UNTURNED): void {
  a.good("book", () => a.closeUp(() => a.at(at, turn, () => a.at(UNTURNED, [0, -UP, 0], () => bind(a, [thick, deep, long], color))), () => a.box([long, deep, thick], at, color, 0, { turn })), turn);
}

export function shown(a: Carver, [wide, thick, tall]: Vec, color: number): void {
  a.good("book", () => {
    a.closeUp(() => {
      const title = any(a, TITLES);
      const ink = inkOn(color);
      const pale = blend(color, 0xffffff, 0.4);
      const front = -thick / 2 - 0.0015;
      a.at(UNTURNED, [0, 0, -UP], () => bind(a, [thick, wide, tall], color));
      for (const [z, high] of [[tall * 0.44, 0.003], [-tall * 0.44, 0.003], [-tall * 0.38, 0.0015]] as const) a.quad(wide * 0.8, high, [0.004, front, z], ink);
      letter(a, title, wide * 0.76, 0.036, [0.004, front, tall * 0.3], ink, UNTURNED);
      if (a.random() < 0.5) {
        a.quad(wide * 0.72, tall * 0.44, [0.004, front, -tall * 0.08], pale);
        a.lathe([[wide * 0.15, 0], [wide * 0.15, 0.0015]], [wide * 0.12, front, -tall * 0.02], BRASS, 16, { turn: [UP, 0, 0] });
        for (const k of [0, 1, 2]) a.quad(wide * 0.72, tall * (0.09 - k * 0.025), [0.004, front - 0.0015 - k * 0.001, -tall * (0.185 + k * 0.035)], blend(color, INK, 0.15 + k * 0.2));
      } else for (const k of [0, 1, 2, 3]) a.quad(wide * (0.56 - k * 0.14), wide * (0.56 - k * 0.14), [0.004, front - 0.001 * k, -tall * 0.08], k % 2 ? color : pale, { turn: [0, TAU / 8, 0] });
    }, () => {
      a.box([wide, thick, tall], [0, 0, 0], color);
      a.box([wide * 0.65, thick + 0.005, tall * 0.11], [0, -0.002, tall * 0.25], CREAM);
      a.box([wide * 0.5, thick + 0.005, tall * 0.32], [0, -0.002, -tall * 0.18], blend(color, 0xffffff, 0.4));
    });
  });
}

export function books(a: Carver, x0: number, x1: number, y: number, z: number, height: number): void {
  let x = x0;
  while (x < x1 - 0.06) {
    const t = 0.04 + a.random() * 0.045;
    const h = height * (0.7 + a.random() * 0.3);
    const isLying = a.random() < 0.08;
    const color = any(a, SPINES);
    if (isLying) lying(a, [0.16, 0.18, 0.05], [x + 0.08, y, z + 0.025], color);
    else standing(a, [t - 0.005, 0.22, h], [x + t / 2, y, z + h / 2], color);
    x += a.random() < 0.08 ? 0.17 : t;
  }
}

export function pile(a: Carver, size: Vec, at: Vec, mess: number): void {
  const color = any(a, SPINES);
  lying(a, size, at, color, [0, 0, (a.random() - 0.5) * mess]);
}
