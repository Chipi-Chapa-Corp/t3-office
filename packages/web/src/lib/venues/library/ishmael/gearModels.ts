import { Carver } from "../../../world/carver.ts";
import { blend, type Vec } from "../../../world/sculptor.ts";
import { fill } from "../rotundaModels.ts";
import { COMPANION, OVENS } from "./ship.ts";

const WOOD = { worn: 0x9a7c58, stave: 0x8c6a45, dark: 0x3d2a20, rail: 0x6d4a31, bone: 0xe9dfc8 } as const;
const [BRASS, IRON, ROPE, BRICK, PAPER, INK] = [0xc79a4b, 0x34363a, 0xb39b6e, 0x8b4a38, 0xf0e6cc, 0x241d1b];
const TAU = Math.PI * 2;
const UPRIGHT = Math.PI / 2;
const PAIR = [-1, 1] as const;

function coil(a: Carver, at: Vec, reach: number, rounds: number): void {
  const steps = 14;
  const path = Array.from({ length: rounds * steps + 1 }, (_, i): Vec => {
    const angle = (i / steps) * TAU;
    const wide = reach - (i / (rounds * steps)) * reach * 0.62;
    return [at[0] + Math.cos(angle) * wide, at[1] + Math.sin(angle) * wide, at[2] + 0.026 + 0.012 * Math.sin(i * 0.9)];
  });
  a.tube(path, 0.026, ROPE, 6);
}

export function hangingLine(a: Carver, at: Vec, turn: number): void {
  a.at(at, [0, 0, turn], () => {
    a.lathe([[0, -0.17], [0.014, -0.16], [0.016, 0], [0.028, 0.02], [0.018, 0.05], [0.026, 0.1], [0.014, 0.135], [0, 0.14]], [0, 0, 0], WOOD.rail, 10, { smooth: 60 });
    for (const [i, long] of [0.46, 0.52, 0.42].entries()) {
      const lean = (i - 1) * 0.045;
      a.tube([[lean, -0.028, 0.05], [lean - 0.075, -0.05, -long * 0.4], [lean - 0.02, -0.055, -long], [lean + 0.05, -0.05, -long * 0.94], [lean + 0.08, -0.045, -long * 0.4], [lean, -0.028, 0.05]], 0.013, blend(ROPE, WOOD.dark, i * 0.08), 6);
    }
    a.tube([[-0.05, -0.05, 0.02], [0, -0.075, 0.035], [0.05, -0.05, 0.02]], 0.015, ROPE, 6);
  });
}

function ovens(): Carver {
  const a = new Carver(1514, 0.3);
  const [wide, deep, tall] = [OVENS.x * 2, OVENS.out * 2, 1.35];
  const course = tall / 9;
  a.box([wide, deep, tall], [0, 0, tall / 2], blend(BRICK, 0x000000, 0.45));
  for (const [turn, reach, off, isFront] of [[0, wide, deep / 2, true], [UPRIGHT, deep, wide / 2, false], [Math.PI, wide, deep / 2, false], [-UPRIGHT, deep, wide / 2, false]] as const) a.at([0, 0, 0], [0, 0, turn], () => {
    const count = Math.round(reach / 0.3);
    for (let row = 0; row < 9; row += 1) for (let i = 0; i < count; i += 1) {
      const x = -reach / 2 + ((i + (row % 2) / 2) % count + 0.5) * (reach / count);
      if (isFront && row < 5 && Math.abs(Math.abs(x) - 0.68) < 0.42) continue;
      const [at, tone]: [Vec, number] = [[x, -off - 0.012, (row + 0.5) * course], blend(BRICK, 0xb06a4c, a.random())];
      if (isFront) a.box([reach / count - 0.02, 0.03, course - 0.02], at, tone, 0.007);
      else a.quad(reach / count - 0.02, course - 0.02, at, tone);
    }
  });
  a.box([wide + 0.1, deep + 0.1, 0.05], [0, 0, tall + 0.025], blend(BRICK, IRON, 0.5), 0.014);
  for (const x of [-0.68, 0.68]) {
    const front = -deep / 2;
    a.box([0.74, 0.05, 0.62], [x, front - 0.02, 0.4], IRON, 0.012);
    a.box([0.54, 0.02, 0.42], [x, front - 0.045, 0.4], 0xff7a2a, 0, { glow: true });
    for (const bar of [-0.2, -0.1, 0, 0.1, 0.2]) a.tube([[x + bar, front - 0.065, 0.17], [x + bar, front - 0.065, 0.63]], 0.013, IRON, 7);
    for (const up of [0.2, 0.6]) a.tube([[x - 0.3, front - 0.062, up], [x + 0.3, front - 0.062, up]], 0.014, IRON, 7);
    for (const [dx, up] of [[-0.33, 0.14], [0.33, 0.14], [-0.33, 0.66], [0.33, 0.66]] as const) a.ball(0.018, [x + dx, front - 0.048, up], IRON, 1, { smooth: 80 });
    a.lathe([[0.3, 0], [0.5, 0.14], [0.55, 0.34], [0.57, 0.42], [0.61, 0.45], [0.61, 0.475], [0.55, 0.475], [0.5, 0.3]], [x, 0, tall - 0.06], IRON, 30, { smooth: 55, isOpen: true });
    a.lathe([[0, 0], [0.52, 0]], [x, 0, tall + 0.28], 0x6d5a26, 30, { isOpen: true });
    for (const s of PAIR) a.ring(0.07, 0.014, [x + s * 0.6, 0, tall + 0.3], IRON, 14, 6, [UPRIGHT, 0, UPRIGHT]);
  }
  a.tube([[-0.5, 0.1, tall + 0.3], [-0.1, -0.3, tall + 0.62], [0.35, -0.75, tall + 0.98]], 0.017, WOOD.rail, 8);
  a.lathe([[0, -0.09], [0.07, -0.07], [0.1, 0], [0.105, 0.01], [0.09, 0]], [-0.55, 0.13, tall + 0.3], BRASS, 18, { smooth: 60 });
  return a;
}

function companion(): Carver {
  const a = new Carver(1515, 0.3);
  const [wide, deep] = [COMPANION.x * 2, COMPANION.out * 2];
  a.box([wide, deep, 1.5], [0, 0, 0.75], WOOD.rail, 0.012);
  a.box([wide + 0.06, deep + 0.06, 0.12], [0, 0, 0.06], WOOD.dark, 0.014);
  for (const [turn, reach, off] of [[0, wide, deep / 2], [UPRIGHT, deep, wide / 2], [-UPRIGHT, deep, wide / 2]] as const) a.at([0, 0, 0], [0, 0, turn], () => {
    const panels = Math.round(reach / 0.62);
    for (let i = 0; i < panels; i += 1) {
      const x = ((i + 0.5) / panels - 0.5) * reach;
      a.box([reach / panels - 0.12, 0.01, 1.16], [x, -off - 0.002, 0.8], WOOD.dark);
      a.box([reach / panels - 0.18, 0.03, 1.1], [x, -off - 0.004, 0.8], blend(WOOD.rail, WOOD.worn, 0.15 + a.random() * 0.15), 0.018);
    }
    for (let i = 0; i <= panels; i += 1) a.box([0.07, 0.04, 1.38], [Math.max(-reach / 2 + 0.03, Math.min(reach / 2 - 0.03, (i / panels - 0.5) * reach)), -off - 0.01, 0.8], WOOD.dark, 0.01);
  });
  a.box([wide + 0.16, deep + 0.16, 0.05], [0, 0, 1.515], WOOD.dark, 0.016);
  a.box([wide + 0.26, deep + 0.26, 0.06], [0, 0, 1.565], WOOD.rail, 0.024);
  a.at([0, deep / 2, 0], [0, 0, Math.PI], () => {
    a.box([0.84, 0.02, 1.2], [0, -0.005, 0.72], INK);
    a.quad(0.8, 1.16, [0, -0.018, 0.72], 0x8a5a2a, { glow: true });
    for (const x of [-0.46, 0.46]) a.box([0.1, 0.07, 1.34], [x, -0.02, 0.74], WOOD.dark, 0.014);
    a.box([1.04, 0.08, 0.1], [0, -0.025, 1.38], WOOD.dark, 0.016);
    for (let row = 0; row < 3; row += 1) {
      a.box([0.82, 0.07, 0.024], [0, -0.03, 0.14 + row * 0.39], WOOD.rail, 0.005);
      fill(a, -0.4, 0.4, 0.152 + row * 0.39, -0.055, 0.32, 0.05, true);
      a.tube([[-0.41, -0.085, 0.23 + row * 0.39], [0.41, -0.085, 0.23 + row * 0.39]], 0.006, BRASS, 6);
    }
  });
  return a;
}

function helm(): Carver {
  const a = new Carver(1516, 0.2);
  for (const side of PAIR) {
    a.box([0.12, 0.3, 0.9], [side * 0.42, 0, 0.45], WOOD.dark, 0.02);
    a.lathe([[0.15, 0], [0.15, 0.1], [0.11, 0.13], [0.06, 0.16], [0, 0.165]], [side * 0.42, 0.06, 0.95], WOOD.dark, 18, { turn: [UPRIGHT, 0, 0], smooth: 55 });
    a.box([0.2, 0.42, 0.06], [side * 0.42, 0, 0.03], WOOD.rail, 0.014);
  }
  a.cylinder(0.12, 0.74, [-0.37, 0, 0.95], WOOD.rail, 0.02, 20, { turn: [0, UPRIGHT, 0] });
  for (let i = 0; i < 9; i += 1) a.ring(0.128, 0.013, [-0.13 + i * 0.032, 0, 0.95], ROPE, 18, 5, [0, UPRIGHT, 0]);
  a.at([0, 0.9, 0], [0, 0, 0], () => {
    a.lathe([[0.26, 0], [0.26, 0.05], [0.2, 0.08], [0.17, 0.14], [0.15, 0.4], [0.17, 0.6], [0.24, 0.66], [0.24, 0.72]], [0, 0, 0], WOOD.rail, 8, { smooth: 20 });
    a.lathe([[0.21, 0], [0.215, 0.03], [0.205, 0.06], [0.19, 0.06], [0.19, 0.035], [0, 0.035]], [0, 0, 0.72], BRASS, 30, { smooth: 50 });
    a.cylinder(0.182, 0.004, [0, 0, 0.757], PAPER, 0, 30);
    for (let i = 0; i < 16; i += 1) a.at([0, 0, 0.7625], [0, 0, (i / 16) * TAU], () => a.plate(i % 4 === 0 ? [[-0.022, 0.03], [0.022, 0.03], [0, 0.16]] : i % 2 === 0 ? [[-0.012, 0.05], [0.012, 0.05], [0, 0.135]] : [[-0.003, 0.15], [0.003, 0.15], [0.003, 0.172], [-0.003, 0.172]], 0.0015, [0, 0, 0], i === 0 ? 0xa83a2c : INK));
    a.ball(0.012, [0, 0, 0.768], BRASS, 1, { smooth: 80 });
    for (const s of PAIR) {
      a.tube([[s * 0.2, 0, 0.7], [s * 0.3, 0, 0.71], [s * 0.33, 0, 0.77]], 0.012, BRASS, 7);
      a.ball(0.085, [s * 0.34, 0, 0.86], s > 0 ? 0x3f6d4a : 0x8d2f28, 3, { smooth: 80 });
    }
  });
  return a;
}

function cask(a: Carver, [x, y]: readonly [number, number], tall: number): void {
  const staves = 18;
  const profile = [[0.265, 0], [0.31, 0.16], [0.345, 0.36], [0.35, 0.5], [0.345, 0.64], [0.31, 0.84], [0.265, 1]] as const;
  const rows = profile.map(([reach, share]): Vec[] => Array.from({ length: staves + 1 }, (_, i): Vec => [x + Math.cos((i / staves) * TAU) * reach, y + Math.sin((i / staves) * TAU) * reach, share * tall]));
  const tones = Array.from({ length: staves }, () => blend(WOOD.stave, WOOD.dark, a.random() * 0.45));
  a.sheet(rows, [x, y, tall / 2], (_, column) => ({ color: tones[column]! }), 34);
  a.lathe([[0.265, 0], [0.24, 0], [0.235, -0.035], [0, -0.035]], [x, y, tall], WOOD.worn, staves, { smooth: 20 });
  for (const board of [-0.12, 0, 0.12]) a.quad(0.006, 0.44 - Math.abs(board) * 0.9, [x + board, y, tall - 0.033], WOOD.dark, { turn: [-UPRIGHT, 0, 0] });
  for (const [share, reach] of [[0.05, 0.283], [0.2, 0.325], [0.8, 0.325], [0.95, 0.283]] as const) a.lathe([[reach, 0], [reach + 0.006, 0.004], [reach + 0.006, 0.04], [reach, 0.044]], [x, y, share * tall - 0.022], IRON, 24, { isOpen: true, smooth: 50 });
  a.cylinder(0.026, 0.02, [x, y - 0.355, tall * 0.5], WOOD.dark, 0.005, 12, { turn: [UPRIGHT, 0, 0] });
}

function barrels(): Carver {
  const a = new Carver(1519, 0.3);
  for (const [x, y, tall] of [[0, 0, 0.9], [0.72, 0.1, 0.9], [0.3, 0.62, 0.8]] as const) cask(a, [x, y], tall);
  a.tube([[0.72, 0.1, 0.88], [0.8, 0.02, 1.06], [0.86, -0.02, 1.2]], 0.009, WOOD.rail, 7);
  a.lathe([[0, -0.05], [0.05, -0.045], [0.06, 0.03], [0.055, 0.03], [0.045, -0.035]], [0.7, 0.12, 0.92], IRON, 16, { smooth: 55 });
  coil(a, [-0.75, 0.2, 0], 0.3, 4);
  coil(a, [-0.73, 0.22, 0.055], 0.27, 4);
  a.tube([[-0.55, 0.33, 0.1], [-0.36, 0.5, 0.03], [-0.42, 0.76, 0.026], [-0.2, 0.9, 0.026]], 0.026, ROPE, 6);
  return a;
}

function boat(): Carver {
  const a = new Carver(1520, 0.2);
  const [lengths, strakes, reach] = [16, 6, 3];
  const shell = (share: number) => Array.from({ length: lengths + 1 }, (_, i) => {
    const along = (i / lengths) * 2 - 1;
    return { along, wide: (0.72 * Math.sqrt(Math.max(0, 1 - along ** 2)) + 0.012) * share, sheer: 0.16 * along ** 2 };
  });
  for (const side of PAIR) for (let strake = 0; strake < strakes; strake += 1) {
    const edge = (at: number, lap: number) => shell(1 + lap).map(({ along, wide, sheer }): Vec => {
      const angle = (at / strakes) * UPRIGHT;
      return [side * Math.sin(angle) * wide, along * reach, -Math.cos(angle) * 0.62 + sheer];
    });
    a.sheet([edge(strake, 0.045), edge(strake + 1, 0)], [0, 0, 0.6], () => ({ color: strake === strakes - 1 ? 0x35566a : blend(WOOD.bone, WOOD.worn, (strake % 2) * 0.12) }), 60);
    a.sheet([edge(strake, -0.03), edge(strake + 1, -0.03)], [side * 40, 0, -60], () => ({ color: WOOD.worn }), 60);
  }
  for (const side of PAIR) {
    a.tube(shell(1).map(({ along, wide, sheer }): Vec => [side * wide, along * reach, sheer + 0.012]), 0.026, WOOD.rail, 7);
    for (const y of [-1.35, -0.35, 0.65, 1.55]) for (const lean of [-0.06, 0.06]) a.tube([[side * 0.66 * Math.sqrt(1 - (y / reach) ** 2) * 1.08, y + lean, 0.03], [side * 0.66 * Math.sqrt(1 - (y / reach) ** 2) * 1.08, y + lean, 0.15]], 0.012, WOOD.dark, 6);
  }
  for (const y of [-1.7, -0.7, 0.3, 1.3]) a.box([1.36 * Math.sqrt(1 - (y / reach) ** 2), 0.22, 0.035], [0, y, -0.12], WOOD.rail, 0.01);
  for (const [x, lean] of [[-0.3, 0.04], [-0.2, -0.03], [0.24, 0.03]] as const) {
    a.tube([[x, -2.1, -0.06], [x + lean, 1.6, -0.06]], 0.02, WOOD.worn, 8);
    a.plate([[-0.03, 0], [0.03, 0], [0.065, 0.2], [0.065, 0.6], [0, 0.66], [-0.065, 0.6], [-0.065, 0.2]], 0.016, [x + lean, 1.6, -0.068], WOOD.bone, 0.005);
  }
  a.tube([[0.36, -2.2, 0], [0.3, 0.9, -0.05]], 0.016, WOOD.dark, 8);
  a.plate([[0, -0.34], [0.05, -0.16], [0.012, -0.19], [0.01, 0], [-0.01, 0], [-0.012, -0.19], [-0.05, -0.16]], 0.008, [0.36, -2.2, -0.004], IRON, 0.002);
  a.lathe([[0.2, 0], [0.24, 0.2], [0.225, 0.2], [0.19, 0.12], [0, 0.12]], [0, 0.8, -0.44], WOOD.stave, 20, { smooth: 40 });
  coil(a, [0, 0.8, -0.32], 0.17, 4);
  for (const y of [-1.9, 1.9]) {
    a.tube([[-0.9, y, -1.35], [-0.96, y, 0.6], [-0.92, y, 1.15], [-0.7, y, 1.48], [-0.3, y, 1.6], [0, y, 1.58]], 0.05, IRON, 10);
    a.box([0.09, 0.06, 0.15], [0, y, 1.47], WOOD.dark, 0.025);
    a.box([0.09, 0.06, 0.15], [0, y, 0.34], WOOD.dark, 0.025);
    for (const x of [-0.026, 0.026]) a.tube([[x, y, 1.4], [x, y, 0.42]], 0.009, ROPE, 5);
    a.tube([[0, y, 0.27], [0, y, -0.1]], 0.012, IRON, 6);
  }
  return a;
}

export const GEAR_MODELS = { ish_ovens: ovens, ish_companion: companion, ish_helm: helm, ish_barrels: barrels, ish_boat: boat };
