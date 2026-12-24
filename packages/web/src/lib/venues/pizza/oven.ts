import { Carver } from "../../world/carver.ts";
import { blend, CHROME_CODE, GLOW_CODE, LACQUER_CODE, type Vec } from "../../world/sculptor.ts";
import { any, BRASS, IRON, LIT } from "../../world/shopJoinery.ts";
import { enlarged, GLOSSY } from "../kitchen/ingredients.ts";
import { OVEN } from "./sizes.ts";

const PLASTER = 0xf0e3cc;
const BRICKS = [0xb5573c, 0xa34a33, 0xc46a4a, 0x96432f] as const;
const TILES = [0x2f6a5c, 0x28594e, 0x3b7d6a, 0x245046] as const;
const COLUMNS = 22;
const { depth, half, floor, mouth } = OVEN;
const FRONT = -depth / 2;
const SHOULDER = floor - 0.06;
const RINGS = 5;
const VOUSSOIR = 0.15;

const archAt = (t: number, wide: number, straight: number, arch: number, y: number): Vec => {
  const angle = Math.PI * (1 - t);
  return [Math.cos(angle) * wide, y, floor + (straight + Math.sin(angle) ** 0.8 * arch) * Math.min(1, Math.sin(angle) * 30)];
};
const domeAt = (t: number, y: number, grown = 1): Vec => {
  const angle = Math.PI * (1 - t);
  return [Math.cos(angle) * half * grown, y, SHOULDER + Math.sin(angle) ** 0.9 * 1.02 * grown];
};
const across = (t: number): readonly [Vec, Vec, number] => {
  const [inner, outer] = [archAt(t, mouth.half, mouth.straight, mouth.arch, FRONT), domeAt(t, FRONT)];
  return [inner, outer, Math.hypot(outer[0] - inner[0], outer[2] - inner[2])];
};
const between = (t: number, away: (wide: number) => number): Vec => {
  const [inner, outer, wide] = across(t);
  const share = away(wide) / wide;
  return [inner[0] + (outer[0] - inner[0]) * share, FRONT, inner[2] + (outer[2] - inner[2]) * share];
};

interface Joint {
  readonly at: Vec;
  readonly lean: number;
  readonly t: number;
}

function evenly(point: (t: number) => Vec, step: number, isBetween: boolean): readonly [readonly Joint[], number] {
  const fine = Array.from({ length: 401 }, (_, i) => point(i / 400));
  const lengths = [0];
  for (let i = 1; i < fine.length; i += 1) lengths.push(lengths[i - 1]! + Math.hypot(fine[i]![0] - fine[i - 1]![0], fine[i]![2] - fine[i - 1]![2]));
  const count = Math.round(lengths.at(-1)! / step);
  const gap = lengths.at(-1)! / count;
  const joints = Array.from({ length: isBetween ? count : count + 1 }, (_, i): Joint => {
    const next = Math.min(399, Math.max(1, lengths.findIndex((length) => length >= (i + (isBetween ? 0.5 : 0)) * gap - 1e-9)));
    const [before, after] = [fine[next - 1]!, fine[next + 1]!];
    return { at: fine[next]!, lean: -Math.atan2(after[2] - before[2], after[0] - before[0]), t: next / 400 };
  });
  return [joints, gap];
}

const row = (point: (t: number) => Vec): Vec[] => Array.from({ length: COLUMNS + 1 }, (_, i) => point(i / COLUMNS));

export const oven = (): Carver => {
  const a = new Carver(1621, 0.45);
  const pier = half - 0.52;
  for (const side of [-1, 1]) a.box([pier, depth, SHOULDER - 0.1], [side * (half - pier / 2), 0, (SHOULDER - 0.1) / 2], PLASTER, 0.012);
  a.box([half * 2 + 0.06, depth + 0.02, 0.1], [0, 0, SHOULDER - 0.05], 0xcdbfa8, 0.02, GLOSSY);
  a.box([1.06, 0.05, SHOULDER - 0.1], [0, 0.1, (SHOULDER - 0.1) / 2], 0x2a1d1a);
  a.box([1.06, 0.7, 0.03], [0, -0.24, 0.015], 0x4a332a);
  a.box([1.06, 0.1, 0.1], [0, FRONT + 0.06, SHOULDER - 0.15], PLASTER, 0.02);

  const front = [0, 0.12, 1].map((share) => row((t) => {
    const [x, y, z] = between(t, (wide) => wide * share);
    return [x, y, Math.max(SHOULDER, z)];
  }));
  a.sheet(front, [0, 1000, 0], () => ({ color: 0x5f2a1f }));
  a.sheet([row((t) => domeAt(t, FRONT)), row((t) => domeAt(t, FRONT + 0.05, 1.03)), row((t) => domeAt(t, 0, 1.03)), row((t) => domeAt(t, depth / 2, 1.03))], [0, 0, SHOULDER], (line) => ({ color: line === 0 ? BRASS : blend(PLASTER, 0xd9c2a0, a.random() * 0.5) }), 50);
  for (let ring = 0; ring < RINGS; ring += 1) {
    const tall = (wide: number) => (wide - VOUSSOIR - 0.03) / RINGS;
    const [tiles, gap] = evenly((t) => between(t, (wide) => VOUSSOIR + 0.012 + (ring + 0.5) * tall(wide)), 0.074, true);
    for (const [i, { at: [x, y, z], lean, t }] of tiles.entries()) {
      if (z < SHOULDER + 0.035) continue;
      const color = ring === 2 ? (i % 2 ? 0xf4e6cb : 0xc4452a) : blend(any(a, TILES), 0x7fb8a0, a.random() ** 3 * 0.7);
      a.quad(gap - 0.007, tall(across(t)[2]) - 0.007, [x, y - 0.006, z], color, { code: LACQUER_CODE, turn: [(i % 3 - 1) * 0.03, lean, 0] });
    }
  }
  const [joints] = evenly((t) => archAt(t, mouth.half, mouth.straight, mouth.arch, FRONT), 0.108, false);
  for (let i = 1; i < joints.length; i += 1) {
    const [left, right] = [joints[i - 1]!, joints[i]!];
    const corner = ({ at: [x, , z], lean }: Joint, out: number, aside: number): [number, number] => [x + Math.sin(lean) * out + Math.cos(lean) * aside, z + Math.cos(lean) * out - Math.sin(lean) * aside];
    a.plate([corner(right, 0, -0.003), corner(right, VOUSSOIR, -0.004), corner(left, VOUSSOIR, 0.004), corner(left, 0, 0.003)], 0.12, [0, FRONT + 0.06, 0], any(a, BRICKS), 0.008, { turn: [Math.PI / 2, 0, 0] });
  }

  const warmth = (column: number) => Math.max(0, 1 - Math.abs(column / COLUMNS - 0.2) * 2);
  a.sheet(
    [
      row((t) => archAt(t, mouth.half, mouth.straight, mouth.arch, FRONT)),
      row((t) => archAt(t, mouth.half + 0.04, mouth.straight, mouth.arch, FRONT + 0.2)),
      row((t) => archAt(t, 0.9, mouth.straight, 0.42, FRONT + 0.34)),
      row((t) => archAt(t, 0.9, mouth.straight, 0.42, FRONT + 0.8)),
      row((t) => archAt(t, 0.6, 0.06, 0.32, FRONT + 1.02)),
      row(() => [0, FRONT + 1.04, floor + 0.12]),
    ],
    [0, 1000, 0],
    (line, column) => {
      const soot = any(a, [0x3b1d16, 0x49241a, 0x32180f]);
      return line < 2 ? { color: blend(soot, 0xf07a24, 0.12) } : { color: blend(soot, 0xf07a24, warmth(column) * (0.45 + 0.25 * a.random())), code: GLOW_CODE };
    },
    30,
  );
  a.box([1.84, 0.95, 0.03], [0, FRONT + 0.56, floor - 0.012], 0x9c5c44);
  for (let i = 0; i < 30; i += 1) a.quad(0.29, 0.225, [-0.75 + (i % 6) * 0.3, FRONT + 0.16 + Math.floor(i / 6) * 0.235, floor + 0.0045], blend(any(a, BRICKS), 0xe8a878, 0.3 + a.random() * 0.2), { turn: [-Math.PI / 2, 0, 0] });
  a.box([mouth.half * 2 + 0.3, 0.2, 0.05], [0, FRONT - 0.08, floor - 0.03], 0xe9e2d6, 0.014, GLOSSY);

  for (let i = 0; i < 26; i += 1) a.ball(0.02 + a.random() * 0.018, [-0.5 + (a.random() - 0.5) * 0.34, FRONT + 0.3 + a.random() * 0.5, floor + 0.016], blend(0xff6a1e, 0xffc04a, a.random()), 1, LIT);

  a.cylinder(0.2, 0.09, [0, 0.12, SHOULDER + 0.98], BRASS, 0.02, 18, { code: CHROME_CODE });
  a.cylinder(0.145, 2.8 - SHOULDER - 1.02, [0, 0.12, SHOULDER + 1.02], IRON, 0, 16, GLOSSY);
  a.ring(0.15, 0.012, [0, 0.12, SHOULDER + 1.3], BRASS, 16, 5);
  return a;
};

export const gauge = (): Carver => {
  const a = enlarged(1626, 0.05);
  const lying = { turn: [Math.PI / 2, 0, 0] } as const;
  a.lathe([[0.062, 0], [0.066, 0.012], [0.06, 0.022], [0.055, 0.02]], [0, 0, 0], BRASS, 24, { ...lying, code: CHROME_CODE, isOpen: true });
  a.lathe([[0.056, 0.014], [0, 0.0145]], [0, 0, 0], 0xf6ead2, 24, { ...lying, isOpen: true });
  for (let i = 0; i <= 10; i += 1) {
    const angle = -2.2 + i * 0.44;
    a.quad(i % 5 ? 0.0025 : 0.004, i % 5 ? 0.008 : 0.013, [Math.sin(angle) * 0.044, -0.0155, Math.cos(angle) * 0.044], i > 7 ? 0xc4452a : 0x2a2a2e, { turn: [0, angle, 0] });
  }
  a.box([0.004, 0.003, 0.042], [0.012, -0.018, 0.012], 0xc4452a, 0, { turn: [0, 0.8, 0] });
  a.cylinder(0.006, 0.006, [0, -0.0145, 0], BRASS, 0, 10, lying);
  return a;
};

export const ovenDoor = (): Carver => {
  const a = new Carver(1627, 0.2);
  const arch = Array.from({ length: 17 }, (_, i): [number, number] => [Math.cos((i / 16) * Math.PI) * 0.36, 0.09 + Math.sin((i / 16) * Math.PI) * 0.27]);
  a.plate([[-0.36, 0], [0.36, 0], ...arch], 0.014, [0, 0.014, 0], IRON, 0.004, { turn: [Math.PI / 2, 0, 0] });
  a.tube([[-0.33, -0.004, 0.02], ...arch.toReversed().map(([x, z]): Vec => [x * 0.92, -0.004, z * 0.92]), [0.33, -0.004, 0.02]], 0.008, 0x4a4a50, 6, GLOSSY);
  a.tube([[-0.09, -0.002, 0.17], [-0.09, -0.05, 0.18], [0.09, -0.05, 0.18], [0.09, -0.002, 0.17]], 0.011, BRASS, 8, { code: CHROME_CODE });
  for (const x of [-0.27, 0.27]) for (const z of [0.05, 0.13]) a.ball(0.009, [x, -0.002, z], 0x5a5a60, 1);
  return a;
};

export const flame = (): Carver => {
  const a = new Carver(1622, 0);
  a.lathe([[0.03, 0], [0.055, 0.05], [0.042, 0.13], [0.018, 0.21], [0, 0.27]], [0, 0, 0], 0xff8420, 7, { ...LIT, foot: 0xffb43c, isOpen: true });
  a.lathe([[0.02, 0], [0.032, 0.04], [0.02, 0.1], [0, 0.17]], [0.014, -0.04, 0], 0xffe08a, 6, { ...LIT, isOpen: true });
  return a;
};

export const peel = (): Carver => {
  const a = new Carver(1623, 0.1);
  a.plate(Array.from({ length: 24 }, (_, i): [number, number] => {
    const angle = (i / 24) * Math.PI * 2;
    return [Math.cos(angle) * 0.185, Math.sin(angle) * 0.185];
  }), 0.006, [0, 0, 0], 0xc3c9cc, 0.002, { code: CHROME_CODE });
  a.tube([[0, -0.17, 0.004], [0, -0.3, 0.016], [0, -1.28, 0.03]], 0.0135, 0xb07a45, 7, { ...GLOSSY, foot: 0x8a5a34 });
  a.ball(0.02, [0, -1.285, 0.03], 0xb5382a, 1, GLOSSY);
  return a;
};
