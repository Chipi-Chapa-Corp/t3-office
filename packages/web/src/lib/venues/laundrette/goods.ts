import { Carver } from "../../world/carver.ts";
import { blend, CHROME_CODE, PAINT_CODE, type Vec } from "../../world/sculptor.ts";
import { along, BRASS, disc, IRON, PAINTED, SIDES, TAU, turned, UP, WHITE } from "../../world/shopJoinery.ts";
import { LINES } from "./sizes.ts";
import { CORAL, DRUM_STEEL, ENAMEL, HONEY, NAVY, PINE, POWDERS } from "./palette.ts";

type Ring = readonly [z: number, halfWidth: number, halfDepth: number, pleat?: number];

const AROUND = 26;
const TEE: readonly Ring[] = [[0, 0.075, 0.05], [-0.035, 0.18, 0.062], [-0.2, 0.185, 0.082], [-0.44, 0.18, 0.08, 0.006], [-0.62, 0.195, 0.088, 0.012]];
const DRESS: readonly Ring[] = [[0, 0.11, 0.045], [-0.1, 0.15, 0.07], [-0.36, 0.105, 0.062], [-0.42, 0.125, 0.07, 0.008], [-0.7, 0.21, 0.1, 0.02], [-0.96, 0.28, 0.12, 0.03]];
const COAT: readonly Ring[] = [[0, 0.09, 0.06], [-0.04, 0.2, 0.075], [-0.3, 0.19, 0.09], [-0.6, 0.21, 0.1, 0.006], [-0.94, 0.25, 0.11, 0.014]];

function hanger(a: Carver): void {
  a.tube([[-0.17, 0, -0.03], [0, 0, 0.05], [0.17, 0, -0.03]], 0.008, HONEY, 5);
  a.tube([[0, 0, 0.05], [0, 0, 0.11], [0.03, 0, 0.14], [0, 0, 0.17], [-0.02, 0, 0.16]], 0.004, DRUM_STEEL, 4, { smooth: 90 });
}

function hung(a: Carver, rings: readonly Ring[], sleeve: { readonly length: number; readonly out: number }): void {
  hanger(a);
  const [neck, hem] = [rings[0]![0], rings.at(-1)![0]];
  const filled: readonly Ring[] = [[neck - 0.015, 0, 0], ...rings, [hem + 0.03, 0, 0]];
  a.sheet(
    filled.map(([z, halfWidth, halfDepth, pleat = 0]) =>
      Array.from({ length: AROUND + 1 }, (_, i): Vec => {
        const angle = (i / AROUND) * TAU;
        const swell = 1 + pleat * 6 * Math.cos(angle * 8);
        return [Math.cos(angle) * halfWidth * swell, Math.sin(angle) * halfDepth * swell, z + pleat * 0.5 * Math.cos(angle * 8)];
      }),
    ),
    [0, 0, -0.3],
    () => ({ color: WHITE, code: PAINT_CODE }),
    75,
  );
  if (sleeve.length === 0) return;
  for (const side of SIDES) a.lathe([[0.056, 0], [0.066, -sleeve.length * 0.5], [0.07, -sleeve.length]], [side * 0.165, 0, -0.055], WHITE, 12, { ...PAINTED, smooth: 70, turn: [0, -side * sleeve.out, 0], stretch: [1, 0.8, 1] });
}

export const GOODS = {
  wash_lump: () => {
    const a = new Carver(9031, 0.05);
    a.good("washing", () => {
      a.ball(0.12, [0, 0, 0], WHITE, 2, { stretch: [1.15, 0.8, 0.75], rough: 0.3, ...PAINTED });
      a.tube([[0.06, 0, 0.03], [0.14, 0.03, 0.05], [0.17, 0.07, -0.03]], 0.036, WHITE, 7, { smooth: 80, ...PAINTED });
    });
    return a;
  },
  soap_scoop: () => {
    const a = new Carver(9047, 0.03);
    turned(a, [[0, 0], [0.036, 0], [0.043, 0.008], [0.052, 0.055], [0.055, 0.057], [0.052, 0.06], [0.045, 0.056], [0.04, 0.03], [0, 0.03]], [0, 0, 0], WHITE, 18, { code: CHROME_CODE });
    turned(a, [[0.044, 0.044], [0.03, 0.062], [0.014, 0.072], [0, 0.074]], [0, 0, 0], WHITE, 14, PAINTED);
    a.tube([[0.05, 0, 0.04], [0.09, 0, 0.052], [0.15, 0, 0.056]], 0.007, WHITE, 6, { code: CHROME_CODE });
    a.ball(0.011, [0.152, 0, 0.056], CORAL, 1);
    return a;
  },
  wash_twist: () => {
    const a = new Carver(9032, 0.05);
    a.good("washing", () => {
      a.tube(Array.from({ length: 9 }, (_, i): Vec => [(i / 8 - 0.5) * 0.36, Math.sin(i * 1.1) * 0.035, Math.cos(i * 0.9) * 0.045]), 0.055, WHITE, 8, { smooth: 80, ...PAINTED });
      a.ball(0.075, [0.08, 0, 0.02], WHITE, 1, { rough: 0.3, ...PAINTED });
    });
    return a;
  },
  laundry_basket: () => {
    const a = new Carver(9033, 0.12);
    a.good("laundry_basket", () => {
      turned(a, [[0.2, 0], [0.22, 0.02], [0.27, 0.3], [0.285, 0.33], [0.265, 0.34], [0.25, 0.3], [0.205, 0.04], [0, 0.035]], [0, 0, 0], 0xd9b27a, 22);
      for (const z of [0.09, 0.17, 0.25]) a.ring(0.243 + z * 0.12, 0.011, [0, 0, z], blend(0xd9b27a, 0, 0.16), 22, 4);
      for (const side of SIDES) a.ring(0.075, 0.013, [side * 0.29, 0, 0.32], 0xa8743a, 10, 5, [UP, 0, 0], Math.PI);
    });
    return a;
  },
  towel: () => {
    const a = new Carver(9037, 0.05);
    a.good("towel", () => {
      a.box([0.36, 0.27, 0.066], [0, 0, 0.034], WHITE, 0.028, PAINTED);
      a.box([0.35, 0.02, 0.006], [0, -0.131, 0.034], 0xdfe3df, 0.002);
      for (const x of SIDES) a.box([0.02, 0.272, 0.068], [x * 0.12, 0, 0.034], 0xfbf7ec, 0.028);
    });
    return a;
  },
  odd_sock: () => {
    const a = new Carver(9038, 0.04);
    a.good("sock", () => {
      a.tube([[0, 0, 0], [0, 0, -0.09], [0.004, 0, -0.16], [0.04, 0, -0.2], [0.1, 0, -0.21]], 0.031, WHITE, 8, { smooth: 80, ...PAINTED });
      a.cylinder(0.034, 0.035, [0, 0, -0.028], 0xfbf3e2, 0.008, 10);
      a.ball(0.032, [0.1, 0, -0.21], 0xfbf3e2, 1);
      for (const z of [-0.075, -0.115]) a.cylinder(0.0325, 0.014, [0, 0, z], 0xfbf3e2, 0, 10);
      a.box([0.018, 0.075, 0.045], [0, 0, 0.012], HONEY, 0.005);
    });
    return a;
  },
  wet_sheet: () => {
    const a = new Carver(9049, 0.2);
    const { sheet, drop } = LINES;
    const columns = 20;
    const rows = Array.from({ length: 7 }, (_, row) => Array.from({ length: columns * 2 + 1 }, (__, i): Vec => {
      const [across, down] = [Math.abs(1 - i / columns) - 0.5, row / 6];
      const fold = Math.sin(across * 21) * 0.032 + Math.sin(across * 9 + 1) * 0.03;
      const thickness = i > 0 && i < columns ? 0.004 : i > columns && i < columns * 2 ? -0.004 : 0;
      return [across * sheet * (1 - down * 0.03), fold * (0.35 + down * 0.65) + thickness, -down * drop - Math.cos(across * 12) * 0.012 * down];
    }));
    a.sheet(rows, [0, 0, -drop / 2], (row) => ({ color: row === 5 ? 0xe4ded0 : WHITE, code: PAINT_CODE }), 80);
    for (const x of [-0.46, 0, 0.46]) a.box([0.02, 0.05, 0.09], [x * sheet, 0, -0.01], HONEY, 0.005);
    return a;
  },
  cushion: () => {
    const a = new Carver(9045, 0.06);
    a.good("cushion", () => {
      a.box([0.62, 0.46, 0.11], [0, 0, 0.055], WHITE, 0.05, { ...PAINTED, smooth: 70 });
      for (const x of SIDES) a.ball(0.013, [x * 0.13, 0, 0.11], ENAMEL, 1);
    });
    return a;
  },
  magazine: () => {
    const a = new Carver(9046, 0.02);
    a.good("magazine", () => {
      a.box([0.21, 0.28, 0.012], [0, 0, 0.007], WHITE, 0.002, PAINTED);
      a.box([0.2, 0.272, 0.008], [0.004, 0, 0.007], 0xfaf5e8);
      a.box([0.15, 0.13, 0.002], [0, 0.02, 0.0135], 0xf4d06a);
      a.box([0.17, 0.035, 0.002], [0, 0.112, 0.0135], ENAMEL);
    });
    return a;
  },
  desk_bell: () => {
    const a = new Carver(9047, 0.04);
    a.good("bell", () => {
      disc(a, 0.075, 0.02, [0, 0, 0], IRON, 18, 0.006);
      a.lathe([[0.066, 0.015], [0.06, 0.05], [0.03, 0.08], [0, 0.085]], [0, 0, 0], 0xffffff, 18, { code: CHROME_CODE, smooth: 60 });
      a.ball(0.012, [0, 0, 0.095], CORAL, 1);
    });
    return a;
  },
  soap_scale: () => {
    const a = new Carver(9048, 0.06);
    a.box([0.28, 0.22, 0.07], [0, 0, 0.035], CORAL, 0.02);
    a.cylinder(0.022, 0.1, [0, 0, 0.07], BRASS, 0, 8);
    a.lathe([[0, 0], [0.13, 0.015], [0.16, 0.05], [0.15, 0.05], [0.12, 0.022], [0, 0.012]], [0, 0, 0.17], BRASS, 22, { smooth: 60 });
    a.cylinder(0.07, 0.008, [0, -0.112, 0.045], ENAMEL, 0, 18, { turn: [UP, 0, 0] });
    a.box([0.005, 0.004, 0.05], [0.012, -0.122, 0.058], NAVY, 0, { turn: [0, 0.5, 0] });
    return a;
  },
  care_signs: () => {
    const a = new Carver(9050, 0);
    const line = 0.022;
    const mark = (points: readonly (readonly [number, number])[], isClosed = false) => a.tube(points.map(([x, z]): Vec => [x, 0, z]), line, PINE, 5, { isClosed });
    a.at([-1.6, -0.02, 0], [0, 0, 0], () => {
      mark([[-0.34, 0.22], [-0.24, -0.24], [0.24, -0.24], [0.34, 0.22]]);
      mark(Array.from({ length: 13 }, (_, i) => [-0.32 + i * 0.0533, 0.12 + Math.sin(i * 1.05) * 0.035]));
      a.write("30", 0.17, [0, 0, -0.08], CORAL, [0, 0, 0], 0.018);
    });
    a.at([-0.53, -0.02, 0], [0, 0, 0], () => mark([[-0.32, -0.24], [0.32, -0.24], [0, 0.3]], true));
    a.at([0.53, -0.02, 0], [0, 0, 0], () => {
      mark([[-0.28, -0.26], [0.28, -0.26], [0.28, 0.26], [-0.28, 0.26]], true);
      a.ring(0.2, line, [0, 0, 0], CORAL, 26, 5, [UP, 0, 0]);
    });
    a.at([1.6, -0.02, 0], [0, 0, 0], () => {
      mark([[-0.36, -0.2], [0.36, -0.2], [0.28, 0.06], [-0.18, 0.06]], true);
      mark([[0.28, 0.06], [0.22, 0.24], [-0.14, 0.24]]);
      for (const x of [-0.08, 0.06, 0.2]) a.ball(0.026, [x, 0, -0.08], CORAL, 1);
    });
    return a;
  },
  soap_box: () => {
    const a = new Carver(9034, 0.08);
    a.good("box", () => {
      a.box([0.19, 0.075, 0.26], [0, 0, 0.13], CORAL, 0.006);
      a.box([0.194, 0.079, 0.09], [0, 0, 0.12], 0xf4d06a, 0.004);
      a.cylinder(0.058, 0.004, [0, -0.039, 0.165], ENAMEL, 0, 18, { turn: [UP, 0, 0] });
      a.write("FOAM", 0.036, [0, -0.044, 0.165], NAVY, [0, 0, 0], 0.004);
      a.box([0.07, 0.05, 0.02], [0.05, 0, 0.268], ENAMEL, 0.005, { turn: [0, -0.5, 0] });
    });
    return a;
  },
  rubber_duck: () => {
    const a = new Carver(9035, 0.05);
    a.good("duck", () => {
      const yellow = 0xf6c83c;
      a.ball(0.055, [0, 0, 0.045], yellow, 2, { stretch: [1.3, 1, 0.85] });
      a.ball(0.036, [0.042, 0, 0.108], yellow, 2);
      a.box([0.03, 0.03, 0.01], [0.082, 0, 0.102], 0xe8743a, 0.004);
      a.lathe([[0.022, 0], [0.004, 0.045]], [-0.058, 0, 0.055], yellow, 8, { turn: [0, -0.7, 0], smooth: 70 });
      for (const side of SIDES) a.ball(0.0055, [0.068, side * 0.018, 0.12], IRON, 1);
    });
    return a;
  },
  flat_iron: () => {
    const a = new Carver(9036, 0.06);
    a.good("iron", () => {
      a.plate([[0.13, 0], [0.05, 0.055], [-0.1, 0.06], [-0.1, -0.06], [0.05, -0.055]], 0.018, [0, 0, 0], 0xffffff, 0.003, { code: CHROME_CODE });
      a.plate([[0.11, 0], [0.04, 0.045], [-0.095, 0.05], [-0.095, -0.05], [0.04, -0.045]], 0.045, [0, 0, 0.018], CORAL, 0.014);
      a.tube([[-0.08, 0, 0.06], [-0.075, 0, 0.12], [0.02, 0, 0.125], [0.05, 0, 0.06]], 0.013, NAVY, 8, { smooth: 60 });
    });
    return a;
  },
  hung_tee: () => {
    const a = new Carver(9039, 0.1);
    a.good("shirt", () => {
      hung(a, TEE, { length: 0.2, out: 0.62 });
    });
    return a;
  },
  hung_dress: () => {
    const a = new Carver(9040, 0.1);
    a.good("dress", () => {
      hung(a, DRESS, { length: 0, out: 0 });
      a.lathe([[0.109, -0.018], [0.109, 0.018]], [0, 0, -0.37], ENAMEL, 20, { isOpen: true, stretch: [1, 0.62, 1], smooth: 70 });
    });
    return a;
  },
  hung_coat: () => {
    const a = new Carver(9041, 0.1);
    a.good("coat", () => {
      hung(a, COAT, { length: 0.52, out: 0.2 });
      for (const z of [-0.2, -0.36, -0.52]) a.cylinder(0.014, 0.008, [0.02, -0.094, z], BRASS, 0, 8, { turn: [UP, 0, 0] });
      for (const x of SIDES) a.box([0.1, 0.006, 0.02], [x * 0.1, -0.092, -0.56], IRON, 0.002);
    });
    return a;
  },
  foam: () => {
    const a = new Carver(9042, 0.08);
    for (let i = 0; i < 9; i += 1) {
      const angle = (i / 8) * TAU;
      const reach = i === 8 ? 0 : 0.1 + a.random() * 0.06;
      a.ball(0.06 + a.random() * 0.045, [Math.cos(angle) * reach, Math.sin(angle) * reach, 0.045 + (i === 8 ? 0.06 : a.random() * 0.04)], i % 3 ? 0xffffff : 0xe2f3f8, 2);
    }
    return a;
  },
  soap_silos: () => {
    const a = new Carver(9043, 0.25);
    const round = 16;
    a.box([2.3, 0.36, 0.08], [0, 0, 0.98], HONEY, 0.02);
    for (const x of [-1, 0, 1]) for (const side of SIDES) a.tube([[x * 0.76 + side * 0.24, 0.16, 0.96], [x * 0.76 + side * 0.24, -0.1, 0.96], [x * 0.76 + side * 0.24, 0.16, 0.7]], 0.014, BRASS, 6);
    along(3, 2.28, (x, i) => {
      const tone = POWDERS[i]!;
      const level = [0.5, 0.36, 0.6][i]!;
      turned(a, [[0.05, 0], [0.15, 0.1], [0.19, 0.17], [0.19, 0.17 + level]], [x, 0, 1.06], tone, round);
      turned(a, [[0.185, 0], [0.18, 0.012], [0, 0.03]], [x, 0, 1.23 + level], blend(tone, 0xffffff, 0.3), round);
      turned(a, [[0.19, 0], [0.19, 0.82 - level]], [x, 0, 1.23 + level], blend(tone, 0xf4fbfb, 0.78), round);
      for (const z of [1.22, 2.05]) turned(a, [[0.2, -0.02], [0.205, 0], [0.2, 0.02]], [x, 0, z], BRASS, round);
      a.lathe([[0.2, 0], [0.19, 0.05], [0.07, 0.13], [0.03, 0.15], [0.045, 0.19], [0, 0.215]], [x, 0, 2.06], BRASS, round, { smooth: 50 });
      a.tube([[x, -0.02, 1.08], [x, -0.12, 1.06], [x, -0.17, 1], [x, -0.17, 0.93]], 0.027, 0xffffff, 7, { code: CHROME_CODE, smooth: 60 });
      a.tube([[x, -0.12, 1.08], [x + 0.03, -0.14, 1.17]], 0.009, BRASS, 6);
      a.ball(0.022, [x + 0.032, -0.142, 1.18], CORAL, 2);
      a.box([0.2, 0.012, 0.09], [x, -0.195, 1.42], ENAMEL, 0.01);
      a.write(["ROSE", "MINT", "SUN"][i]!, 0.05, [x, -0.205, 1.42], NAVY, [0, 0, 0], 0.005);
    });
    return a;
  },
} as const;
