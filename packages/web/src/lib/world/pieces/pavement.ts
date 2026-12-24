import type { Carver } from "../carver.ts";
import { PAINT } from "../paints.ts";
import { blend, PAINT_CODE, type Vec } from "../sculptor.ts";
import { BRASS, IRON, SIDES, STEEL, TAU, UP } from "../shopJoinery.ts";
import { arc, curved, GLOSSY, INK, PAPER, POLISHED, screw, wrap } from "./fittings.ts";

const { cream, navy, ink, oak, walnut, white, warm } = PAINT;

function castEnd(a: Carver, x: number): void {
  const iron = (path: readonly (readonly [y: number, z: number])[], radius: number) => a.tube(curved(path.map(([y, z]): Vec => [x, y, z]), 4), radius, navy, 8, GLOSSY);
  iron([[-0.27, 0.012], [-0.235, 0.06], [-0.205, 0.2], [-0.235, 0.33], [-0.262, 0.41]], 0.02);
  iron([[0.31, 0.012], [0.255, 0.08], [0.185, 0.25], [0.218, 0.42], [0.268, 0.62], [0.35, 1.05], [0.375, 1.085], [0.4, 1.07], [0.39, 1.045]], 0.02);
  iron([[-0.275, 0.408], [-0.03, 0.398], [0.215, 0.408]], 0.0175);
  iron([[-0.205, 0.2], [-0.12, 0.29], [-0.01, 0.315], [0.1, 0.3], [0.185, 0.25]], 0.013);
  a.ring(0.036, 0.009, [x, -0.01, 0.355], navy, 14, 6, [0, UP, 0]);
  for (const y of [-0.27, 0.31]) a.lathe([[0.04, 0], [0.04, 0.01], [0.026, 0.018], [0.02, 0.04]], [x, y, 0], navy, 14, { ...GLOSSY, isOpen: true, smooth: 40 });
}

export function parkBench(a: Carver): void {
  const slat = (size: Vec, at: Vec, turn: Vec, k: number) => a.box(size, at, k === 3 ? blend(oak, PAPER, 0.32) : blend(oak, walnut, a.random() * 0.3), 0.009, { turn });
  for (let k = 0; k < 5; k += 1) {
    const [y, z] = [-0.232 + k * 0.103, 0.585 + k * 0.094];
    const lean = 0.249 + (z - 0.62) * 0.176;
    slat([1.7, 0.088, 0.036], [0, y, 0.457], [0, 0, 0], k);
    slat([1.7, 0.03, 0.078], [0, lean, z], [-0.17, 0, 0], k + 5);
    for (const s of SIDES) {
      a.ball(0.0095, [s * 0.7, y, 0.4745], STEEL, 1, { ...POLISHED, stretch: [1, 1, 0.4] });
      a.ball(0.0095, [s * 0.7, lean - 0.0145, z], STEEL, 1, { ...POLISHED, stretch: [1, 0.4, 1] });
    }
  }
  for (const s of SIDES) castEnd(a, s * 0.7);
  a.tube([[-0.7, 0.18, 0.24], [0.7, 0.18, 0.24]], 0.011, navy, 7, GLOSSY);
  a.box([0.045, 0.45, 0.012], [0, -0.025, 0.4335], navy, 0.003, GLOSSY);
  a.at([0, 0.2985, 0.961], [-0.17, 0, 0], () => {
    a.box([0.2, 0.005, 0.044], [0, -0.0165, 0], BRASS, 0.002, POLISHED);
    a.print("FOR TIRED FEET", 0.013, [0, -0.0195, 0], INK, [0, 0, 0], 0.0011);
    for (const s of SIDES) screw(a, [s * 0.091, -0.0185, 0]);
  });
}

export function litterBin(a: Carver): void {
  a.lathe([[0.188, 0.1], [0.19, 0.12], [0.19, 0.8], [0.196, 0.812], [0.186, 0.818], [0.178, 0.806], [0.178, 0.62], [0, 0.62]], [0, 0, 0], ink, 24, { ...GLOSSY, isOpen: true, smooth: 40 });
  a.lathe([[0.2, 0], [0.2, 0.012], [0.12, 0.022], [0.1, 0.05], [0.15, 0.1], [0.19, 0.11]], [0, 0, 0], ink, 20, { ...GLOSSY, isOpen: true, smooth: 40 });
  for (let i = 0; i < 14; i += 1) {
    const turn = (i / 14) * TAU;
    const [x, y] = [Math.cos(turn), Math.sin(turn)];
    a.box([0.026, 0.078, 0.66], [x * 0.215, y * 0.215, 0.44], blend(oak, walnut, a.random() * 0.35), 0.007, { turn: [0, 0, turn] });
    for (const z of [0.24, 0.65]) a.ball(0.0075, [x * 0.233, y * 0.233, z], STEEL, 1, { ...POLISHED, turn: [0, 0, turn], stretch: [0.5, 1, 1] });
  }
  for (const z of [0.24, 0.65]) wrap(a, arc(0.2325, 0, TAU, 14), z - 0.016, z + 0.016, navy, GLOSSY);
  a.ring(0.215, 0.018, [0, 0, 0.822], navy, 28, 9);
  a.box([0.17, 0.008, 0.075], [0, -0.238, 0.46], navy, 0.003, GLOSSY);
  a.print("LITTER", 0.034, [0, -0.2425, 0.46], cream, [0, 0, 0], 0.0026);
  for (const s of SIDES) screw(a, [s * 0.074, -0.242, 0.46], [UP, 0, 0], STEEL);
  a.lathe([[0.03, 0], [0.041, 0.1], [0.043, 0.103], [0.038, 0.103], [0.035, 0.09]], [0.06, -0.05, 0.64], PAPER, 14, { turn: [0.5, 0.3, 0], smooth: 40 });
  a.ball(0.062, [-0.06, 0.03, 0.68], cream, 2, { rough: 0.35 });
  a.box([0.15, 0.1, 0.006], [-0.02, -0.09, 0.66], blend(cream, IRON, 0.12), 0, { turn: [0.5, 0.2, 0.7] });
}

const RIBS = 8;
const SLOPE = [[0.03, 2.62], [0.36, 2.56], [0.72, 2.47], [1.08, 2.345], [1.42, 2.2]] as const;
const FOLDS = 6;
const LINEN = { color: white, code: PAINT_CODE };

const spoke = (turn: number, r: number, z: number): Vec => [Math.cos(turn * TAU) * r, Math.sin(turn * TAU) * r, z];

function gore(a: Carver, i: number): void {
  const across = (r: number, z: number, sag: number) => Array.from({ length: FOLDS + 1 }, (_, k): Vec => {
    const [from, to] = [spoke(i / RIBS, r, z), spoke((i + 1) / RIBS, r, z)];
    const share = k / FOLDS;
    return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share, z - Math.sin(share * UP * 2) * sag];
  });
  a.sheet(SLOPE.map(([r, z]) => across(r, z, r * 0.024)), [0, 0, 1.2], () => LINEN, 80);
  const [top, hem] = [across(1.42, 2.2, 0.034), across(1.437, 2.07, 0)].map((row, isHem) => row.map(([x, y, z], k): Vec => [x, y, isHem ? z - Math.abs(Math.sin((k / FOLDS) * UP * 6)) * 0.022 : z])) as [Vec[], Vec[]];
  a.sheet([top, hem], [0, 0, 2.1], () => LINEN, 80);
  a.tube(hem, 0.0055, cream, 5);
}

export function parasol(a: Carver): void {
  a.lathe([[0.27, 0], [0.272, 0.01], [0.268, 0.05], [0.25, 0.064], [0.09, 0.076], [0.06, 0.082]], [0, 0, 0], ink, 28, { ...GLOSSY, isOpen: true, smooth: 40 });
  a.lathe([[0.046, 0.075], [0.046, 0.29], [0.041, 0.296], [0.028, 0.297]], [0, 0, 0], ink, 16, { ...GLOSSY, isOpen: true, smooth: 40 });
  a.cylinder(0.007, 0.05, [0.04, 0, 0.23], STEEL, 0.001, 8, { ...POLISHED, turn: [0, UP, 0] });
  a.box([0.012, 0.05, 0.016], [0.092, 0, 0.23], STEEL, 0.005, POLISHED);
  a.cylinder(0.026, 2.36, [0, 0, 0.29], oak, 0, 14);
  a.lathe([[0.027, 1.24], [0.031, 1.245], [0.031, 1.355], [0.027, 1.36]], [0, 0, 0], BRASS, 14, { ...POLISHED, isOpen: true });
  a.lathe([[0.027, 2.24], [0.045, 2.25], [0.048, 2.28], [0.045, 2.31], [0.027, 2.32]], [0, 0, 0], walnut, 14, { ...GLOSSY, isOpen: true, smooth: 40 });
  a.lathe([[0.05, 2.615], [0.056, 2.628], [0.034, 2.645], [0.03, 2.662], [0.046, 2.684], [0.042, 2.71], [0.018, 2.727], [0, 2.73]], [0, 0, 0], navy, 16, { ...GLOSSY, isOpen: true, smooth: 50 });
  for (let i = 0; i < RIBS; i += 1) {
    const turn = i / RIBS;
    gore(a, i);
    a.tube(SLOPE.map(([r, z]) => spoke(turn, r, z - 0.013)), 0.009, oak, 6);
    a.tube([spoke(turn, 0.04, 2.285), spoke(turn, 0.72, 2.452)], 0.0075, oak, 6);
    a.cylinder(0.011, 0.024, spoke(turn, 0.72, 2.44), BRASS, 0.002, 8, POLISHED);
    a.lathe([[0.016, 0.044], [0.017, 0.056], [0.017, 0.082], [0.006, 0.09]], spoke(turn, 1.4, 2), INK, 10, { isOpen: true, smooth: 40 });
    a.lathe([[0, -0.05], [0.03, -0.042], [0.047, -0.016], [0.046, 0.012], [0.028, 0.036], [0.016, 0.048]], spoke(turn, 1.4, 2), warm, 14, { glow: true, isOpen: true, smooth: 80 });
    a.tube(curved([spoke(turn, 1.4, 2.09), spoke(turn + 0.5 / RIBS, 1.29, 2.055), spoke(turn + 1 / RIBS, 1.4, 2.09)], 4), 0.004, INK, 4);
  }
}
