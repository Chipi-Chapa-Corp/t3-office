import { Carver } from "./carver.ts";
import { PAINT } from "./paints.ts";

const { plaster, amber, glass, glassFoot, cream, orange, teal, slate, ink } = PAINT;
const UP = Math.PI / 2;
const SIDES = [-1, 1] as const;
const HEADLIGHT = 0xfff3c4;
const TAILLIGHT = 0xff5a4a;

export function wheel(a: Carver, x: number, y: number, r = 0.3): void {
  a.cylinder(r, 0.2, [x, y - 0.1, r], ink, 0.03, 12, { turn: [-UP, 0, 0] });
  a.cylinder(r * 0.55, 0.22, [x, y - 0.11, r], cream, 0, 8, { turn: [-UP, 0, 0] });
}

interface CarShape {
  readonly length: number;
  readonly width: number;
  readonly cab: number;
  readonly cabAt: number;
  readonly cabHeight: number;
}

const SHAPES = {
  car_hatch: { length: 2.9, width: 1.42, cab: 1.62, cabAt: 0.2, cabHeight: 0.56 },
  car_wagon: { length: 3.3, width: 1.46, cab: 1.98, cabAt: 0.3, cabHeight: 0.56 },
  car_taxi: { length: 3.3, width: 1.46, cab: 1.98, cabAt: 0.1, cabHeight: 0.56 },
  car_van: { length: 3.5, width: 1.55, cab: 3.01, cabAt: 0.22, cabHeight: 0.95 },
} as const satisfies Record<string, CarShape>;

export type CarName = keyof typeof SHAPES;
export const CARS = Object.keys(SHAPES) as CarName[];

export function carveCar(name: CarName): Carver {
  const a = new Carver(31, 0.6);
  const { length, width, cab, cabAt, cabHeight } = SHAPES[name];
  const isTaxi = name === "car_taxi";
  const isVan = name === "car_van";
  const color = isTaxi ? amber : plaster;
  const body = isTaxi ? {} : { paint: true };
  a.at([0, 0, 0], [0, 0, UP], () => {
    a.box([length, width, 0.5], [0, 0, 0.56], color, 0.13, body);
    a.box([cab, width * 0.9, cabHeight], [cabAt, 0, 0.78 + cabHeight / 2], glass, 0.12, { taper: isVan ? 0.95 : 0.84, foot: glassFoot });
    const hasCreamRoof = name === "car_wagon";
    a.box([cab * 0.82, width * 0.79, 0.09], [cabAt, 0, 0.78 + cabHeight], hasCreamRoof ? cream : color, 0.04, hasCreamRoof ? {} : body);
    for (const x of [-cab * 0.42, 0.06, cab * 0.43]) a.box([0.09, width * 0.92, cabHeight], [cabAt + x * 0.92, 0, 0.78 + cabHeight / 2], color, 0, { ...body, taper: isVan ? 0.95 : 0.86 });
    for (const x of [-length * 0.31, length * 0.31]) for (const s of SIDES) wheel(a, x, s * (width / 2 - 0.04));
    for (const s of SIDES) {
      a.box([0.1, width * 0.94, 0.16], [(s * length) / 2, 0, 0.42], cream, 0.03);
      a.ball(0.12, [-length / 2 - 0.01, s * 0.48, 0.62], HEADLIGHT, 1, { stretch: [0.5, 1, 1], glow: true });
      a.box([0.05, 0.2, 0.12], [length / 2 + 0.01, s * 0.48, 0.62], TAILLIGHT, 0, { glow: true });
    }
    if (isVan) {
      a.box([cab * 0.66, width * 0.96, 0.98], [cabAt + 0.36, 0, 1.24], cream, 0.08);
      a.box([cab * 0.67, width * 0.97, 0.16], [cabAt + 0.36, 0, 1.2], orange);
    }
    if (isTaxi) {
      a.box([0.24, 0.5, 0.18], [cabAt, 0, 1.48], 0xfff0b8, 0.03, { glow: true });
      for (let k = 0; k < 10; k += 1) a.box([0.14, width + 0.02, 0.09], [-length * 0.36 + k * 0.26, 0, 0.62 + 0.09 * (k % 2)], ink);
    }
    if (hasCreamRoof) {
      for (const s of SIDES) a.box([cab * 0.8, 0.05, 0.05], [cabAt, s * 0.4, 1.44], ink);
      a.box([1.7, 0.42, 0.1], [cabAt, -0.12, 1.54], teal, 0.05);
      a.box([0.7, 0.5, 0.3], [cabAt + 0.2, 0.32, 1.62], orange, 0.05);
    }
  });
  return a;
}

export function carveTram(): Carver {
  const a = new Carver(35, 0.8);
  a.at([0, 0, 0], [0, 0, UP], () => {
    for (const k of SIDES) {
      a.at([k * 3.05, 0, 0], [0, 0, 0], () => {
        a.box([5.7, 1.9, 0.9], [0, 0, 0.75], orange, 0.12);
        a.box([5.6, 1.84, 0.95], [0, 0, 1.6], glass, 0.1, { foot: glassFoot });
        a.box([5.7, 1.9, 0.34], [0, 0, 2.2], cream, 0.12);
        a.box([5.72, 1.92, 0.14], [0, 0, 1.17], cream);
        for (let i = 0; i < 7; i += 1) a.box([0.1, 1.9, 0.9], [-2.7 + i * 0.9, 0, 1.6], cream);
        for (const x of [-1.8, 1.8]) for (const y of [-0.8, 0.8]) wheel(a, x, y, 0.32);
        a.box([1.6, 0.9, 0.24], [0, 0, 2.48], slate, 0.05);
      });
    }
    a.box([0.5, 1.6, 1.6], [0, 0, 1.3], ink);
    for (const s of SIDES) for (const y of [-0.55, 0.55]) a.ball(0.14, [s * 5.92, y, 0.8], s < 0 ? HEADLIGHT : TAILLIGHT, 1, { stretch: [0.4, 1, 1], glow: true });
    a.box([0.04, 1.1, 0.42], [-5.92, 0, 2.18], 0xffc860, 0, { glow: true });
    a.box([0.05, 0.05, 1], [3, 0, 3], ink, 0, { turn: [0, 0.7, 0] });
    a.box([0.06, 1.3, 0.05], [3.35, 0, 3.4], ink);
  });
  return a;
}
