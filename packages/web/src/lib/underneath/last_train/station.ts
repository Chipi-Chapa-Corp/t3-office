import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { ANSWER, QUESTION } from "../motif.ts";
import { lining } from "../lining.ts";
import { type Line, print, ribbon } from "../print.ts";
import { COACH, COACH_WINDOWS, GREAT_CLOCK, STATION } from "./sizes.ts";

const [TILE, TILE_DARK, GROUT, IRON, BRASS, STONE, STONE_DARK] = [0x9fa79a, 0x3f5a55, 0x2f3533, 0x23272d, 0xa8833f, 0x5c5a55, 0x33322f] as const;
const [BODY, BODY_DARK, LINE, ROOF, WHEEL] = [0x16302d, 0x0c1a1a, 0xb08a45, 0x1b1e20, 0x24262a] as const;
const [LAMP, WINDOW, EYE, ENAMEL, INK, RED] = [0xffc777, 0xffb45e, 0xfff2cf, 0xd8d0ba, 0x15171a, 0x8f2a24] as const;
const UP = Math.PI / 2;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const LIT = { glow: true } as const;

const PROFILE: readonly (readonly [number, number])[] = [[1.36, -0.55], [1.5, -0.3], [1.5, 1.95], [1.42, 2.35], [1.1, 2.75], [0.55, 2.98], [0, 3.05]];
const OUTLINE = [...PROFILE.map(([y, z]) => [-y, z] as const), ...PROFILE.slice(0, -1).toReversed().map(([y, z]) => [y, z] as const)];

function flat(a: Carver, outline: readonly (readonly [x: number, z: number])[], y: number, color: number): void {
  const [middleX, middleZ] = [0, 1].map((axis) => outline.reduce((sum, point) => sum + point[axis]!, 0) / outline.length) as [number, number];
  a.sheet([[...outline, outline[0]!].map(([x, z]): Vec => [x, y, z]), Array.from({ length: outline.length + 1 }, (): Vec => [middleX, y, middleZ])], [middleX, 9, middleZ], () => ({ color }));
}

const disc = (a: Carver, radius: number, [x, y, z]: Vec, facets: number, color: number): void =>
  flat(a, Array.from({ length: facets }, (_, i) => [x + Math.cos((i / facets) * TAU) * radius, z + Math.sin((i / facets) * TAU) * radius]), y, color);

function hull(a: Carver, from: number, to: number, taper: (x: number) => number, steps: number): void {
  const rows = Array.from({ length: steps + 1 }, (_, i) => {
    const x = from + ((to - from) * i) / steps;
    const slim = taper(x);
    return OUTLINE.map(([y, z]): Vec => [x, y * slim, z < 0 ? z : z * (0.35 + 0.65 * slim)]);
  });
  a.sheet(rows, [(from + to) / 2, 0, 1], (_, column) => ({ color: column >= 3 && column < OUTLINE.length - 4 ? ROOF : column === 0 || column === OUTLINE.length - 2 ? BODY_DARK : BODY }), 50);
}

function bogie(a: Carver): void {
  a.box([2.3, 0.9, 0.12], [0, 0.45, -0.6], INK);
  a.box([2.5, 0.07, 0.2], [0, 0, -0.62], IRON);
  for (let leaf = 0; leaf < 3; leaf += 1) a.box([0.86 - leaf * 0.24, 0.09, 0.034], [0, -0.07, -0.735 + leaf * 0.04], leaf % 2 ? WHEEL : 0x3a3d42);
  a.box([0.1, 0.12, 0.2], [0, -0.07, -0.7], IRON);
  for (const x of [-0.75, 0.75]) {
    a.lathe([[0.45, 0], [0.45, 0.04], [0.39, 0.06], [0.37, 0.12], [0.3, 0.08], [0.12, 0.14]], [x, 0.22, -0.68], WHEEL, 18, { turn: [UP, 0, 0], smooth: 30 });
    a.box([0.26, 0.12, 0.26], [x, -0.07, -0.66], IRON, 0.03);
    a.cylinder(0.06, 0.03, [x, -0.13, -0.66], LINE, 0.008, 14, { turn: [UP, 0, 0] });
  }
}

function toyWheels(a: Carver, x: number): void {
  a.box([2.2, 1.7, 0.18], [x, 0, -0.62], INK);
  for (const along of [-0.75, 0.75]) for (const y of SIDES) a.lathe([[0.42, 0], [0.42, 0.12], [0, 0.12]], [x + along, y * 0.78, -0.68], WHEEL, 9, { turn: [y > 0 ? -UP : UP, 0, 0] });
}

function sideOf(a: Carver, y: number, draw: () => void): void {
  a.at([0, y * 1.505, 0], [0, 0, y > 0 ? Math.PI : 0], draw);
}

const STOPS = ["CHURCHYARD", "CELLAR", "HALL", "DESK 385", "OFFICE", "PLATFORM", "TOWN BELOW", "YESTERDAY"] as const;
const STAVE: Readonly<Record<number, number>> = { 45: -0.33, 50: 0.01, 52: 0.13, 53: 0.25 };
const SHADOW = 0x1a100b;

const strip = (a: Carver, path: Line, thick: number, color: number): void => a.at([0, -0.027, 0], [0, 0, 0], () => ribbon(a, path, thick, color));

function board(a: Carver, wide: number, high: number, color: number): void {
  a.box([wide, 0.025, high], [0, -0.0125, 0], color, 0.004);
  for (const z of SIDES) a.box([wide + 0.1, 0.05, 0.06], [0, -0.02, z * (high / 2 + 0.02)], IRON, 0.012);
  for (const x of SIDES) a.box([0.06, 0.05, high + 0.1], [x * (wide / 2 + 0.02), -0.02, 0], IRON, 0.012);
  for (const x of SIDES) for (const z of SIDES) a.ball(0.014, [x * (wide / 2 + 0.02), -0.046, z * (high / 2 + 0.02)], BRASS, 1, { stretch: [1, 0.5, 1] });
}

const { pitch: PITCH, opening: OPENING } = COACH_WINDOWS;
const SKIN = 0.05;
const PANEL = { long: 10.4, low: [-0.23, 0.83], high: [1.73, 2.07] } as const;

function coachDoor(a: Carver): void {
  a.box([0.96, 0.02, 2.12], [0, -0.008, 0.8], BODY_DARK);
  for (const side of SIDES) a.box([0.07, 0.07, 2.2], [side * 0.5, -0.03, 0.82], BODY, 0.015);
  a.box([1.07, 0.07, 0.08], [0, -0.03, 1.94], BODY, 0.015);
  a.box([0.72, 0.02, 0.72], [0, -0.026, 0.3], BODY, 0.014);
  a.box([0.58, 0.012, 0.58], [0, -0.036, 0.3], BODY_DARK, 0.01);
  a.box([0.6, 0.02, 0.84], [0, -0.024, 1.3], LINE, 0.012);
  a.box([0.52, 0.02, 0.76], [0, -0.03, 1.3], WINDOW, 0, LIT);
  a.box([0.72, 0.012, 0.13], [0, -0.03, -0.14], LINE, 0.006);
  a.cylinder(0.034, 0.02, [0.35, -0.02, 0.8], BRASS, 0.005, 16, { turn: [UP, 0, 0] });
  a.tube([[0.35, -0.05, 0.8], [0.35, -0.085, 0.8], [0.28, -0.09, 0.795], [0.2, -0.085, 0.785]], 0.012, BRASS, 8);
  for (const z of [0, 0.8, 1.65]) a.cylinder(0.014, 0.1, [-0.45, -0.07, z], IRON, 0.003, 10);
  for (const side of SIDES) a.tube([[side * 0.6, -0.04, 0.35], [side * 0.6, -0.1, 0.42], [side * 0.6, -0.1, 1.45], [side * 0.6, -0.04, 1.52]], 0.015, BRASS, 8);
  a.box([0.94, 0.2, 0.035], [0, -0.03, -0.36], IRON, 0.008);
  for (let i = 0; i < 4; i += 1) a.box([0.86, 0.012, 0.006], [0, -0.1 + i * 0.04, -0.34], LINE);
  a.lathe([[0.07, 0], [0.065, 0.025], [0.03, 0.05]], [0, -0.1, 2.04], IRON, 14, { smooth: 50 });
  a.ball(0.034, [0, -0.1, 2.035], LAMP, 2, LIT);
}

function coachWindow(a: Carver): void {
  a.quad(OPENING, 0.92, [0, -0.007, 1.28], WINDOW, LIT);
  for (const side of SIDES) {
    a.box([0.035, 0.03, 0.94], [side * 0.49, -SKIN - 0.004, 1.28], LINE, 0.01);
    for (let fold = 0; fold < 3; fold += 1) a.cylinder(0.022, 0.84, [side * (0.44 - fold * 0.036), -0.014, 0.87], fold % 2 ? 0x5a1d20 : 0x7a2a2b, 0, 6);
    a.box([OPENING, 0.03, 0.035], [0, -SKIN - 0.004, 1.28 + side * 0.445], LINE, 0.01);
  }
  a.box([OPENING, 0.018, 0.022], [0, -0.034, 1.5], BODY_DARK, 0.004);
  a.box([0.1, 0.012, 0.018], [0, -0.046, 1.52], BRASS, 0.004);
}

function coachSide(a: Carver): void {
  const panel = (wide: number, [from, to]: readonly [number, number], x = 0) => a.box([wide, SKIN, to - from], [x, -SKIN / 2, (from + to) / 2], BODY, 0.008);
  panel(PANEL.long, PANEL.low);
  panel(PANEL.long, PANEL.high);
  for (let i = 0; i < 8; i += 1) panel(PITCH - OPENING, [PANEL.low[1], PANEL.high[0]], (i - 3.5) * PITCH);
  for (const [z, thick] of [[0.82, 0.045], [0.02, 0.018], [0.68, 0.018], [1.79, 0.018], [2.05, 0.03]] as const) a.box([PANEL.long, 0.018, thick], [0, -SKIN - 0.004, z], LINE, 0.005);
  for (let i = 0; i < 26; i += 1) for (const z of [-0.18, 0.75]) a.lathe([[0.012, 0], [0, 0.008]], [(i - 12.5) * 0.4, -SKIN, z], BODY, 5, { turn: [UP, 0, 0], isOpen: true, smooth: 90 });
  for (const x of [-2.84, 2.84]) {
    a.box([0.74, 0.012, 0.42], [x, -SKIN - 0.004, 0.34], BODY_DARK, 0.006);
    for (let i = 0; i < 6; i += 1) a.box([0.66, 0.045, 0.01], [x, -SKIN - 0.014, 0.18 + i * 0.062], BODY, 0, { turn: [0.75, 0, 0] });
  }
  a.box([0.98, 0.014, 0.24], [0, -SKIN - 0.008, 0.36], ENAMEL, 0.006);
  print(a, "0000001", 0.13, [0, -SKIN - 0.017, 0.36], INK, [0, 0, 0], 0.02);
  print(a, "THE  LAST  LINE", 0.15, [0, -SKIN - 0.004, 1.92], LINE, [0, 0, 0], 0.026);
}

export const STATION_MODELS = {
  platform_bay: () => {
    const a = new Carver(5101, 0.5);
    a.box([STATION.bay, STATION.deep, 0.3], [0, 0, -0.15], STONE_DARK);
    for (let x = 0; x < 5; x += 1) for (let y = 0; y < 7; y += 1) a.quad(0.978, 0.978, [x - 2, y - 3, 0.002], blend(STONE, STONE_DARK, a.random() * 0.5), { turn: [-UP + (a.random() - 0.5) * 0.012, (a.random() - 0.5) * 0.012, 0] });
    a.box([STATION.bay, 0.42, 0.05], [0, -STATION.deep / 2 + 0.2, 0], ENAMEL, 0.01);
    a.box([STATION.bay, 0.3, 1.1], [0, -STATION.deep / 2 + 0.17, -0.7], STONE_DARK);
    return a;
  },
  wall_bay: () => {
    const a = new Carver(5102, 0.8);
    const half = STATION.bay / 2;
    a.box([STATION.bay, 0.3, STATION.high], [0, 0.2, STATION.high / 2], GROUT);
    for (let row = 0; row < 13; row += 1) for (let column = 0; column < 10; column += 1) {
      const isBand = row === 4 || row === 12;
      a.quad(0.482, 0.282, [(column - 4.5) * 0.5, 0.036, 0.15 + row * 0.3], blend(isBand ? TILE_DARK : TILE, GROUT, a.random() * 0.3), { turn: [(a.random() - 0.5) * 0.03, 0, (a.random() - 0.5) * 0.03] });
    }
    for (const side of SIDES) a.box([0.34, 0.4, STATION.high], [side * half, 0, STATION.high / 2], STONE, 0.03);
    return a;
  },
  vault_bay: () => {
    const a = new Carver(5103, 0.8);
    const arch = (x: number, radius: number) => Array.from({ length: 13 }, (_, i): Vec => {
      const angle = (i / 12) * Math.PI;
      return [x, Math.cos(angle) * radius, Math.sin(angle) * 3.4];
    });
    a.sheet([arch(-STATION.bay / 2, 7), arch(STATION.bay / 2, 7)], [0, 0, 20], (_, column) => ({ color: blend(TILE, GROUT, 0.35 + (column % 3) * 0.12) }), 60);
    a.tube(arch(0, 6.9), 0.13, IRON, 6);
    return a;
  },
  far_wall: () => {
    const a = new Carver(5104, 0.8);
    a.box([STATION.bay, 0.3, STATION.high + 1.6], [0, 0, STATION.high / 2 - 0.8], GROUT);
    for (let row = 0; row < 16; row += 1) a.box([STATION.bay - 0.02, 0.05, 0.285], [0, -0.15, -1.4 + row * 0.3], blend(row === 8 ? TILE_DARK : 0x4b5450, GROUT, a.random() * 0.4), 0.01);
    for (const x of [-1.25, 1.25]) a.box([0.14, 0.12, STATION.high + 1.4], [x, -0.18, STATION.high / 2 - 0.8], STONE_DARK, 0.02);
    return a;
  },
  rails: () => {
    const a = new Carver(5105, 0.3);
    a.box([STATION.bay, 3.6, 0.2], [0, 0, -1.3], 0x1c1a18);
    for (let i = 0; i < 8; i += 1) a.box([0.24, 2.5, 0.1], [-STATION.bay / 2 + (i + 0.5) * (STATION.bay / 8), 0, -1.16], 0x2e241c, 0.01);
    for (const y of SIDES) {
      a.box([STATION.bay, 0.13, 0.03], [0, y * 0.78, -1.1], 0x4b4640);
      a.box([STATION.bay, 0.065, 0.07], [0, y * 0.78, -1.065], 0x9b958a, 0.01);
    }
    return a;
  },
  column: () => {
    const a = new Carver(5106, 0.6);
    a.lathe([[0.34, 0], [0.34, 0.12], [0.24, 0.22], [0.2, 0.4], [0.17, 1.4], [0.155, 3.1], [0.2, 3.3], [0.3, 3.55], [0.46, 3.8], [0.46, 3.92]], [0, 0, 0], IRON, 14, { smooth: 40 });
    a.ring(0.215, 0.028, [0, 0, 0.42], BRASS, 16, 6);
    a.ring(0.19, 0.022, [0, 0, 3.15], BRASS, 16, 6);
    for (const side of SIDES) a.tube([[side * 0.2, 0, 3.2], [side * 0.75, 0, 3.55], [side * 0.95, 0, 4.15]], 0.045, IRON, 7);
    return a;
  },
  platform_lamp: () => {
    const a = new Carver(5107, 0.3);
    a.tube([[0, 0, 0.35], [0, 0, 2.6]], 0.018, IRON, 6);
    a.lathe([[0.3, 0], [0.303, 0.012], [0.26, 0.07], [0.09, 0.2], [0.05, 0.22], [0.05, 0.3], [0.03, 0.34]], [0, 0, 0.03], 0x2d4a45, 22, { isOpen: true, smooth: 60 });
    lining(a, [[0.05, 0.2], [0.09, 0.185], [0.253, 0.064], [0.297, 0.002]], [0, 0, 0.03], ENAMEL);
    a.ball(0.1, [0, 0, 0.03], LAMP, 2, LIT);
    return a;
  },
  great_clock: () => {
    const a = new Carver(5108, 0.4);
    const { radius } = GREAT_CLOCK;
    a.ring(radius + 0.05, 0.11, [0, 0, 0], IRON, 36, 7, [UP, 0, 0]);
    a.ring(radius + 0.05, 0.035, [0, -0.13, 0], BRASS, 36, 5, [UP, 0, 0]);
    for (const x of [-0.7, 0.7]) a.tube([[x, 0, 1.1], [x, 0, 2.7]], 0.035, IRON, 7);
    a.cylinder(0.09, 0.44, [0, 0.22, 0], BRASS, 0.02, 14, { turn: [UP, 0, 0] });
    return a;
  },
  clock_dial: () => {
    const a = new Carver(5112, 0.2);
    const { radius } = GREAT_CLOCK;
    a.lathe([[radius, 0], [radius, 0.015], [0, 0.015]], [0, 0, 0], ENAMEL, 36, { turn: [UP, 0, 0] });
    for (let i = 0; i < 60; i += 1) {
      const angle = (i / 60) * Math.PI * 2;
      const [wide, high] = i % 5 === 0 ? [0.05, 0.2] : [0.016, 0.07];
      a.quad(wide, high, [Math.sin(angle) * (radius - 0.07 - high / 2), -0.018, Math.cos(angle) * (radius - 0.07 - high / 2)], INK, { turn: [0, angle, 0] });
    }
    return a;
  },
  long_hand: () => hand(5109, 1.06, 0.034),
  short_hand: () => hand(5110, 0.7, 0.05),
  red_hand: () => hand(5111, 1.12, 0.014, RED),
  coach: () => {
    const a = new Carver(5120, 0.6);
    const half = COACH.long / 2;
    hull(a, -half + 0.12, half - 0.12, () => 1, 1);
    for (const x of SIDES) a.plate(OUTLINE.map(([y, z]) => [y * 0.99, z]), 0.05, [x * (half - 0.14) - 0.025, 0, 0], BODY_DARK, 0, { turn: [UP, 0, UP] });
    for (const x of [-3.6, -1.2, 1.2, 3.6]) a.lathe([[0.2, 0], [0.2, 0.08], [0.1, 0.16], [0.13, 0.22], [0, 0.25]], [x, 0, 3.0], IRON, 10, { smooth: 40 });
    a.box([5, 0.9, 0.34], [0, 0, -0.62], INK, 0.05);
    for (const x of [-1.6, 0, 1.6]) a.cylinder(0.13, 0.9, [x - 0.45, -0.62, -0.5], IRON, 0, 10, { turn: [0, UP, 0] });
    return a;
  },
  bogie: () => {
    const a = new Carver(5128, 0.4);
    bogie(a);
    return a;
  },
  coach_side: () => {
    const a = new Carver(5124, 0.3);
    coachSide(a);
    return a;
  },
  coach_window: () => {
    const a = new Carver(5125, 0.3);
    coachWindow(a);
    return a;
  },
  coach_door: () => {
    const a = new Carver(5126, 0.3);
    coachDoor(a);
    return a;
  },
  toy_coach: () => {
    const a = new Carver(5127, 0.4);
    const half = COACH.long / 2;
    hull(a, -half + 0.12, half - 0.12, () => 1, 1);
    for (const x of SIDES) a.plate(OUTLINE.map(([y, z]) => [y * 0.99, z]), 0.05, [x * (half - 0.14) - 0.025, 0, 0], BODY_DARK, 0, { turn: [UP, 0, UP] });
    for (const x of [-half + 2.3, half - 2.3]) toyWheels(a, x);
    for (const y of SIDES) sideOf(a, y, () => {
      for (const z of [0.82, 1.79]) a.box([COACH.long - 0.4, 0.06, 0.07], [0, -0.02, z], LINE);
      for (let i = 0; i < 7; i += 1) a.box([OPENING, 0.05, 0.9], [(i - 3) * PITCH, -0.02, 1.3], WINDOW, 0, LIT);
      for (const x of SIDES) a.box([0.9, 0.05, 2.05], [x * COACH.door, -0.02, 0.8], BODY_DARK);
      print(a, "0000001", 0.3, [0, -0.02, 0.36], LINE, [0, 0, 0], 0.05);
    });
    return a;
  },
  passer: () => {
    const a = new Carver(5123, 0);
    a.plate([[-0.24, 0], [0.24, 0], [0.23, 0.22], [0.17, 0.33], [0.06, 0.39], [-0.06, 0.39], [-0.17, 0.33], [-0.23, 0.22]], 0.004, [0, 0, 0], SHADOW, 0, { turn: [UP, 0, 0] });
    a.box([0.11, 0.004, 0.16], [0, -0.002, 0.42], SHADOW);
    a.ball(0.1, [0, -0.002, 0.55], SHADOW, 3, { stretch: [0.88, 0.02, 1.15] });
    a.box([0.33, 0.004, 0.022], [0, -0.002, 0.61], SHADOW);
    a.box([0.2, 0.004, 0.11], [0, -0.002, 0.67], SHADOW, 0, { taper: 0.2 });
    return a;
  },
  network_map: () => {
    const a = new Carver(5140, 0.2);
    board(a, 2.5, 1.55, ENAMEL);
    for (let line = 0; line < 5; line += 1) strip(a, [[-1.16, -0.3 + line * 0.14], [1.16, -0.3 + line * 0.14]], 0.007, 0x8fb3b5);
    const stops = [...QUESTION, ...ANSWER].map(({ midi }, i): readonly [number, number] => [-1.01 + i * 0.288, STAVE[midi]!]);
    strip(a, [[-1.16, 0.5], [-0.62, 0.5], [0.02, -0.14], [0.02, -0.34], [0.2, -0.52], [1.16, -0.52]], 0.018, 0x2f6a58);
    strip(a, [[-1.16, -0.5], [-0.7, -0.5], [0.26, 0.46], [1.16, 0.46]], 0.018, 0xb08a45);
    strip(a, stops.flatMap(([x, z], i) => {
      const [toX, toZ] = stops[i + 1] ?? [1.16, z];
      const slant = Math.min(Math.abs(toZ - z), toX - x);
      return [[x, z], [toX - slant, z]] as const;
    }).concat([[1.16, stops.at(-1)![1]]]), 0.034, RED);
    stops.forEach(([x, z], i) => {
      disc(a, 0.04, [x, -0.03, z], 14, INK);
      disc(a, 0.026, [x, -0.032, z], 14, ENAMEL);
      print(a, STOPS[i]!, 0.034, [x, -0.03, z + (i % 2 ? -0.08 : 0.08)], INK, [0, 0, 0], 0.006);
    });
    print(a, "LINES OF THE TOWN BELOW", 0.08, [0, -0.028, 0.645], INK, [0, 0, 0], 0.011);
    ["YOU ARE HERE", "AND HERE", "AND HERE"].forEach((words, i) => print(a, words, 0.045, [stops[[0, 3, 7][i]!]![0] + (i === 0 ? 0.12 : 0), -0.028, -0.66], RED, [0, 0, 0], 0.008));
    return a;
  },
  poster: () => {
    const a = new Carver(5141, 0.15);
    const bend = (x: number, z: number) => -0.012 - 0.05 * Math.max(0, x + z - 1.02) ** 1.5 - 0.006 * Math.sin(z * 5);
    const picture = (points: readonly (readonly [number, number])[], color: number, lift: number) => flat(a, points, -0.0145 - lift, color);
    a.sheet(Array.from({ length: 13 }, (_, row) => Array.from({ length: 9 }, (__, column): Vec => {
      const [x, z] = [-0.5 + column / 8, -0.72 + (row / 12) * 1.44];
      return [x, bend(x, z), z];
    })), [0, 9, 0], () => ({ color: 0xd9c9a0 }), 180);
    picture([[-0.44, -0.3], [0.44, -0.3], [0.44, 0.36], [-0.44, 0.36]], 0x1d3a3c, 0.002);
    disc(a, 0.12, [0.2, -0.019, 0.2], 28, 0xe8dcae);
    picture([[-0.44, -0.3], [0.44, -0.3], [0.44, -0.2], [-0.44, -0.14]], 0x0f2224, 0.0045);
    picture([[-0.3, -0.26], [0.06, -0.26], [0.09, -0.1], [0.05, 0.12], [-0.03, 0.2], [-0.21, 0.2], [-0.29, 0.12], [-0.33, -0.1]], RED, 0.007);
    picture([[-0.24, 0.02], [-0.13, 0.02], [-0.13, 0.14], [-0.21, 0.14]], WINDOW, 0.0095);
    picture([[-0.11, 0.02], [0, 0.02], [-0.03, 0.14], [-0.11, 0.14]], WINDOW, 0.0095);
    disc(a, 0.052, [-0.12, -0.024, -0.09], 22, 0xf4e7b8);
    picture([[-0.12, -0.12], [0.44, -0.29], [0.44, -0.16], [-0.12, -0.06]], 0xcbbd84, 0.0055);
    print(a, "THE LAST TRAIN", 0.085, [0, -0.018, 0.56], RED, [0, 0, 0], 0.014);
    print(a, "OF YESTERDAY", 0.085, [0, -0.018, 0.43], INK, [0, 0, 0], 0.014);
    print(a, "IT LEAVES", 0.075, [0, -0.02, -0.42], INK, [0, 0, 0], 0.012);
    print(a, "WHEN YOU DO", 0.075, [0, -0.02, -0.55], RED, [0, 0, 0], 0.012);
    for (const [x, z] of [[-0.46, 0.68], [-0.46, -0.68], [0.46, -0.68]] as const) a.cylinder(0.011, 0.006, [x, -0.012, z], BRASS, 0.002, 12, { turn: [UP, 0, 0] });
    return a;
  },
  bellows: () => {
    const a = new Carver(5121, 0.4);
    for (let i = 0; i < 6; i += 1) a.box([0.1, i % 2 ? 2.0 : 1.86, i % 2 ? 2.5 : 2.4], [-0.62 + i * 0.25, 0, 1.12], INK, 0.03);
    a.box([1.5, 0.3, 0.12], [0, 0, -0.55], IRON, 0.02);
    return a;
  },
  engine: () => {
    const a = new Carver(5122, 0.8);
    const nose = (x: number) => (x < 4.2 ? 1 : Math.sqrt(Math.max(0.04, 1 - ((x - 4.2) / 4.4) ** 2)));
    const steps = 16;
    const sections = Array.from({ length: steps }, (_, i) => -6.5 + (15.05 * i) / steps);
    hull(a, -6.5, 8.55, nose, steps);
    for (const y of SIDES) {
      for (const [z, thick] of [[0.55, 0.05], [0.75, 0.03], [0.9, 0.03]] as const) a.tube(sections.filter((x, i) => i === 0 || x > 3).map((x): Vec => [x, y * (1.515 * nose(x) + 0.012), z]), thick, LINE, 4);
      sideOf(a, y, () => {
        for (let i = 0; i < 3; i += 1) a.box([0.8, 0.03, 0.62], [y * -(i * 1 - 4.8), -0.01, 1.62], i === 0 ? 0x3b3f36 : INK);
        for (let i = 0; i < 9; i += 1) a.quad(0.09, 0.8, [y * (i * 0.32 - 1.2), -0.021, 1.4], INK);
      });
      a.box([7.8, 0.07, 0.13], [-0.6, y * 1.02, -0.62], 0x8d887c);
    }
    for (const x of [-4.4, -2.5, -0.6, 1.3, 3.2]) a.lathe([[0.62, 0], [0.62, 0.1], [0.52, 0.09], [0.16, 0.06], [0.14, 0.14], [0, 0.14]], [x, -0.86, -0.46], WHEEL, 14, { turn: [UP, 0, 0], smooth: 30 });
    a.cylinder(0.42, 0.34, [7.95, 0, 0.95], BRASS, 0.05, 18, { turn: [0, UP, 0] });
    a.cylinder(0.35, 0.04, [8.28, 0, 0.95], EYE, 0, 18, { turn: [0, UP, 0], ...LIT });
    for (let i = 0; i < 9; i += 1) a.box([0.07, 0.05, 0.9], [7.6 - Math.abs(i - 4) * 0.13, (i - 4) * 0.23, -0.6], IRON, 0, { turn: [0, -0.35, 0] });
    a.lathe([[0.34, 0], [0.3, 0.1], [0.27, 0.42], [0.36, 0.52]], [5.6, 0, 2.55], IRON, 12, { smooth: 40 });
    print(a, "1", 0.42, [7.55, -0.98, 1.2], BRASS, [0, 0, 0.72], 0.06);
    print(a, "1", 0.42, [7.55, 0.98, 1.2], BRASS, [0, 0, 0.72 + Math.PI], 0.06);
    return a;
  },
  station_bench: () => {
    const a = new Carver(5130, 0.3);
    for (let i = 0; i < 5; i += 1) a.box([2, 0.085, 0.03], [0, -0.2 + i * 0.1, 0.46], 0x5b3b26, 0.008);
    for (let i = 0; i < 4; i += 1) a.box([2, 0.025, 0.085], [0, 0.27 + i * 0.02, 0.58 + i * 0.1], 0x5b3b26, 0.008);
    for (const x of [-0.85, 0.85]) a.tube([[x, -0.24, 0], [x, -0.2, 0.44], [x, 0.24, 0.44], [x, 0.36, 0.95]], 0.028, IRON, 7);
    return a;
  },
  departures: () => {
    const a = new Carver(5131, 0.3);
    a.box([3.2, 0.2, 1.35], [0, 0, 0], IRON, 0.03);
    a.box([3.26, 0.24, 0.06], [0, 0, 0.68], BRASS, 0.015);
    print(a, "LAST TRAIN", 0.24, [0, -0.11, 0.34], LAMP, [0, 0, 0], 0.034, LIT);
    print(a, "TO  THE  TOWN  BELOW", 0.13, [0, -0.11, 0.02], ENAMEL, [0, 0, 0], 0.02);
    print(a, "LEFT  YESTERDAY", 0.13, [-0.42, -0.11, -0.26], ENAMEL, [0, 0, 0], 0.02);
    print(a, "NOW", 0.13, [1.15, -0.11, -0.26], 0xff7a4a, [0, 0, 0], 0.02, LIT);
    for (const x of [-1.2, 1.2]) a.tube([[x, 0, 0.68], [x, 0, 2.6]], 0.025, IRON, 6);
    return a;
  },
  tunnel_mouth: () => {
    const a = new Carver(5132, 0.8);
    const arch = (radius: number, high: number, x: number) => Array.from({ length: 13 }, (_, i): Vec => [x, Math.cos((i / 12) * Math.PI) * radius, -1.3 + Math.sin((i / 12) * Math.PI) * high]);
    a.sheet([arch(2.3, 4.9, 0), arch(2.3, 4.9, 16)], [8, 0, 30], () => ({ color: 0x0b0b0b }), 60);
    a.sheet([arch(2.3, 4.9, 0), arch(4.2, 8, 0)], [40, 0, 0], (_, column) => ({ color: blend(STONE, STONE_DARK, (column % 2) * 0.4) }), 30);
    return a;
  },
} satisfies Recipes;

function hand(seed: number, long: number, thick: number, color: number = INK): Carver {
  const a = new Carver(seed, 0.05);
  a.plate([[-thick, -0.2], [thick, -0.2], [thick * 1.5, long * 0.55], [0, long], [-thick * 1.5, long * 0.55]], 0.012, [0, -0.01, 0], color, 0, { turn: [UP, 0, 0] });
  return a;
}
