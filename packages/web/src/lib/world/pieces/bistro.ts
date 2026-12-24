import type { Carver } from "../carver.ts";
import { blend, type Vec } from "../sculptor.ts";
import { BLOOMS, BRASS, CREAM, IRON, LEAVES, OAK, SIDES, STEEL, TAU, UP, WALNUT, WHITE } from "../shopJoinery.ts";
import { curved, GLOSSY, POLISHED } from "./fittings.ts";

const COFFEE = 0x5b3420;
const TRIPOD = 3;

export function bistroTable(a: Carver, radius: number, height: number, top: number, leg: number): void {
  a.lathe([[radius - 0.02, height - 0.034], [radius - 0.004, height - 0.034], [radius, height - 0.028], [radius, height - 0.008], [radius - 0.007, height], [0, height]], [0, 0, 0], top, 32, { ...GLOSSY, smooth: 40 });
  a.lathe([[radius - 0.001, height - 0.031], [radius + 0.004, height - 0.027], [radius + 0.004, height - 0.012], [radius - 0.001, height - 0.008]], [0, 0, 0], BRASS, 32, { ...POLISHED, isOpen: true, smooth: 40 });
  a.lathe([[0.055, 0.13], [0.052, 0.155], [0.034, 0.18], [0.025, 0.21], [0.024, 0.36], [0.036, 0.373], [0.037, 0.388], [0.025, 0.402], [0.022, height - 0.12], [0.03, height - 0.075], [0.1, height - 0.046], [0.11, height - 0.034]], [0, 0, 0], leg, 18, { ...GLOSSY, isOpen: true, smooth: 50 });
  for (let k = 0; k < TRIPOD; k += 1) {
    const turn = UP + (k / TRIPOD) * TAU;
    const out = (reach: number, z: number): Vec => [Math.cos(turn) * reach, Math.sin(turn) * reach, z];
    a.tube(curved([out(0.03, 0.15), out(radius * 0.3, 0.135), out(radius * 0.5, 0.065), out(radius * 0.62, 0.022)], 4), 0.015, leg, 9, GLOSSY);
    a.lathe([[0.026, 0], [0.028, 0.006], [0.02, 0.018], [0.012, 0.024]], out(radius * 0.62, 0), leg, 12, { ...GLOSSY, isOpen: true, smooth: 50 });
  }
}

export function mug(a: Carver, [x, y, z]: Vec, color: number): void {
  a.at([x, y, z], [0, 0, a.random() * TAU], () => {
    a.lathe([[0.034, 0], [0.04, 0.004], [0.043, 0.02], [0.044, 0.068], [0.042, 0.0705], [0.039, 0.068], [0.038, 0.056]], [0, 0, 0], color, 18, { ...GLOSSY, isOpen: true, smooth: 50 });
    a.lathe([[0.038, 0.057], [0, 0.0575]], [0, 0, 0], COFFEE, 18, { ...GLOSSY, isOpen: true });
    a.tube(curved([[0.041, 0, 0.056], [0.063, 0, 0.056], [0.068, 0, 0.036], [0.056, 0, 0.018], [0.041, 0, 0.016]], 3), 0.0048, color, 7, GLOSSY);
  });
}

export function foldingChair(a: Carver, frame: number): void {
  for (const s of SIDES) {
    const [outer, inner] = [s * 0.188, s * 0.172];
    a.tube(curved([[-0.2, outer, 0.012], [-0.02, outer, 0.22], [0.155, outer, 0.43], [0.2, outer, 0.62], [0.238, outer, 0.885]], 4), 0.0115, frame, 8, GLOSSY);
    a.tube([[0.2, inner, 0.012], [0.01, inner, 0.22], [-0.172, inner, 0.425]], 0.0115, frame, 8, GLOSSY);
    a.cylinder(0.009, 0.006, [-0.005, s * 0.2, 0.232], STEEL, 0.002, 10, { ...POLISHED, turn: [s * UP, 0, 0] });
    for (const [x, y] of [[-0.2, outer], [0.2, inner]] as const) a.cylinder(0.0145, 0.022, [x, y, 0], 0x17181b, 0.003, 10);
    a.box([0.36, 0.016, 0.022], [-0.005, s * 0.156, 0.436], frame, 0.004, GLOSSY);
  }
  a.tube([[-0.118, -0.188, 0.106], [-0.118, 0.188, 0.106]], 0.008, frame, 7, GLOSSY);
  a.tube([[0.112, -0.172, 0.106], [0.112, 0.172, 0.106]], 0.008, frame, 7, GLOSSY);
  for (let k = 0; k < 6; k += 1) a.box([0.057, 0.385, 0.017], [-0.17 + k * 0.067, 0, 0.4585], blend(OAK, k % 2 ? WALNUT : WHITE, a.random() * 0.14), 0.005);
  for (const [k, z] of [0.65, 0.735, 0.82].entries()) {
    a.box([0.015, 0.39, 0.062], [0.115 + z * 0.143, 0, z], blend(OAK, k % 2 ? WHITE : WALNUT, a.random() * 0.14), 0.005, { turn: [0, 0.15, 0] });
    for (const s of SIDES) a.ball(0.006, [0.107 + z * 0.143, s * 0.176, z], STEEL, 1, { ...POLISHED, stretch: [0.5, 1, 1] });
  }
}

export function posy(a: Carver, vase: number): void {
  a.lathe([[0.026, 0], [0.031, 0.004], [0.045, 0.036], [0.046, 0.062], [0.034, 0.096], [0.0235, 0.116], [0.027, 0.13], [0.0245, 0.131], [0.02, 0.116]], [0, 0, 0], vase, 20, { ...GLOSSY, isOpen: true, smooth: 60 });
  a.lathe([[0.0462, 0.054], [0.0468, 0.058], [0.0455, 0.064]], [0, 0, 0], CREAM, 20, { isOpen: true });
  for (let k = 0; k < 6; k += 1) {
    const [turn, lean, height] = [k * 2.4, 0.018 + (k % 3) * 0.018, 0.225 - (k % 3) * 0.022];
    const head: Vec = [Math.cos(turn) * lean, Math.sin(turn) * lean, height];
    const color = BLOOMS[k % BLOOMS.length]!;
    a.tube(curved([[head[0] * 0.2, head[1] * 0.2, 0.09], [head[0] * 0.5, head[1] * 0.5, 0.16], head], 3), 0.0022, LEAVES[0], 5);
    a.at(head, [Math.sin(turn) * -lean * 14, Math.cos(turn) * lean * 14, turn], () => {
      for (let petal = 0; petal < 7; petal += 1) {
        const angle = (petal / 7) * TAU;
        a.ball(0.0115, [Math.cos(angle) * 0.0145, Math.sin(angle) * 0.0145, 0.001], blend(color, WHITE, (petal % 2) * 0.14), 1, { turn: [0, -0.35, angle], stretch: [1.15, 0.72, 0.3] });
      }
      a.ball(0.0078, [0, 0, 0.004], 0xf0c04c, 1, { stretch: [1, 1, 0.6] });
    });
    if (k % 2) a.leaf(0.075, 0.026, [0, 0, 0.125], [0.5, 0, turn + 1], LEAVES[1], LEAVES[0], 0);
  }
}
