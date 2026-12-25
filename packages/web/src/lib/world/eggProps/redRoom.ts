import { blade, BodyForm, oval } from "../bodyForm.ts";
import { Carver } from "../carver.ts";
import { blend, LACQUER_CODE, type Vec } from "../sculptor.ts";
import { BRASS, SIDES, TAU, turned, UP, WALNUT, WHITE } from "../shopJoinery.ts";
import { circle, pedestal } from "./stands.ts";

const [IVORY, JET, VELVET, WINE, CHERRY, JUICE, PASTRY, TOASTED, COFFEE, CHINA] = [0xeee6d4, 0x1b181a, 0xa51522, 0x6e0c17, 0xc4142a, 0x8a0d20, 0xe2ae66, 0xc58440, 0x2a160c, 0xf6f2ea] as const;

function floor(a: Carver): void {
  a.box([0.74, 0.56, 0.03], [0, 0, 0.015], IVORY, 0.006);
  const [teeth, reach, band] = [8, 0.072, 0.056];
  for (let row = 0; row < 4; row += 1) {
    const from = -0.262 + row * band * 2;
    const line = (y: number) => Array.from({ length: teeth + 1 }, (_, i): Vec => [-0.352 + (i / teeth) * 0.704, y + (i % 2 ? reach : 0), 0.0315]);
    a.sheet([line(from), line(from + band)], [0, 0, 0], () => ({ color: JET, code: LACQUER_CODE }));
  }
}

function curtain(a: Carver): void {
  const [folds, top] = [13, 1.86];
  const columns = folds * 4;
  const swell = Array.from({ length: folds + 1 }, () => 0.8 + a.random() * 0.4);
  const row = (z: number, gather: number): Vec[] => Array.from({ length: columns + 1 }, (_, i) => {
    const share = i / columns;
    const wave = Math.cos(share * folds * TAU) * 0.024 * swell[Math.floor(share * folds)]! * gather;
    const wing = Math.max(0, Math.abs(share - 0.5) - 0.38) ** 1.5 * 1.6;
    return [(share - 0.5) * 0.7 + Math.sin(share * folds * TAU * 0.5 + z * 2) * 0.004, 0.226 - wing + wave, z];
  });
  a.sheet([row(0.032, 1.15), row(0.5, 1), row(1.15, 0.92), row(top - 0.09, 0.62), row(top, 0.5)], [0, 2, 1], (level, column) => ({ color: level === 3 ? WINE : blend(VELVET, WINE, [0.05, 0.75, 0.6, 0][column % 4]!) }), 70);
  a.tube([[-0.365, 0.226, top + 0.014], [0.365, 0.226, top + 0.014]], 0.0115, BRASS, 8);
  for (const side of SIDES) {
    a.ball(0.021, [side * 0.372, 0.226, top + 0.014], BRASS, 2);
    turned(a, [[0.026, 0.03], [0.026, 0.038], [0.011, 0.048], [0.0085, 0.08], [0.0085, top + 0.006]], [side * 0.352, 0.252, 0], BRASS, 8);
    a.tube([[side * 0.352, 0.252, top], [side * 0.352, 0.226, top + 0.012]], 0.0075, BRASS, 6);
  }
}

function cup(a: Carver, at: Vec): void {
  a.at(at, [0, 0, -0.5], () => {
    turned(a, [[0.03, 0], [0.034, 0.003], [0.058, 0.009], [0.061, 0.0125], [0.056, 0.0125], [0.032, 0.0075], [0, 0.0075]], [0, 0, 0], CHINA, 18, { smooth: 50, code: LACQUER_CODE });
    turned(a, [[0.019, 0.007], [0.02, 0.011], [0.031, 0.026], [0.0365, 0.046], [0.038, 0.062], [0.0355, 0.0625], [0.0335, 0.052]], [0, 0, 0], CHINA, 18, { smooth: 50, code: LACQUER_CODE });
    turned(a, [[0.0345, 0.0535], [0, 0.0535]], [0, 0, 0], COFFEE, 18, { code: LACQUER_CODE });
    a.tube([[0.0345, 0, 0.0535], [0.054, 0, 0.0545], [0.059, 0, 0.041], [0.047, 0, 0.026], [0.031, 0, 0.0265]], 0.0042, CHINA, 6, { code: LACQUER_CODE });
    a.tube([[-0.015, -0.05, 0.0155], [0.02, -0.046, 0.0155], [0.046, -0.028, 0.0155]], 0.0022, BRASS, 5);
    a.ball(0.0075, [-0.02, -0.05, 0.0155], BRASS, 1, { stretch: [1.35, 0.9, 0.35] });
  });
}

function pie(a: Carver, at: Vec): void {
  const [long, half, tall] = [0.118, 0.37, 0.036];
  const spot = (reach: number, share: number, z: number): Vec => [Math.sin(share * half) * reach, 0.06 - Math.cos(share * half) * reach, z];
  a.at(at, [0, 0, 2.35], () => {
    turned(a, [[0.045, 0], [0.05, 0.003], [0.083, 0.01], [0.086, 0.0135], [0.08, 0.0135], [0.05, 0.0065], [0, 0.0065]], [0, 0, 0], CHINA, 20, { smooth: 50, code: LACQUER_CODE });
    a.at([0, 0, 0.0065], [0, 0, 0], () => {
      const outline = (z: number, inset: number): Vec[] => [spot(0.004 + inset, 0, z), ...[-1, -0.5, 0, 0.5, 1].map((share) => spot(long - inset, share * (1 - inset * 6), z))];
      a.loft([outline(0, 0), outline(0.006, 0), outline(0.0065, 0.003), outline(tall - 0.007, 0.003), outline(tall - 0.0065, 0), outline(tall - 0.003, 0), [spot(0.07, 0, tall - 0.0025)]], spot(0.07, 0, tall / 2), (row) => ({ color: row === 0 ? TOASTED : row < 4 ? JUICE : PASTRY, code: row > 0 && row < 4 ? LACQUER_CODE : 240 }), 30);
      for (const share of [-1, 1]) for (let i = 0; i < 5; i += 1) a.ball(0.0078 + a.random() * 0.0016, spot(0.03 + i * 0.0185, share * (0.93 - (i === 0 ? 0.12 : 0)), 0.0125 + (i % 2) * 0.0085), CHERRY, 1, { code: LACQUER_CODE });
      for (const [from, to] of [[[0.035, -0.8], [0.1, 0.75]], [[0.062, -0.92], [0.108, -0.05]], [[0.035, 0.8], [0.1, -0.75]], [[0.062, 0.92], [0.108, 0.05]]] as const) a.tube([spot(from[0], from[1], tall), spot((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, tall + 0.0018), spot(to[0], to[1], tall)], 0.0042, TOASTED, 5);
      a.tube(Array.from({ length: 9 }, (_, i) => spot(long + (i % 2 ? 0.002 : -0.001), (i / 8) * 2 - 1, tall + 0.001)), 0.0085, PASTRY, 7);
    });
  });
}

function shrine(): Carver {
  const a = new Carver(893, 0.22);
  floor(a);
  curtain(a);
  a.at([0, -0.07, 0.03], [0, 0, 0], () => {
    pedestal(a, 0.205, 0.68, JET, 0x2a2325);
    a.ring(0.206, 0.0045, [0, 0, 0.6645], BRASS, 24, 4);
    pie(a, [-0.075, 0.025, 0.68]);
    cup(a, [0.095, -0.05, 0.68]);
  });
  return a;
}

const [BARK, RIDGE, HEART, PITH, MOSS, SPECTACLES, TARTAN, CORD] = [0x5b402a, 0x755639, 0xd9b27a, 0xb98747, 0x55702f, 0xc22f2b, 0x2d5a3c, 0xd8c79c] as const;

function log(): Carver {
  const a = new Carver(903, 0.14);
  pedestal(a, 0.25, 0.74, WALNUT, 0x5a3b29);
  const cushion = [[-0.236, 0], [-0.2, 0.02], [-0.1, 0.03], [0, 0.026], [0.1, 0.03], [0.2, 0.02], [0.236, 0]] as const;
  a.loft(
    cushion.map(([x, tall], i) => (i === 0 || i === 6 ? [[x, 0, 0.757]] : circle(16, 1, (angle) => [x, Math.sign(Math.cos(angle)) * Math.abs(Math.cos(angle)) ** 0.6 * (0.125 - (i === 3 ? 0.006 : 0)), 0.76 + Math.sin(angle) * tall * (Math.sin(angle) < 0 ? 0.66 : 0.9)]))),
    [0, 0, 0.76],
    (row, side) => ({ color: side % 4 === 1 ? 0xa83232 : row % 2 ? 0x24462f : TARTAN }),
  );
  for (const x of SIDES) a.ball(0.0115, [x * 0.236, 0, 0.757], CORD, 1);
  a.at([0, 0.012, 0.876], [0, 0.03, 0.12], () => {
    const sides = 22;
    const ridges = Array.from({ length: sides }, (_, i) => (i % 2 ? 1.045 : 0.955) + (a.random() - 0.5) * 0.05);
    const lengths = [-0.21, -0.2, -0.13, -0.05, 0.04, 0.12, 0.2, 0.21];
    const trunk = (x: number, share: number, wander: number): Vec[] => circle(sides, 1, (angle) => {
      const side = Math.round((angle / TAU) * sides);
      const reach = 0.096 * share * (1 + (ridges[(side + (wander > 2 ? 1 : 0)) % sides]! - 1) * 1.1) * (1 + Math.sin(angle * 2 + 1) * 0.03);
      return [x + Math.sin(side * 2.1 + wander) * 0.004, Math.cos(angle) * reach, Math.sin(angle) * reach];
    });
    a.loft(lengths.map((x, i) => trunk(x, i === 0 || i === 7 ? 0.965 : 1 + (a.random() - 0.5) * 0.05, i)), [0, 0, 0], (row, side) => ({ color: side % 2 ? ((side * 5 + row) % 9 === 0 ? 0x68492f : RIDGE) : BARK }), 24);
    for (const side of SIDES) {
      a.at([side * 0.2085, 0, 0], [0, side * UP, 0], () => {
        for (const [i, radius] of [0.0895, 0.072, 0.055, 0.037, 0.02].entries()) a.lathe([[radius, 0.001 + i * 0.0012], [radius * 0.985, 0.0022 + i * 0.0012], [0, 0.0022 + i * 0.0012]], [i * 0.0012, i * -0.0015, 0], i % 2 ? PITH : HEART, 18, { isOpen: true, smooth: 25, stretch: [1, 0.97 + i * 0.01, 1] });
        a.tube([[0.004, -0.004, 0.0082], [0.04, 0.02, 0.0062], [0.078, 0.034, 0.0035]], 0.0014, 0x6b4a28, 4);
      });
    }
    new BodyForm([[[0.09, 0.02, 0.07], 0, 0], [[0.093, 0.02, 0.085], 0.031, 0.031], [[0.103, 0.018, 0.12], 0.0235, 0.0235], [[0.112, 0.016, 0.146], 0.0215, 0.0215], [[0.1125, 0.016, 0.148], 0, 0]], [0, 1, 0]).draw(a, 9, 1, (row) => ({ color: row === 3 ? HEART : row % 2 ? RIDGE : BARK }), 40);
    const bark = new BodyForm([[[-0.21, 0, 0], 0.099, 0.099], [[0, 0, 0], 0.099, 0.099], [[0.21, 0, 0], 0.099, 0.099]], [0, 1, 0]);
    for (const [along, around, long, wide] of [[0.42, 0.55, 0.3, 0.09], [0.66, 0.63, 0.16, 0.06], [1.72, 0.4, 0.17, 0.07]] as const) bark.pad(a, along, around, oval(11, long, wide, (turn) => 1 + 0.22 * Math.sin(turn * 3 + along * 9)), 0.011, { color: MOSS }, 0.006, [0.4, 0.75]);
    for (let i = 0; i < 3; i += 1) a.lathe([[0.019 - i * 0.004, 0], [0.021 - i * 0.004, 0.0045], [0.012 - i * 0.002, 0.009], [0, 0.0095]], bark.spot(1.36 + i * 0.09, 0.32 - i * 0.045, -0.004), 0xd8a35c, 10, { isOpen: true, smooth: 60, foot: 0xf0dcb4 });
    for (const [x, sign] of [[-0.045, -1], [0.045, 1]] as const) {
      a.at([x - 0.012, -0.1125, 0.018], [-0.12, 0, 0], () => {
        a.tube(circle(18, 1, (angle) => [Math.cos(angle) * 0.0385 + sign * 0.002 * Math.sin(angle), 0, Math.sin(angle) * 0.0335 - 0.0015 * Math.cos(angle * 2)]), 0.0048, SPECTACLES, 6, { isClosed: true, code: LACQUER_CODE });
        a.tube([[sign * 0.038, 0, 0.014], [sign * 0.047, 0.004, 0.018], [sign * 0.052, 0.028, 0.02], [sign * 0.052, 0.052, 0.021]], 0.0036, SPECTACLES, 5, { code: LACQUER_CODE });
      });
    }
    a.tube([[-0.0205, -0.1135, 0.021], [-0.012, -0.115, 0.0265], [-0.0035, -0.1135, 0.021]], 0.0042, SPECTACLES, 6, { code: LACQUER_CODE });
  });
  blade(a, [[[-0.13, -0.165, 0.7435], 0], [[-0.11, -0.172, 0.7445], 0.01], [[-0.08, -0.176, 0.7455], 0.012], [[-0.05, -0.172, 0.7435], 0]], [0, 1, 0], [0, 0, 1], 0.003, { color: 0x4d7a3a });
  for (let i = 0; i < 3; i += 1) a.ball(0.0085, [0.09 + i * 0.022, -0.16 - (i % 2) * 0.014, 0.747], WHITE, 1, { stretch: [1, 1, 0.8], foot: 0xb7ada0 });
  return a;
}

export const RED_ROOM = { twin_peaks_shrine: shrine, twin_peaks_log: log } as const;
