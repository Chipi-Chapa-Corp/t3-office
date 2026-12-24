import { BodyForm, oval } from "../bodyForm.ts";
import { Carver } from "../carver.ts";
import { LACQUER_CODE, type Vec } from "../sculptor.ts";
import { SIDES, TAU, UP } from "../shopJoinery.ts";
import { pedestal } from "./stands.ts";

const TOP = 0.7;
const [FUR, CREAM, DARK, NOSE, LINING, COIN, PLUSH, GILT] = [0xcc7c34, 0xf4e6cc, 0xa85f22, 0x231d1c, 0xe2b496, 0xdb9226, 0x5a3a78, 0xc98a2e] as const;

function cushion(a: Carver): void {
  const layers = [[0.8, 0], [1, 0.012], [1.03, 0.026], [0.96, 0.04], [0.6, 0.047]] as const;
  const outline = Array.from({ length: 28 }, (_, i): readonly [number, number] => {
    const angle = (i / 28) * TAU;
    const corner = 1 / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))) ** 0.55;
    return [Math.cos(angle) * 0.158 * corner, Math.sin(angle) * 0.145 * corner];
  });
  a.loft([...layers.map(([share, z]) => outline.map(([x, y]): Vec => [x * share, y * share, TOP + z])), [[0, 0, TOP + 0.045]]], [0, 0, TOP + 0.02], (row) => ({ color: row === 1 ? GILT : PLUSH }), 60);
  for (const x of SIDES) for (const y of SIDES) {
    a.ball(0.011, [x * 0.142, y * 0.13, TOP + 0.022], GILT, 1);
    a.lathe([[0.004, 0], [0.0095, -0.014], [0.008, -0.0145]], [x * 0.149, y * 0.1365, TOP + 0.018], GILT, 7, { isOpen: true });
  }
}

function shiba(a: Carver): void {
  const seat = TOP + 0.04;
  a.at([-0.035, 0.02, seat], [0, 0, 0.16], () => {
    const trunk = new BodyForm([
      [[0, 0.055, -0.004], 0, 0], [[0, 0.05, 0.006], 0.07, 0.055, 0.066], [[0, 0.042, 0.055], 0.08, 0.06, 0.074], [[0, 0.02, 0.115], 0.07, 0.054, 0.066],
      [[0, 0, 0.17], 0.059, 0.052, 0.054], [[0, -0.008, 0.215], 0.056, 0.052, 0.052], [[0, -0.01, 0.25], 0, 0],
    ]);
    const head = new BodyForm([
      [[0, 0.062, 0.268], 0, 0], [[0, 0.052, 0.27], 0.045, 0.043, 0.04], [[0, 0.012, 0.272], 0.079, 0.066, 0.06], [[0, -0.034, 0.262], 0.08, 0.06, 0.054],
      [[0, -0.066, 0.25], 0.057, 0.04, 0.04], [[0, -0.092, 0.24], 0.036, 0.0265, 0.031], [[0, -0.124, 0.235], 0.0285, 0.0205, 0.025], [[0, -0.139, 0.235], 0.016, 0.012, 0.014], [[0, -0.143, 0.235], 0, 0],
    ]);
    trunk.draw(a, 16, 2, (row, side) => ({ color: row > 2 && (side < 3 || side > 12) ? CREAM : FUR }));
    head.draw(a, 20, 2, (row, side) => ({ color: row > 8 && (row > 10 || side < 6 || side > 13) ? CREAM : row > 5 && (side < 4 || side > 15) ? CREAM : FUR }));
    a.ball(0.0145, [0, -0.1385, 0.2455], NOSE, 2, { stretch: [1.2, 0.85, 0.85], code: LACQUER_CODE });
    a.tube([[0, -0.1435, 0.236], [0, -0.142, 0.2255]], 0.0022, NOSE, 5);
    for (const side of SIDES) {
      a.tube([[0, -0.142, 0.2255], [side * 0.012, -0.136, 0.219], [side * 0.025, -0.1165, 0.2205], [side * 0.034, -0.095, 0.2305]], 0.0023, NOSE, 5);
      a.loft([
        [[side * 0.024, 0.004, 0.318], [side * 0.05, -0.016, 0.31], [side * 0.076, 0.004, 0.29], [side * 0.053, 0.026, 0.302]],
        [[side * 0.036, 0.003, 0.342], [side * 0.055, -0.01, 0.337], [side * 0.075, 0.003, 0.323], [side * 0.057, 0.02, 0.332]],
        [[side * 0.051, 0, 0.36], [side * 0.0595, -0.004, 0.358], [side * 0.068, 0, 0.351], [side * 0.06, 0.01, 0.355]],
        [[side * 0.0605, 0, 0.367]],
      ], [side * 0.055, 0.004, 0.335], () => ({ color: FUR }), 60);
      a.loft([
        [[side * 0.037, -0.0095, 0.32], [side * 0.052, -0.0195, 0.3165], [side * 0.067, -0.0085, 0.306]],
        [[side * 0.0445, -0.0067, 0.34], [side * 0.0555, -0.0125, 0.3375], [side * 0.0675, -0.0052, 0.328]],
        [[side * 0.0585, -0.005, 0.355]],
      ], [side * 0.055, 0.02, 0.335], () => ({ color: LINING }), 60);
      const facing = (around: number) => (side > 0 ? around : 1 - around);
      a.at(head.spot(3.72, facing(0.395)), [-0.42, 0, side * 0.42], () => {
        a.ball(0.0142, [0, 0, 0], NOSE, 2, { stretch: [1.15, 0.66, 0.8] });
        a.ball(0.0118, [0, -0.0035, 0.0002], 0xf7f4ee, 2, { stretch: [1.1, 0.6, 0.68] });
        a.ball(0.0076, [0.0036, -0.0078, 0.0006], 0x3a2116, 2, { stretch: [0.95, 0.5, 1], code: LACQUER_CODE });
        a.ball(0.0019, [0.0016, -0.0118, 0.0036], 0xffffff, 1);
      });
      a.ball(0.0088, head.spot(3.02, facing(0.425)), CREAM, 1, { stretch: [1.35, 0.7, 0.6], turn: [-0.5, side * 0.3, 0] });
      new BodyForm([[[side * 0.038, -0.02, 0.14], 0, 0], [[side * 0.04, -0.03, 0.125], 0.026, 0.03], [[side * 0.041, -0.045, 0.06], 0.02, 0.0215], [[side * 0.041, -0.049, 0.018], 0.0195, 0.021], [[side * 0.041, -0.06, 0.009], 0.0225, 0.0135, 0.034], [[side * 0.041, -0.062, -0.002], 0, 0]]).draw(a, 10, 2, (row) => ({ color: row > 3 ? CREAM : FUR }));
      new BodyForm([[[side * 0.05, 0.062, 0.082], 0, 0], [[side * 0.056, 0.05, 0.07], 0.029, 0.04], [[side * 0.063, 0.024, 0.036], 0.032, 0.046], [[side * 0.064, 0.0, 0.01], 0.024, 0.036], [[side * 0.064, -0.006, -0.002], 0, 0]]).draw(a, 10, 2, { color: FUR });
      a.ball(0.0185, [side * 0.067, -0.034, 0.0095], CREAM, 1, { stretch: [1, 1.5, 0.65] });
    }
    const curl = Array.from({ length: 8 }, (_, i): readonly [Vec, number, number] => {
      const turn = -0.9 + (i / 7) * 4.5;
      const reach = 0.047 - (i / 7) * 0.02;
      return [[0.006 + i * 0.0025, 0.098 + Math.cos(turn) * reach, 0.1 + Math.sin(turn) * reach], [0, 0.021, 0.026, 0.0275, 0.0265, 0.023, 0.0155, 0][i]!, [0, 0.021, 0.026, 0.0275, 0.0265, 0.023, 0.0155, 0][i]!];
    });
    new BodyForm(curl).draw(a, 10, 2, (row, side) => ({ color: row > 10 || (side > 1 && side < 4) ? CREAM : side > 6 ? DARK : FUR }));
  });
}

function crewmate(a: Carver): void {
  const [RED, SHADE, VISOR] = [0xc8202a, 0x8d1526, 0x8fd3e6] as const;
  a.at([0.135, -0.135, TOP], [0, 0, 0.35], () => {
    new BodyForm([[[0, 0, 0.022], 0, 0], [[0, 0, 0.026], 0.034, 0.028], [[0, 0, 0.05], 0.0385, 0.032], [[0, 0, 0.085], 0.0375, 0.031], [[0, 0, 0.113], 0.031, 0.0265], [[0, 0, 0.131], 0.018, 0.0155], [[0, 0, 0.1355], 0, 0]]).draw(a, 16, 2, { color: RED });
    new BodyForm([[[0, 0.034, 0.03], 0, 0], [[0, 0.034, 0.035], 0.024, 0.013], [[0, 0.036, 0.06], 0.0265, 0.0145], [[0, 0.034, 0.085], 0.024, 0.013], [[0, 0.034, 0.091], 0, 0]]).draw(a, 12, 1, { color: SHADE });
    a.ball(0.026, [0, -0.0225, 0.0895], 0x2a3038, 2, { stretch: [1.04, 0.55, 0.62] });
    a.ball(0.0225, [0, -0.0275, 0.0895], VISOR, 2, { stretch: [1.06, 0.55, 0.6], code: LACQUER_CODE });
    a.ball(0.0045, [-0.008, -0.0385, 0.0945], 0xffffff, 1, { stretch: [1.7, 0.4, 0.7] });
    for (const side of SIDES) a.lathe([[0.0125, 0], [0.0145, 0.0035], [0.0145, 0.03]], [side * 0.0185, 0, 0], RED, 12, { isOpen: true, smooth: 60, foot: SHADE });
  });
}

function coin(a: Carver, at: Vec, turn: Vec): void {
  a.at(at, turn, () => {
    a.lathe([[0.0385, 0], [0.041, 0.0018], [0.041, 0.0072], [0.0385, 0.009], [0.0345, 0.009], [0.0335, 0.0072], [0, 0.0072]], [0, 0, 0], COIN, 26, { smooth: 25, code: LACQUER_CODE });
    a.at([0, 0, 0.0078], [-UP, 0, 0], () => {
      a.write("D", 0.036, [0.002, 0, 0], 0xffc65c, [0, 0, 0], 0.0026);
      a.tube([[-0.016, 0, 0], [0.003, 0, 0]], 0.0024, 0xffc65c, 4);
    });
  });
}

function dogeShrine(): Carver {
  const a = new Carver(896, 0.14);
  pedestal(a, 0.25, TOP, 0x3f3354, 0x54436f);
  a.ring(0.251, 0.0052, [0, 0, TOP - 0.0155], GILT, 24, 5);
  cushion(a);
  shiba(a);
  crewmate(a);
  for (let i = 0; i < 3; i += 1) coin(a, [-0.168 + i * 0.004, -0.128 + (i % 2) * 0.006, TOP + i * 0.0092], [0, 0, i * 0.8]);
  coin(a, [-0.079, -0.183, TOP + 0.0395], [UP - 0.16, 0, 0]);
  return a;
}

export const SHIBA = { doge_shrine: dogeShrine } as const;
