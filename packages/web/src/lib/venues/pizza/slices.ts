import { Carver } from "../../world/carver.ts";
import { blend, LACQUER_CODE, PAINT_CODE, type Vec } from "../../world/sculptor.ts";
import { GLOSSY } from "../kitchen/ingredients.ts";

const TAU = Math.PI * 2;
const HALF = TAU / 16;
const RADIUS = 0.66;
const RIM = { at: 0.605, thick: 0.05 } as const;
const BASE = 0.03;
const TOP = BASE + 0.02;
const SALAMI = { meat: 0xb93a26, rim: 0x8a2418, fat: 0xe8a48c } as const;
const MUSHROOM = { flesh: 0xeadcc0, skin: 0xa9774c, gills: 0x8d6b4c } as const;
const OLIVE = 0x2d2a33;
const BASIL = { leaf: 0x3f8f34, light: 0x7dbb4f } as const;

const carve = (seed: number, draw: (a: Carver) => void) => (): Carver => {
  const a = new Carver(seed, 0.12);
  draw(a);
  return a;
};
const polar = (angle: number, away: number): [number, number] => [Math.sin(angle) * away, Math.cos(angle) * away];
const wedge = (reach: (angle: number) => number, sides = 8): [number, number][] => [[0, 0], ...Array.from({ length: sides + 1 }, (_, i) => polar(HALF - (i / sides) * HALF * 2, reach(HALF - (i / sides) * HALF * 2)))];
const wavy = (reach: number, by: number) => (angle: number): number => reach + by * Math.cos(angle * 16) + by * 0.6 * Math.cos(angle * 32 + 0.4);

export function salami(a: Carver, at: Vec, turn: Vec, size = 0.1): void {
  a.at(at, turn, () => {
    a.lathe([[size * 0.96, 0], [size, 0.009], [size * 0.93, 0.02], [size * 0.86, 0.017]], [0, 0, 0], SALAMI.rim, 18, { ...GLOSSY, isOpen: true });
    a.lathe([[size * 0.88, 0.017], [size * 0.5, 0.012], [0, 0.011]], [0, 0, 0], SALAMI.meat, 18, { ...GLOSSY, isOpen: true });
    for (let i = 0; i < 9; i += 1) {
      const [x, y] = polar(i * 2.4, size * 0.8 * Math.sqrt((i + 0.4) / 9));
      a.lathe([[0.004 + a.random() * 0.007, 0], [0, 0.003]], [x, y, 0.013], SALAMI.fat, 5, { ...GLOSSY, isOpen: true });
    }
  });
}

export function mushroom(a: Carver, at: Vec, turn: Vec, size = 0.09): void {
  const cap: [number, number][] = Array.from({ length: 9 }, (_, i) => [Math.cos((i / 8) * Math.PI) * size, 0.01 + Math.sin((i / 8) * Math.PI) * size * 0.72]);
  a.at(at, turn, () => {
    a.plate([...cap, [-size * 0.72, -size * 0.12], [-size * 0.27, -size * 0.04], [-size * 0.3, -size * 0.75], [size * 0.3, -size * 0.75], [size * 0.27, -size * 0.04], [size * 0.72, -size * 0.12]], 0.016, [0, 0, 0], MUSHROOM.flesh, 0.003, GLOSSY);
    a.tube(cap.map(([x, y]): Vec => [x, y, 0.009]), 0.0085, MUSHROOM.skin, 5, GLOSSY);
    for (const side of [-1, 1]) a.tube([[side * size * 0.76, 0, 0.017], [side * size * 0.5, size * 0.2, 0.018], [side * size * 0.12, size * 0.1, 0.017]], 0.0055, MUSHROOM.gills, 4);
  });
}

export const olive = (a: Carver, at: Vec, turn: Vec): void => a.at(at, turn, () => a.ring(0.03, 0.0165, [0, 0, 0.012], OLIVE, 12, 5));

export function basil(a: Carver, at: Vec, turn: Vec, size = 0.17): void {
  const rows = [0, 0.2, 0.45, 0.75, 1].map((t) => {
    const w = size * 0.47 * Math.sin(Math.PI * Math.min(0.97, t * 0.9 + 0.08)) ** 0.8;
    const up = 0.04 * Math.sin(t * Math.PI);
    return [-1, -0.55, 0, 0.55, 1].map((side): Vec => [side * w, t * size, up + 0.02 * Math.cos(side * 2.6) - 0.012 * side * side]);
  });
  a.at(at, turn, () => {
    a.sheet(rows, [0, size / 2, -1000], (_, column) => ({ color: blend(BASIL.leaf, BASIL.light, column === 1 || column === 2 ? 0.45 : 0), code: LACQUER_CODE }), 80);
    a.tube([[0, 0, 0.02], [0, size * 0.5, 0.058], [0, size * 0.96, 0.012]], 0.004, BASIL.light, 4, GLOSSY);
  });
}

export const mozzarella = (a: Carver, at: Vec, size: number): void => a.ball(size, at, 0xffffff, 2, { stretch: [1.15, 1, 0.42], rough: 0.12, paint: true });

export const SLICE = {
  crust_slice: carve(1601, (a) => {
    a.plate(wedge(() => RIM.at + 0.01), BASE, [0, 0, 0], 0xffffff, 0, { paint: true });
    const around = 10;
    const rows = Array.from({ length: 13 }, (_, i) => {
      const angle = -HALF + (i / 12) * HALF * 2;
      const thick = RIM.thick * (1 + 0.16 * Math.cos(angle * 24 + 0.8) + 0.1 * Math.cos(angle * 40));
      return Array.from({ length: around + 1 }, (_, k): Vec => {
        const lift = (k / around) * TAU;
        const [x, y] = polar(angle, RIM.at + Math.cos(lift) * thick * 1.05);
        return [x, y, Math.max(0, thick * 0.72 + Math.sin(lift) * thick)];
      });
    });
    const middle: Vec = [0, RIM.at, 0.035];
    a.sheet(rows, middle, (row, column) => ({ color: blend(0xffffff, 0xb0763c, (column < 5 ? 0.12 : 0) + 0.55 * a.random() ** 5 + (row % 5 === 2 && column === 2 ? 0.35 : 0)), code: PAINT_CODE }), 70);
  }),
  sauce_slice: carve(1602, (a) => {
    a.plate(wedge(wavy(0.545, 0.012)), 0.009, [0, 0, BASE], 0xc8391b, 0.002, GLOSSY);
    for (const [angle, away, size] of [[0.1, 0.5, 0.018], [-0.2, 0.36, 0.013], [0.22, 0.44, 0.011], [0, 0.24, 0.012]] as const) a.ball(size, [...polar(angle, away), BASE + 0.008], 0xdd5426, 1, { ...GLOSSY, stretch: [1.4, 1, 0.5] });
  }),
  cheese_slice: carve(1603, (a) => {
    for (const [angle, away, size] of [[0.02, 0.44, 0.1], [-0.25, 0.3, 0.062], [0.26, 0.32, 0.055], [0, 0.17, 0.05], [-0.3, 0.5, 0.045], [0.31, 0.49, 0.052]] as const) mozzarella(a, [...polar(angle, away), TOP - 0.008], size);
  }),
  salami_slice: carve(1604, (a) => {
    salami(a, [...polar(0.03, 0.43), TOP + 0.022], [0.1, -0.08, 0]);
    salami(a, [...polar(-0.16, 0.23), TOP + 0.018], [-0.06, 0.1, 1], 0.07);
  }),
  mushroom_slice: carve(1605, (a) => {
    mushroom(a, [...polar(0.24, 0.47), TOP + 0.036], [0.16, 0.1, 0.7], 0.08);
    mushroom(a, [...polar(-0.2, 0.33), TOP + 0.036], [-0.12, 0.14, 2.6], 0.07);
  }),
  olive_slice: carve(1606, (a) => {
    for (const [angle, away, lean] of [[-0.27, 0.5, 0.2], [0.05, 0.31, -0.25], [0.27, 0.36, 0.3], [0.13, 0.54, -0.1]] as const) olive(a, [...polar(angle, away), TOP + 0.03], [lean, lean * 0.7, 0]);
  }),
  basil_slice: carve(1607, (a) => {
    basil(a, [...polar(-0.12, 0.33), TOP + 0.045], [0, 0, 0.7], 0.19);
    basil(a, [...polar(0.02, 0.33), TOP + 0.045], [0, 0, -1.1], 0.13);
  }),
  dough_ball: carve(1608, (a) => a.ball(0.3, [0, 0, 0.17], 0xffffff, 3, { stretch: [1, 1, 0.66], rough: 0.05, paint: true })),
  thrown_dough: carve(1609, (a) => {
    const [rings, sides] = [6, 24];
    const face = (lift: number) => Array.from({ length: rings + 1 }, (_, ring) => Array.from({ length: sides + 1 }, (__, i): Vec => {
      const [angle, share] = [(i / sides) * TAU, ring / rings];
      const away = Math.max(0.001, share * RADIUS * (1 + 0.04 * Math.cos(angle * 3)));
      const thick = lift * (ring === rings ? 0 : 0.012 + 0.02 * share ** 6);
      return [Math.cos(angle) * away, Math.sin(angle) * away, thick - 0.2 * share ** 2.2 + 0.075 * share ** 3 * Math.cos(angle * 2) + 0.03 * share ** 4 * Math.sin(angle * 5)];
    }));
    for (const lift of [1, -1]) a.sheet(face(lift), [0, 0, lift * -1000], (ring) => ({ color: blend(0xffffff, 0xe4cfa8, ring < 3 ? 0.35 : 0), code: PAINT_CODE }), 80);
  }),
} as const;
