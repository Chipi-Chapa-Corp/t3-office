import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";

const [TILE, TILE_DARK, GROUT, IRON, BRASS, STONE, STONE_DARK] = [0x9fa79a, 0x3f5a55, 0x2f3533, 0x23272d, 0xa8833f, 0x5c5a55, 0x33322f] as const;
const [BODY, BODY_DARK, LINE, ROOF, WHEEL] = [0x16302d, 0x0c1a1a, 0xb08a45, 0x1b1e20, 0x24262a] as const;
const [LAMP, WINDOW, EYE, ENAMEL, INK, RED] = [0xffc777, 0xffb45e, 0xfff2cf, 0xd8d0ba, 0x15171a, 0x8f2a24] as const;
const UP = Math.PI / 2;
const SIDES = [-1, 1] as const;
const LIT = { glow: true } as const;

export const STATION = { bay: 5, deep: 7, high: 6.4, edge: -3.5, rail: -1.05, track: -5.2 } as const;
export const COACH = { long: 13, wide: 3, high: 3.05, floor: 0 } as const;
export const GREAT_CLOCK = { radius: 1.25, hands: 13 } as const;

const PROFILE: readonly (readonly [number, number])[] = [[1.36, -0.55], [1.5, -0.3], [1.5, 1.95], [1.42, 2.35], [1.1, 2.75], [0.55, 2.98], [0, 3.05]];
const OUTLINE = [...PROFILE.map(([y, z]) => [-y, z] as const), ...PROFILE.slice(0, -1).toReversed().map(([y, z]) => [y, z] as const)];

function hull(a: Carver, from: number, to: number, taper: (x: number) => number, steps: number): void {
  const rows = Array.from({ length: steps + 1 }, (_, i) => {
    const x = from + ((to - from) * i) / steps;
    const slim = taper(x);
    return OUTLINE.map(([y, z]): Vec => [x, y * slim, z < 0 ? z : z * (0.35 + 0.65 * slim)]);
  });
  a.sheet(rows, [(from + to) / 2, 0, 1], (_, column) => ({ color: column >= 3 && column < OUTLINE.length - 4 ? ROOF : column === 0 || column === OUTLINE.length - 2 ? BODY_DARK : BODY }), 50);
}

function bogie(a: Carver, x: number): void {
  a.box([2.2, 1.9, 0.18], [x, 0, -0.62], INK, 0.03);
  for (const along of [-0.75, 0.75]) for (const y of SIDES) {
    a.cylinder(0.4, 0.1, [x + along, y * 0.78 + 0.05, -0.68], WHEEL, 0.02, 20, { turn: [UP, 0, 0] });
    a.cylinder(0.12, 0.13, [x + along, y * 0.78 + 0.065, -0.68], LINE, 0.01, 12, { turn: [UP, 0, 0] });
  }
}

function sideOf(a: Carver, y: number, draw: () => void): void {
  a.at([0, y * 1.505, 0], [0, 0, y > 0 ? Math.PI : 0], draw);
}

export const STATION_MODELS = {
  platform_bay: () => {
    const a = new Carver(5101, 0.5);
    a.box([STATION.bay, STATION.deep, 0.3], [0, 0, -0.15], STONE_DARK);
    for (let x = 0; x < 5; x += 1) for (let y = 0; y < 7; y += 1) a.box([0.975, 0.975, 0.03], [x - 2, y - 3, -0.012], blend(STONE, STONE_DARK, a.random() * 0.5), 0.006);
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
      a.box([0.485, 0.03, 0.285], [(column - 4.5) * 0.5, 0.045, 0.15 + row * 0.3], blend(isBand ? TILE_DARK : TILE, GROUT, a.random() * 0.3), 0.01);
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
    a.lathe([[0.3, 0], [0.26, 0.07], [0.09, 0.2], [0.04, 0.34]], [0, 0, 0.03], 0x2d4a45, 18, { isOpen: true, smooth: 60 });
    a.ball(0.1, [0, 0, 0.03], LAMP, 2, LIT);
    return a;
  },
  great_clock: () => {
    const a = new Carver(5108, 0.4);
    const { radius } = GREAT_CLOCK;
    for (const side of SIDES) {
      a.at([0, side * 0.16, 0], [0, 0, side > 0 ? Math.PI : 0], () => {
        a.lathe([[radius, 0], [radius, 0.015], [0, 0.015]], [0, 0, 0], ENAMEL, 40, { turn: [UP, 0, 0] });
        for (let i = 0; i < 60; i += 1) {
          const angle = (i / 60) * Math.PI * 2;
          const isHour = i % 5 === 0;
          a.box([isHour ? 0.05 : 0.016, 0.008, isHour ? 0.2 : 0.07], [Math.sin(angle) * (radius - (isHour ? 0.17 : 0.1)), -0.018, Math.cos(angle) * (radius - (isHour ? 0.17 : 0.1))], INK, 0, { turn: [0, angle, 0] });
        }
      });
    }
    a.ring(radius + 0.05, 0.11, [0, 0, 0], IRON, 40, 8, [UP, 0, 0]);
    a.ring(radius + 0.05, 0.035, [0, -0.13, 0], BRASS, 40, 6, [UP, 0, 0]);
    for (const x of [-0.7, 0.7]) a.tube([[x, 0, 1.1], [x, 0, 2.7]], 0.035, IRON, 7);
    a.cylinder(0.09, 0.44, [0, 0.22, 0], BRASS, 0.02, 14, { turn: [UP, 0, 0] });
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
    for (const y of SIDES) sideOf(a, y, () => {
      for (let i = 0; i < 7; i += 1) {
        const x = (i - 3) * 1.42;
        a.box([1.06, 0.03, 0.96], [x, -0.002, 1.27], LINE, 0.02);
        a.box([0.94, 0.03, 0.84], [x, -0.012, 1.27], WINDOW, 0, LIT);
        a.box([0.03, 0.02, 0.84], [x, -0.03, 1.27], BODY_DARK);
      }
      for (const z of [0.52, 2.0]) a.box([COACH.long - 0.4, 0.02, 0.035], [0, -0.004, z], LINE);
      for (const x of SIDES) {
        a.box([0.92, 0.04, 2.06], [x * (half - 0.78), 0, 0.82], BODY_DARK, 0.02);
        a.box([0.56, 0.02, 0.8], [x * (half - 0.78), -0.022, 1.25], WINDOW, 0, LIT);
        a.tube([[x * (half - 0.3), -0.05, 0.3], [x * (half - 0.3), -0.09, 0.4], [x * (half - 0.3), -0.09, 1.5], [x * (half - 0.3), -0.05, 1.6]], 0.016, BRASS, 6);
      }
    });
    for (const x of [-half + 2.3, half - 2.3]) bogie(a, x);
    for (const x of [-3.6, -1.2, 1.2, 3.6]) a.lathe([[0.2, 0], [0.2, 0.08], [0.1, 0.16], [0.13, 0.22], [0, 0.25]], [x, 0, 3.0], IRON, 12);
    a.box([5, 0.9, 0.34], [0, 0, -0.62], INK, 0.05);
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
    hull(a, -6.5, 8.55, nose, 22);
    for (const y of SIDES) {
      for (const [z, thick] of [[0.55, 0.05], [0.75, 0.03], [0.9, 0.03]] as const) a.tube(Array.from({ length: 16 }, (_, i): Vec => {
        const x = -6.4 + i * 0.985;
        return [x, y * 1.515 * nose(x), z];
      }), thick, LINE, 6);
      sideOf(a, y, () => {
        for (let i = 0; i < 3; i += 1) a.box([0.8, 0.03, 0.62], [y * -(i * 1 - 4.8), -0.01, 1.62], i === 0 ? 0x3b3f36 : INK, 0.02);
        for (let i = 0; i < 9; i += 1) a.box([0.09, 0.03, 0.8], [y * (i * 0.32 - 1.2), -0.006, 1.4], INK, 0.01);
      });
      for (const x of [-4.4, -2.5, -0.6, 1.3, 3.2]) {
        a.cylinder(0.62, 0.12, [x, y * 0.9 + 0.06, -0.46], WHEEL, 0.03, 26, { turn: [UP, 0, 0] });
        a.cylinder(0.15, 0.16, [x, y * 0.9 + 0.08, -0.46], LINE, 0.02, 12, { turn: [UP, 0, 0] });
      }
      a.box([7.8, 0.07, 0.13], [-0.6, y * 1.02, -0.62], 0x8d887c, 0.02);
    }
    a.cylinder(0.42, 0.34, [7.95, 0, 0.95], BRASS, 0.05, 26, { turn: [0, UP, 0] });
    a.cylinder(0.35, 0.04, [8.28, 0, 0.95], EYE, 0, 26, { turn: [0, UP, 0], ...LIT });
    for (let i = 0; i < 9; i += 1) a.box([0.07, 0.05, 0.9], [7.6 - Math.abs(i - 4) * 0.13, (i - 4) * 0.23, -0.6], IRON, 0.01, { turn: [0, -0.35, 0] });
    a.lathe([[0.34, 0], [0.3, 0.1], [0.27, 0.42], [0.36, 0.52]], [5.6, 0, 2.55], IRON, 18, { smooth: 40 });
    a.write("1", 0.42, [7.55, -0.98, 1.2], BRASS, [0, 0, 0.72], 0.03);
    a.write("1", 0.42, [7.55, 0.98, 1.2], BRASS, [0, 0, 0.72 + Math.PI], 0.03);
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
    a.write("LAST TRAIN", 0.24, [0, -0.11, 0.34], LAMP, [0, 0, 0], 0.017, LIT);
    a.write("TO  THE  TOWN  BELOW", 0.13, [0, -0.11, 0.02], ENAMEL, [0, 0, 0], 0.01);
    a.write("LEFT  YESTERDAY", 0.13, [-0.42, -0.11, -0.26], ENAMEL, [0, 0, 0], 0.01);
    a.write("NOW", 0.13, [1.15, -0.11, -0.26], 0xff7a4a, [0, 0, 0], 0.01, LIT);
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
