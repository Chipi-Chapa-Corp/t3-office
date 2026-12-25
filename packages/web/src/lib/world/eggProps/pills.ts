import { Carver } from "../carver.ts";
import { CHROME_CODE, LACQUER_CODE, type Vec } from "../sculptor.ts";
import { BRASS, LIT, SIDES, turned, UP } from "../shopJoinery.ts";
import { pedestal } from "./stands.ts";

const TOP = 0.82;
const [LEATHER, STITCH, SATIN, FOLD, SILVER, RED, BLUE, WATER] = [0x35231d, 0x9b7a4f, 0xd8d2c6, 0xb5ada0, 0xdfe5ea, 0xf01f2c, 0x1f6cff, 0x9fc9d6] as const;

function capsule(a: Carver, at: Vec, turn: number, color: number): void {
  const [radius, long] = [0.0185, 0.043];
  const dome = [0.35, 0.68, 0.9, 1].map((share, i) => [radius * share, [-0.0175, -0.0128, -0.0075, 0][i]!] as const);
  a.at(at, [0, UP, turn], () => {
    a.lathe([[0, -long], ...dome.map(([r, z]) => [r, z + 0.0185 - long] as const), [radius, 0.0005]], [0, 0, 0], color, 14, { smooth: 80, isOpen: true, ...LIT });
    a.lathe([[radius * 1.045, 0], ...dome.toReversed().map(([r, z]) => [r * 1.045, long - 0.0185 - z] as const), [0, long]], [0, 0, 0], color, 14, { smooth: 80, isOpen: true, ...LIT });
    a.tube([[-radius * 0.83, -radius * 0.5, -0.022], [-radius * 0.86, -radius * 0.52, 0.004]], 0.0022, 0xffffff, 5, LIT);
  });
}

function matrixPills(): Carver {
  const a = new Carver(891, 0.16);
  pedestal(a, 0.26, TOP, 0x2c2a2e, 0x3d2b26);
  a.ring(0.261, 0.0055, [0, 0, TOP - 0.0155], BRASS, 24, 5);
  a.at([0, 0.015, TOP], [0, 0, 0], () => {
    a.box([0.28, 0.168, 0.026], [0, 0, 0.013], LEATHER, 0.007);
    a.box([0.262, 0.15, 0.006], [0, 0, 0.0275], STITCH, 0.002);
    a.box([0.252, 0.14, 0.006], [0, 0, 0.0295], SATIN, 0.002);
    for (const side of SIDES) {
      a.lathe([[0.034, 0.002], [0.032, 0.007], [0.024, 0.0058], [0, 0.003]], [side * 0.062, 0, 0.031], FOLD, 16, { stretch: [1.55, 1.05, 1], turn: [0, 0, side * -0.3], isOpen: true, smooth: 70 });
      a.box([0.016, 0.006, 0.012], [side * 0.085, -0.0855, 0.017], BRASS, 0.002);
    }
    capsule(a, [-0.062, -0.002, 0.0525], -0.3, RED);
    capsule(a, [0.062, -0.002, 0.0525], 0.3, BLUE);
    a.at([0, 0.09, 0.0265], [-0.3, 0, 0], () => {
      a.box([0.28, 0.02, 0.166], [0, 0, 0.083], LEATHER, 0.007);
      a.box([0.258, 0.005, 0.144], [0, -0.0105, 0.083], STITCH, 0.002);
      a.box([0.248, 0.005, 0.134], [0, -0.012, 0.083], SILVER, 0.002, { code: CHROME_CODE });
    });
    for (const x of [-0.085, 0, 0.085]) a.cylinder(0.0055, 0.034, [x - 0.017, 0.0885, 0.0245], BRASS, 0.001, 8, { turn: [0, UP, 0] });
  });
  a.at([0.165, -0.13, TOP], [0, 0, 0], () => {
    turned(a, [[0.024, 0], [0.0265, 0.004], [0.03, 0.088], [0.0285, 0.089], [0.0255, 0.062]], [0, 0, 0], 0xcfe3ea, 16, { smooth: 35, code: LACQUER_CODE });
    turned(a, [[0.027, 0.0605], [0, 0.0605]], [0, 0, 0], WATER, 16, { code: LACQUER_CODE });
  });
  a.at([-0.13, -0.155, TOP + 0.0225], [0.42, 0, 0.3], () => {
    for (const side of SIDES) {
      a.lathe([[0.0215, 0], [0.0195, 0.0025], [0, 0.0035]], [side * 0.0265, 0.002, 0], 0x15171c, 16, { turn: [UP, 0, 0], isOpen: true, smooth: 60, code: LACQUER_CODE });
      a.ring(0.0215, 0.0016, [side * 0.0265, 0.001, 0], SILVER, 16, 4, [UP, 0, 0]);
    }
    a.tube([[-0.007, 0, 0.009], [-0.003, -0.0015, 0.0155], [0.003, -0.0015, 0.0155], [0.007, 0, 0.009]], 0.0016, SILVER, 5);
  });
  return a;
}

export const PILLS = { matrix_pills: matrixPills } as const;
