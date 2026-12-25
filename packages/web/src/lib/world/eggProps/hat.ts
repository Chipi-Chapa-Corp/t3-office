import { blade } from "../bodyForm.ts";
import { Carver } from "../carver.ts";
import type { Vec } from "../sculptor.ts";
import { BRASS, SIDES, TAU, turned } from "../shopJoinery.ts";

const SEAT = 0.72;
const [FELT, FOLD, HOLLOW, WORN, STITCH, WOOD, ASH, STRAW, TWINE] = [0x6b4a2e, 0x543820, 0x1e130b, 0x7f5a38, 0xc4a06a, 0x7a5236, 0x8a5b33, 0xc58f42, 0x3e2a1c] as const;
const ROUND = 30;

const bump = (value: number, middle: number, wide: number) => Math.exp(-(((value - middle) / wide) ** 2));

function faceRelief(across: number, z: number): number {
  const beside = Math.abs(across);
  const eye = bump(beside, 0.42, 0.21) * bump(z, 0.163, 0.013);
  const brow = bump(beside, 0.42, 0.34) * bump(z, 0.194, 0.016);
  const nose = bump(across, 0, 0.17) * bump(z, 0.137, 0.028);
  const mouth = bump(beside, 0, 0.74) * bump(z, 0.076, 0.01);
  const lip = bump(beside, 0, 0.55) * bump(z, 0.05, 0.012);
  const cheek = bump(beside, 0.82, 0.22) * bump(z, 0.114, 0.024);
  return brow * 0.024 + nose * 0.02 + lip * 0.018 + cheek * 0.012 - eye * 0.027 - mouth * 0.03;
}

function faceDrape(across: number, z: number): number {
  const beside = Math.abs(across);
  const fade = beside < 1 ? 1 : (1.35 - beside) / 0.35;
  return fade * (bump(z, 0.178, 0.04) * (beside - 0.42) * 0.036 + bump(z, 0.068, 0.03) * beside * beside * 0.024);
}

const frontward = (i: number): number => {
  const turn = (i / ROUND) * TAU;
  return turn - 0.56 * Math.sin(turn - TAU * 0.75);
};
const acrossOf = (angle: number): number => angle - TAU * 0.75 + (angle < TAU * 0.25 ? TAU : 0);

function hat(a: Carver): void {
  const wave = (angle: number) => 0.013 * Math.sin(angle * 2 + 0.6) + 0.009 * Math.sin(angle * 5 + 2);
  const brim = (share: number, lift: number): Vec[] => Array.from({ length: ROUND }, (_, i) => {
    const angle = (i / ROUND) * TAU;
    const reach = 0.125 + (0.128 + 0.012 * Math.sin(angle * 3 + 1)) * share;
    return [Math.cos(angle) * reach, Math.sin(angle) * reach, 0.013 + wave(angle) * share * share + lift + share * 0.004];
  });
  a.loft([brim(0, 0), brim(0.55, -0.002), brim(0.97, -0.001), brim(1, 0.005), brim(0.97, 0.011), brim(0.55, 0.011), brim(0.05, 0.018)], [0, 0, 0.018], (row) => ({ color: row < 2 ? FOLD : row === 2 || row === 3 ? WORN : FELT }), 60);
  const levels = [[0.012, 0.146], [0.03, 0.141], [0.046, 0.137], [0.057, 0.135], [0.07, 0.132], [0.082, 0.129], [0.095, 0.127], [0.11, 0.124], [0.13, 0.12], [0.147, 0.117], [0.158, 0.114], [0.168, 0.112], [0.18, 0.109], [0.194, 0.106], [0.208, 0.102], [0.226, 0.096], [0.262, 0.081], [0.3, 0.066]] as const;
  const crown = levels.map(([z, radius]): Vec[] => Array.from({ length: ROUND }, (_, i) => {
    const angle = frontward(i);
    const across = acrossOf(angle);
    const isFace = Math.abs(across) < 1.35;
    const crease = Math.sin(angle * 4 + z * 34) * 0.0035 * Math.min(1, z * 6);
    const reach = radius + crease + (isFace ? faceRelief(across, z) : 0);
    return [Math.cos(angle) * reach + z * z * 0.16, Math.sin(angle) * reach + z * z * 0.12, z + (isFace ? faceDrape(across, z) : 0)];
  }));
  const tip = [[0.032, 0.026, 0.345, 0.056, 0.25], [0.05, 0.045, 0.385, 0.049, 0.62], [0.085, 0.07, 0.412, 0.0415, 1.15], [0.126, 0.095, 0.41, 0.0335, 1.75], [0.158, 0.113, 0.386, 0.0235, 2.2], [0.174, 0.122, 0.358, 0.012, 2.5]] as const;
  const bent = tip.map(([x, y, z, radius, lean]): Vec[] => Array.from({ length: ROUND }, (_, i) => {
    const angle = frontward(i);
    const [u, v] = [Math.cos(angle) * radius * (1 + Math.sin(angle * 3 + z * 20) * 0.06), Math.sin(angle) * radius];
    const [ahead, up] = [u * Math.cos(lean), -u * Math.sin(lean)];
    return [x + ahead * 0.81 - v * 0.587, y + ahead * 0.587 + v * 0.81, z + up];
  }));
  a.loft([...crown, ...bent, [[0.178, 0.125, 0.346]]], [0.02, 0.02, 0.18], (row, side) => {
    if (row >= levels.length - 1) return { color: (row + side) % 6 === 0 ? FOLD : FELT };
    const z = (levels[row]![0] + levels[row + 1]![0]) / 2;
    const across = acrossOf(frontward(side + 0.5));
    const depth = Math.abs(across) < 1.35 ? faceRelief(across, z) : 0;
    return { color: depth < -0.011 ? HOLLOW : depth < -0.005 ? FOLD : FELT };
  }, 50);
  const patchAt = (angle: number, z: number, out: number): Vec => {
    const radius = 0.147 - z * 0.215 + out;
    return [Math.cos(angle) * radius + z * z * 0.16, Math.sin(angle) * radius + z * z * 0.12, z];
  };
  a.loft([[patchAt(0.25, 0.115, 0.009)], [patchAt(0.02, 0.085, 0.006), patchAt(0.46, 0.08, 0.006), patchAt(0.5, 0.15, 0.007), patchAt(0.06, 0.145, 0.007)], [patchAt(0, 0.08, -0.004), patchAt(0.49, 0.074, -0.004), patchAt(0.53, 0.155, -0.004), patchAt(0.04, 0.151, -0.004)]], [0, 0, 0.11], () => ({ color: 0x8c5a34 }), 40);
  for (const [angle, z] of [[0.02, 0.1], [0.03, 0.128], [0.48, 0.095], [0.5, 0.128], [0.17, 0.081], [0.34, 0.078], [0.19, 0.149], [0.37, 0.152]] as const) {
    const isUpright = z > 0.09 && z < 0.14;
    a.tube(isUpright ? [patchAt(angle - 0.045, z, 0.0085), patchAt(angle + 0.045, z, 0.0085)] : [patchAt(angle, z - 0.007, 0.0085), patchAt(angle, z + 0.007, 0.0085)], 0.0016, STITCH, 4);
  }
}

function stool(a: Carver): void {
  turned(a, [[0.158, SEAT - 0.034], [0.172, SEAT - 0.028], [0.176, SEAT - 0.012], [0.17, SEAT - 0.003], [0.15, SEAT], [0, SEAT]], [0, 0, 0], WOOD, 24, { smooth: 45 });
  a.lathe([[0.158, SEAT - 0.034], [0, SEAT - 0.034]], [0, 0, 0], 0x5b3b26, 24, { isOpen: true });
  const spread = (z: number) => 0.112 + (1 - z / SEAT) * 0.075;
  for (let i = 0; i < 4; i += 1) {
    const angle = (i / 4) * TAU + TAU / 8;
    const at = (z: number): Vec => [Math.cos(angle) * spread(z), Math.sin(angle) * spread(z), z];
    a.loft([[0.002, 0.014], [0.05, 0.0165], [0.2, 0.02], [0.215, 0.0235], [0.23, 0.02], [0.45, 0.0225], [0.6, 0.018], [SEAT - 0.03, 0.0195]].map(([z, thick]) => Array.from({ length: 9 }, (_, k): Vec => [at(z!)[0] + Math.cos((k / 9) * TAU) * thick!, at(z!)[1] + Math.sin((k / 9) * TAU) * thick!, z!])), at(0.35), () => ({ color: WOOD }), 45);
    const next = angle + TAU / 4;
    const rail = i % 2 ? 0.215 : 0.3;
    a.tube([at(rail), [Math.cos(next) * spread(rail), Math.sin(next) * spread(rail), rail]], 0.0105, 0x8b6142, 7);
  }
}

function broom(a: Carver): void {
  a.at([0.302, 0.06, 0], [0.02, -0.05, 0.5], () => {
    a.tube([[0, 0, 0.3], [0.004, 0.003, 0.55], [-0.004, 0, 0.82], [0.005, -0.003, 1.08], [0, 0, 1.3]], 0.0125, ASH, 9);
    a.ball(0.0145, [0, 0, 1.3], ASH, 1);
    a.write("NIMBUS", 0.017, [0, -0.0128, 1.17], BRASS, [0, Math.PI / 2, 0], 0.0016);
    const bundle = [[0.03, 0.004, 0.028], [0.12, 0.054, 0.045], [0.2, 0.05, 0.041], [0.28, 0.0265, 0.0255], [0.335, 0.019, 0.019], [0.37, 0.0145, 0.0145]] as const;
    a.loft(bundle.map(([z, wide, deep], row) => Array.from({ length: 18 }, (_, i): Vec => {
      const rough = row === 0 ? 1 : 1 + (i % 2 ? 0.1 : -0.06);
      return [Math.cos((i / 18) * TAU) * (row === 0 ? 0.034 : wide) * rough, Math.sin((i / 18) * TAU) * deep * rough, z + (row === 0 ? (i % 3) * 0.012 : 0)];
    })), [0, 0, 0.2], (row, side) => ({ color: (row + side * 2) % 5 === 0 ? 0x9b6a2c : side % 2 ? STRAW : 0xb27d38 }), 40);
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * TAU + a.random() * 0.3;
      const [x, y] = [Math.cos(angle), Math.sin(angle)];
      blade(a, [[[x * 0.02, y * 0.02, 0.27], 0], [[x * 0.05, y * 0.043, 0.17], 0.0055], [[x * 0.042, y * 0.036, 0.06], 0.005], [[x * (0.026 + a.random() * 0.016), y * 0.028, 0.006 + a.random() * 0.02], 0]], [-y, x, 0], [x, y, 0], 0.003, { color: i % 2 ? 0xd9a656 : STRAW });
    }
    for (const [z, radius] of [[0.292, 0.0255], [0.303, 0.0243], [0.314, 0.0232]] as const) a.ring(radius, 0.0042, [0, 0, z], TWINE, 14, 5);
    for (const side of SIDES) a.tube([[side * 0.014, 0, 0.335], [side * 0.026, 0, 0.27], [side * 0.05, 0, 0.21]], 0.0022, BRASS, 5);
  });
}

function hatStand(): Carver {
  const a = new Carver(902, 0.13);
  a.at([-0.035, 0, 0], [0, 0, 0], () => {
    stool(a);
    a.at([-0.01, 0, SEAT], [0, 0, 0.08], () => hat(a));
    broom(a);
  });
  return a;
}

export const HAT = { sorting_hat_stand: hatStand } as const;
