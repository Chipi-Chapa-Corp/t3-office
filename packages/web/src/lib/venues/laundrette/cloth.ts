import { Carver } from "../../world/carver.ts";
import { curved, GLOSSY, INK, POLISHED } from "../../world/pieces/fittings.ts";
import { blend, PAINT_CODE, type Vec } from "../../world/sculptor.ts";
import { BRASS, IRON, PAINTED, SIDES, TAU, UP, WHITE } from "../../world/shopJoinery.ts";
import { CORAL, DRUM_STEEL, ENAMEL, HONEY } from "./palette.ts";

interface Ring {
  readonly z: number;
  readonly halfWidth: number;
  readonly halfDepth: number;
  readonly pleat: number;
}

interface Sleeve {
  readonly length: number;
  readonly out: number;
  readonly wide: number;
}

const [FOLD, SEAM, HOLLOW] = [0xa9b0bb, 0xd3d7de, 0x8f97a4] as const;
const [ACROSS, DOWN] = [16, 10] as const;
const AROUND = 32;
const PLEATS = 8;
const cut = (rings: readonly (readonly [z: number, halfWidth: number, halfDepth: number, pleat?: number])[]): readonly Ring[] => rings.map(([z, halfWidth, halfDepth, pleat = 0]) => ({ z, halfWidth, halfDepth, pleat }));
const TEE = cut([[0, 0.074, 0.046], [-0.014, 0.112, 0.053], [-0.04, 0.17, 0.061], [-0.08, 0.186, 0.068], [-0.2, 0.182, 0.081], [-0.32, 0.178, 0.081, 0.002], [-0.46, 0.18, 0.082, 0.006], [-0.585, 0.19, 0.086, 0.01], [-0.62, 0.194, 0.088, 0.011]]);
const DRESS = cut([[0, 0.092, 0.045], [-0.02, 0.13, 0.054], [-0.09, 0.15, 0.069], [-0.22, 0.136, 0.07], [-0.36, 0.105, 0.062], [-0.4, 0.112, 0.065, 0.004], [-0.5, 0.15, 0.077, 0.014], [-0.7, 0.208, 0.1, 0.022], [-0.88, 0.256, 0.114, 0.028], [-0.925, 0.27, 0.118, 0.029], [-0.96, 0.28, 0.12, 0.03]]);
const COAT = cut([[0, 0.088, 0.058], [-0.014, 0.13, 0.066], [-0.045, 0.195, 0.076], [-0.12, 0.2, 0.086], [-0.3, 0.19, 0.09], [-0.44, 0.188, 0.092, 0.002], [-0.6, 0.21, 0.1, 0.006], [-0.78, 0.232, 0.105, 0.01], [-0.905, 0.246, 0.109, 0.013], [-0.94, 0.25, 0.11, 0.014]]);

function crumple(a: Carver, size: number, stretch: Vec, at: Vec): void {
  const creases = Array.from({ length: 7 }, (_, i) => {
    const [turn, lift] = [i * 2.4 + a.random(), a.random() * 1.6 - 0.8];
    return { towards: [Math.cos(turn), Math.sin(turn), lift] as Vec, often: 1.7 + a.random() * 1.5, from: a.random() * TAU };
  });
  const depthAt = ([x, y, z]: Vec) => creases.reduce((sum, { towards, often, from }) => sum + Math.abs(Math.sin((x * towards[0] + y * towards[1] + z * towards[2]) * often + from)), 0) / creases.length;
  const directions = Array.from({ length: DOWN + 1 }, (_, row) => {
    const lean = (row / DOWN - 0.5) * Math.PI;
    const flat = Math.max(0.002, Math.cos(lean));
    return Array.from({ length: ACROSS + 1 }, (__, i): Vec => [Math.cos((i / ACROSS) * TAU) * flat, Math.sin((i / ACROSS) * TAU) * flat, Math.sin(lean)]);
  });
  const rows = directions.map((row) => row.map((direction): Vec => {
    const reach = size * (0.42 + depthAt(direction) * 0.92);
    return [at[0] + direction[0] * reach * stretch[0], at[1] + direction[1] * reach * stretch[1], at[2] + direction[2] * reach * stretch[2]];
  }));
  a.sheet(rows, at, (row, column) => ({ color: blend(FOLD, WHITE, Math.min(1, Math.max(0, (depthAt(directions[row]![column]!) - 0.35) * 3))), code: PAINT_CODE }), 50);
}

function hem(a: Carver, path: readonly Vec[]): void {
  a.tube(curved(path, 3), 0.0055, SEAM, 5, { ...PAINTED, smooth: 90 });
}

function hanger(a: Carver): void {
  a.tube(curved([[-0.172, 0, -0.045], [-0.1, 0, 0.002], [0, 0, 0.034], [0.1, 0, 0.002], [0.172, 0, -0.045]], 3), 0.0085, HONEY, 6, { smooth: 80 });
  a.cylinder(0.011, 0.014, [0, 0, 0.034], BRASS, 0.002, 8, POLISHED);
  a.tube(curved([[0, 0, 0.045], [0, 0, 0.1], [0.028, 0, 0.13], [0.012, 0, 0.165], [-0.02, 0, 0.155]], 4), 0.0032, WHITE, 5, { ...POLISHED, smooth: 90 });
}

function drape(a: Carver, rings: readonly Ring[], hems: number): void {
  const [neck, end] = [rings[0]!, rings.at(-1)!];
  const closed: readonly Ring[] = [{ z: neck.z - 0.02, halfWidth: 0, halfDepth: 0, pleat: 0 }, ...rings, { z: end.z + 0.03, halfWidth: 0, halfDepth: 0, pleat: 0 }];
  const rows = closed.map(({ z, halfWidth, halfDepth, pleat }) => {
    const loose = Math.min(1, Math.max(0, -z - 0.1) * 3) * 0.022;
    return Array.from({ length: AROUND + 1 }, (_, i): Vec => {
      const angle = (i / AROUND) * TAU;
      const swell = 1 + pleat * 6 * Math.cos(angle * PLEATS) + loose * Math.sin(angle * 5 + z * 11);
      return [Math.cos(angle) * halfWidth * swell, Math.sin(angle) * halfDepth * swell, z + pleat * 0.5 * Math.cos(angle * PLEATS)];
    });
  });
  const last = rows.length - 2;
  const toneAt = (row: number, column: number): number => {
    if (row === 0 || row === last) return HOLLOW;
    if (row >= last - hems) return SEAM;
    const isInAPleat = Math.cos(((column + 0.5) / AROUND) * TAU * PLEATS) < -0.3;
    return blend(FOLD, WHITE, isInAPleat ? 1 - Math.min(0.75, closed[row]!.pleat * 30) : 1);
  };
  a.sheet(rows, [0, 0, end.z / 2], (row, column) => ({ color: toneAt(row, column), code: PAINT_CODE }), 75);
}

function sleeves(a: Carver, { length, out, wide }: Sleeve, shoulder: number): void {
  for (const side of SIDES) {
    a.at([side * shoulder, 0, -0.055], [0, -side * out, 0], () => {
      a.lathe([[wide * 0.86, 0.012], [wide * 0.98, -length * 0.35], [wide * 0.94, -length * 0.6], [wide * 1.03, -length * 0.88]], [0, 0, 0], WHITE, 14, { ...PAINTED, smooth: 70, stretch: [1, 0.8, 1], isOpen: true });
      a.lathe([[wide * 1.02, -length * 0.87], [wide * 1.08, -length * 0.885], [wide * 1.08, -length], [wide * 0.98, -length], [wide * 0.9, -length * 0.9]], [0, 0, 0], SEAM, 14, { ...PAINTED, smooth: 40, stretch: [1, 0.8, 1] });
    });
  }
}

function band(a: Carver, halfWidth: number, halfDepth: number, at: number, dip: number, thick: number, color: number): void {
  const loop = Array.from({ length: 22 }, (_, i): Vec => {
    const angle = (i / 22) * TAU;
    return [Math.cos(angle) * halfWidth, Math.sin(angle) * halfDepth, at + Math.min(0, Math.sin(angle)) * dip];
  });
  a.tube(loop, thick, color, 5, { ...PAINTED, isClosed: true, smooth: 90 });
}

function belt(a: Carver, halfWidth: number, halfDepth: number, at: number, color: number): void {
  a.lathe([[halfWidth, -0.017], [halfWidth + 0.004, -0.014], [halfWidth + 0.004, 0.014], [halfWidth, 0.017]], [0, 0, at], color, 28, { isOpen: true, stretch: [1, halfDepth / halfWidth, 1], smooth: 40 });
  const front = -halfDepth - 0.006;
  for (const x of SIDES) a.box([0.005, 0.005, 0.044], [x * 0.018, front, at], BRASS, 0.0015, POLISHED);
  for (const z of SIDES) a.box([0.041, 0.005, 0.005], [0, front, at + z * 0.0195], BRASS, 0.0015, POLISHED);
  a.box([0.004, 0.004, 0.036], [0.002, front - 0.003, at], BRASS, 0, { ...POLISHED, turn: [0, UP, 0] });
}

function button(a: Carver, at: Vec, radius: number, color: number): void {
  a.at(at, [UP, 0, 0], () => {
    a.lathe([[radius, 0], [radius, 0.003], [radius * 0.75, 0.005], [radius * 0.6, 0.0035], [0, 0.0035]], [0, 0, 0], color, 12, { ...GLOSSY, smooth: 40 });
    for (const side of SIDES) a.lathe([[radius * 0.16, 0.0042], [0, 0.0044]], [side * radius * 0.26, 0, 0], INK, 5, { isOpen: true });
  });
}

export const CLOTH = {
  wash_lump: () => {
    const a = new Carver(9031, 0.05);
    crumple(a, 0.135, [1.1, 0.82, 0.74], [0, 0, 0]);
    hem(a, [[-0.1, -0.052, 0.012], [-0.045, -0.078, 0.042], [0.03, -0.074, 0.03], [0.085, -0.05, 0.05]]);
    return a;
  },
  wash_twist: () => {
    const a = new Carver(9032, 0.05);
    const [steps, around, lobes] = [12, 15, 5];
    const middle = (t: number): Vec => [(t - 0.5) * 0.37, Math.sin(t * 8.8) * 0.032, Math.cos(t * 7.2) * 0.04];
    const rows = Array.from({ length: steps + 1 }, (_, step) => {
      const t = step / steps;
      const [x, y, z] = middle(t);
      const thick = 0.002 + 0.058 * Math.sin(Math.PI * Math.min(1, 0.07 + t * 0.9)) ** 0.45;
      return Array.from({ length: around + 1 }, (__, i): Vec => {
        const angle = (i / around) * TAU;
        const reach = step === 0 || step === steps ? 0.0005 : thick * (1 + 0.2 * Math.cos(lobes * angle + t * 11));
        return [x, y + Math.cos(angle) * reach, z + Math.sin(angle) * reach];
      });
    });
    a.sheet(rows.toReversed(), null, (row, column) => ({ color: Math.cos(lobes * ((column + 0.5) / around) * TAU + (1 - (row + 0.5) / steps) * 11) < -0.35 ? FOLD : WHITE, code: PAINT_CODE }), 60);
    return a;
  },
  hung_tee: () => {
    const a = new Carver(9039, 0.1);
    a.good("shirt", () => {
      hanger(a);
      drape(a, TEE, 1);
      sleeves(a, { length: 0.2, out: 0.62, wide: 0.064 }, 0.158);
      band(a, 0.077, 0.049, 0.004, 0.022, 0.0075, SEAM);
      a.at([-0.078, -0.0795, -0.2], [0.02, 0, 0.1], () => {
        a.box([0.066, 0.005, 0.072], [0, 0, 0], WHITE, 0.002, PAINTED);
        a.box([0.068, 0.007, 0.012], [0, -0.0005, 0.032], SEAM, 0.002, PAINTED);
      });
      a.box([0.026, 0.002, 0.018], [0, 0.043, -0.008], ENAMEL, 0, { turn: [0.3, 0, 0] });
    });
    return a;
  },
  hung_dress: () => {
    const a = new Carver(9040, 0.1);
    a.good("dress", () => {
      hanger(a);
      drape(a, DRESS, 1);
      sleeves(a, { length: 0.085, out: 0.95, wide: 0.05 }, 0.125);
      for (const side of SIDES) a.at([side * 0.042, -0.0555, -0.022], [0.32, side * 0.5, 0], () => a.lathe([[0.041, 0], [0.043, 0.003], [0.039, 0.006], [0, 0.007]], [0, 0, 0], ENAMEL, 16, { turn: [UP, 0, 0], stretch: [1, 0.72, 1], smooth: 50 }));
      belt(a, 0.107, 0.066, -0.37, ENAMEL);
      for (const z of [-0.1, -0.16, -0.22, -0.28]) button(a, [0, -0.0725 + Math.max(0, -z - 0.2) * 0.05, z], 0.0085, ENAMEL);
    });
    return a;
  },
  hung_coat: () => {
    const a = new Carver(9041, 0.1);
    a.good("coat", () => {
      hanger(a);
      drape(a, COAT, 1);
      sleeves(a, { length: 0.52, out: 0.2, wide: 0.066 }, 0.17);
      band(a, 0.09, 0.06, 0.012, 0.02, 0.016, SEAM);
      for (const side of SIDES) {
        a.at([0, -0.082, 0], [UP - 0.035, 0, 0], () => a.plate([[0.008, -0.02], [0.062, -0.012], [0.098, -0.082], [0.07, -0.094], [0.076, -0.118], [0.01, -0.3]].map(([x, z]) => [x! * side, z!] as const), 0.009, [0, 0, 0], WHITE, 0.002, PAINTED));
        for (const z of [-0.35, -0.55, -0.66]) button(a, [side * 0.036, -0.0935 + (z + 0.35) * 0.03, z], 0.0125, IRON);
        a.box([0.088, 0.008, 0.034], [side * 0.112, -0.0885, -0.6], SEAM, 0.003, { ...PAINTED, turn: [0.03, 0, side * 0.42] });
      }
      a.box([0.004, 0.003, 0.56], [0.058, -0.0945, -0.62], FOLD, 0, { ...PAINTED, turn: [-0.03, 0, 0.12] });
      belt(a, 0.193, 0.0955, -0.445, 0x4a3a30);
    });
    return a;
  },
  odd_sock: () => {
    const a = new Carver(9038, 0.04);
    a.good("sock", () => {
      a.tube(curved([[0, 0, -0.03], [0, 0, -0.1], [0.002, 0, -0.158], [0.022, 0, -0.192], [0.062, 0, -0.203], [0.098, 0, -0.206]], 3), 0.0305, WHITE, 11, { smooth: 85, ...PAINTED });
      a.lathe([[0.0315, -0.044], [0.0345, -0.04], [0.0345, -0.004], [0.032, 0.001], [0.027, -0.004], [0.026, -0.03]], [0, 0, 0], 0xfbf3e2, 14, { smooth: 40 });
      for (let i = 0; i < 14; i += 1) a.box([0.002, 0.002, 0.034], [Math.cos((i / 14) * TAU) * 0.0345, Math.sin((i / 14) * TAU) * 0.0345, -0.022], 0xe0d3b8);
      a.ball(0.0325, [0.1, 0, -0.206], 0xfbf3e2, 2);
      a.ball(0.0325, [0.004, 0, -0.176], 0xfbf3e2, 2);
      for (const z of [-0.066, -0.088, -0.11]) a.lathe([[0.0302, -0.005], [0.0322, -0.0035], [0.0322, 0.0035], [0.0302, 0.005]], [0, 0, z], z === -0.088 ? CORAL : 0xfbf3e2, 14, { isOpen: true, smooth: 60 });
      for (const side of SIDES) a.box([0.016, 0.009, 0.062], [0, side * 0.0065 + 0.034, 0.012], HONEY, 0.003, { turn: [side * 0.07, 0, 0] });
      a.ring(0.0055, 0.0016, [0, 0.034, 0.012], DRUM_STEEL, 10, 4, [0, UP, 0]);
    });
    return a;
  },
} as const;
