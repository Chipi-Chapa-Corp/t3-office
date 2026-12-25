import { Carver, PINCH } from "../../world/carver.ts";
import { paper } from "../../world/paper.ts";
import { curved, GLOSSY, INK, POLISHED } from "../../world/pieces/fittings.ts";
import { blend, CHROME_CODE, PAINT_CODE, type Vec } from "../../world/sculptor.ts";
import { along, BRASS, IRON, PAINTED, SIDES, TAU, turned, UP, WHITE } from "../../world/shopJoinery.ts";
import { LINES } from "./sizes.ts";
import { CORAL, DRUM_STEEL, ENAMEL, HONEY, NAVY, PINE, POWDERS } from "./palette.ts";

const LIFT = 0.002;

export const GOODS = {
  soap_scoop: () => {
    const a = new Carver(9047, 0.03);
    turned(a, [[0, 0], [0.036, 0], [0.043, 0.008], [0.052, 0.055], [0.055, 0.057], [0.052, 0.06], [0.045, 0.056], [0.04, 0.03], [0, 0.03]], [0, 0, 0], WHITE, 18, { code: CHROME_CODE });
    turned(a, [[0.044, 0.044], [0.03, 0.062], [0.014, 0.072], [0, 0.074]], [0, 0, 0], WHITE, 14, PAINTED);
    a.tube([[0.05, 0, 0.04], [0.09, 0, 0.052], [0.15, 0, 0.056]], 0.007, WHITE, 6, { code: CHROME_CODE });
    a.ball(0.011, [0.152, 0, 0.056], CORAL, 1);
    return a;
  },
  laundry_basket: () => {
    const a = new Carver(9033, 0.12);
    const [bands, stakes] = [9, 36];
    const wicker = 0xd9b27a;
    const weave = (inset: number, bulge: number) => Array.from({ length: bands + 1 }, (_, band) =>
      Array.from({ length: stakes + 1 }, (__, i): Vec => {
        const angle = (i / stakes) * TAU;
        const reach = 0.205 + (band / bands) * 0.072 - inset + ((band + i) % 2 ? bulge : -bulge);
        return [Math.cos(angle) * reach, Math.sin(angle) * reach, 0.018 + (band / bands) * 0.3];
      }),
    );
    a.sheet(weave(0, 0.0045), [0, 0, 0.16], (band, i) => ({ color: blend(wicker, (band + i) % 2 ? 0x7a4e24 : 0xffffff, (band + i) % 2 ? 0.24 : 0.16) }), 20);
    a.sheet(weave(0.014, 0).map((row) => row.toReversed()), null, (band) => ({ color: blend(wicker, 0x5a3818, 0.38 - band * 0.02) }), 60);
    a.lathe([[0.192, 0.03], [0, 0.03]], [0, 0, 0], blend(wicker, 0x5a3818, 0.45), 24, { isOpen: true });
    turned(a, [[0.2, 0], [0.216, 0.004], [0.218, 0.014], [0.206, 0.02]], [0, 0, 0], blend(wicker, 0x5a3818, 0.3), 28);
    for (const phase of [0, Math.PI]) {
      a.tube(Array.from({ length: 66 }, (_, i): Vec => {
        const [angle, twist] = [(i / 66) * TAU, (i / 66) * TAU * 11 + phase];
        const reach = 0.274 + Math.cos(twist) * 0.0085;
        return [Math.cos(angle) * reach, Math.sin(angle) * reach, 0.324 + Math.sin(twist) * 0.0085];
      }), 0.0085, blend(wicker, 0x7a4e24, phase ? 0.3 : 0.12), 5, { isClosed: true, smooth: 80 });
    }
    for (const side of SIDES) {
      const bow = curved([[side * 0.279, -0.082, 0.3], [side * 0.292, -0.07, 0.365], [side * 0.296, 0, 0.396], [side * 0.292, 0.07, 0.365], [side * 0.279, 0.082, 0.3]], 3);
      a.tube(bow, 0.0125, 0xa8743a, 8, { smooth: 80 });
      for (const y of SIDES) a.tube([[side * 0.284, y * 0.0835, 0.306], [side * 0.29, y * 0.077, 0.344]], 0.0155, 0x7a4e24, 8);
    }
    return a;
  },
  towel: () => {
    const a = new Carver(9037, 0.05);
    a.good("towel", () => {
      const fold = (deep: number, thick: number, at: number): void => {
        const edge = Array.from({ length: 7 }, (_, i): readonly [number, number] => {
          const angle = -UP + (i / 6) * Math.PI;
          return [-deep / 2 - Math.cos(angle) * thick * 0.5 + thick * 0.4, at + (Math.sin(angle) * 0.5 + 0.5) * thick];
        });
        const outline = [...edge, [deep / 2, at + thick], [deep / 2, at], edge[0]!] as const;
        a.sheet(SIDES.map((side) => outline.map(([y, z]): Vec => [side * 0.18, y, z])), [0, 0, at + thick / 2], (_, i) => ({ color: i < 6 ? WHITE : 0xeceef0, code: PAINT_CODE }), 50);
        for (const side of SIDES) a.plate(outline.slice(0, -1).map(([y, z]) => [y, z - at] as const), 0.001, [side * 0.1795, 0, at], 0xd3d7de, 0, { ...PAINTED, turn: [UP, 0, UP] });
      };
      fold(0.272, 0.021, 0);
      fold(0.268, 0.021, 0.0215);
      fold(0.27, 0.021, 0.043);
      for (const x of [-0.118, -0.102, 0.102, 0.118]) a.box([0.006, 0.255, 0.0012], [x, 0.006, 0.0645], 0xfbf7ec, 0);
      a.box([0.03, 0.004, 0.016], [0.07, -0.131, 0.053], ENAMEL, 0.001);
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
      const [w, d] = [0.62, 0.46];
      a.pillow([w, d, 0.125], [0, 0, 0.062], (row, column) => ({ color: (row + column) % 8 === 7 ? 0xe9ecef : WHITE, code: PAINT_CODE }), 0.34);
      const bowed = (v: number) => 1 - PINCH * (1 - v * v);
      const along = Array.from({ length: 9 }, (_, i) => Math.sin(((i / 8) * 2 - 1) * UP));
      const edge = [
        ...along.map((v): Vec => [v * w * 0.5, -bowed(v) * d * 0.5, 0.062]),
        ...along.slice(1).map((v): Vec => [bowed(v) * w * 0.5, v * d * 0.5, 0.062]),
        ...along.slice(0, -1).toReversed().map((v): Vec => [v * w * 0.5, bowed(v) * d * 0.5, 0.062]),
        ...along.slice(1, -1).toReversed().map((v): Vec => [-bowed(v) * w * 0.5, v * d * 0.5, 0.062]),
      ];
      a.tube(edge, 0.0075, ENAMEL, 6, { isClosed: true, smooth: 80 });
      a.lathe([[0.016, 0.076], [0.0165, 0.081], [0.011, 0.086], [0, 0.087]], [0, 0, 0], ENAMEL, 12, { smooth: 60 });
    });
    return a;
  },
  magazine: () => {
    const a = new Carver(9046, 0.02);
    a.good("magazine", () => {
      const [w, h] = [0.21, 0.28];
      const sheetAt = (z: number, lift: number, inset: number) => [-1, 1].map((v) => Array.from({ length: 7 }, (_, i): Vec => [(i / 6 - 0.5) * (w - inset), v * (h - inset) * 0.5, z + lift * (i / 6) ** 3]));
      a.box([w, h, 0.002], [0, 0, 0.001], WHITE, 0, PAINTED);
      for (let i = 0; i < 3; i += 1) paper(a, sheetAt(0.0045 + i * 0.003, 0.004 + i * 0.003, 0.006), () => ({ color: i % 2 ? 0xf1ead8 : 0xfaf5e8 }));
      paper(a, sheetAt(0.0135, 0.014, 0), () => ({ color: WHITE, code: PAINT_CODE }));
      a.box([0.004, h, 0.012], [-w / 2, 0, 0.007], WHITE, 0.0015, PAINTED);
      const face = (x: number) => 0.0145 + 0.014 * (x / w + 0.5) ** 3;
      const print = (x0: number, x1: number, y0: number, y1: number, color: number) => a.sheet([y0, y1].map((y) => Array.from({ length: 5 }, (_, i): Vec => {
        const x = x0 + ((x1 - x0) * i) / 4;
        return [x, y, face(x) + LIFT];
      })), [0, 0, -1], () => ({ color }));
      print(-0.088, 0.072, -0.07, 0.066, 0xf4d06a);
      print(-0.088, 0.072, -0.07, -0.03, 0x7fc0a8);
      a.lathe([[0.03, 0], [0, 0.0005]], [-0.03, 0.022, face(-0.01) + LIFT * 2.4], CORAL, 18, { isOpen: true });
      a.print("FOLD", 0.044, [-0.012, 0.104, face(0.02) + LIFT], ENAMEL, [-UP, 0, 0], 0.0036);
      for (const [y, long] of [[-0.088, 0.13], [-0.1, 0.1], [-0.112, 0.116]] as const) print(-0.088, -0.088 + long, y, y + 0.004, ENAMEL);
    });
    return a;
  },
  desk_bell: () => {
    const a = new Carver(9047, 0.04);
    a.good("bell", () => {
      a.lathe([[0.068, 0], [0.076, 0.003], [0.077, 0.012], [0.072, 0.018], [0.05, 0.021], [0, 0.021]], [0, 0, 0], IRON, 28, { ...GLOSSY, smooth: 45 });
      a.lathe([[0.056, 0.026], [0.067, 0.0245], [0.0685, 0.029], [0.066, 0.04], [0.058, 0.057], [0.043, 0.073], [0.024, 0.082], [0.012, 0.084]], [0, 0, 0], WHITE, 28, { ...POLISHED, smooth: 70 });
      a.cylinder(0.0065, 0.018, [0, 0, 0.082], BRASS, 0.001, 10, POLISHED);
      a.lathe([[0.006, 0.098], [0.013, 0.1], [0.0145, 0.104], [0.011, 0.109], [0, 0.1105]], [0, 0, 0], CORAL, 16, { ...GLOSSY, smooth: 60 });
    });
    return a;
  },
  soap_scale: () => {
    const a = new Carver(9048, 0.06);
    for (const x of SIDES) for (const y of SIDES) a.cylinder(0.014, 0.01, [x * 0.11, y * 0.08, 0], IRON, 0.002, 10);
    a.box([0.28, 0.22, 0.02], [0, 0, 0.019], IRON, 0.006, GLOSSY);
    a.box([0.262, 0.202, 0.11], [0, 0, 0.082], CORAL, 0.024, { ...GLOSSY, taper: 0.8 });
    a.at([0, -0.094, 0.084], [UP - 0.18, 0, 0], () => {
      a.lathe([[0.05, 0], [0.052, 0.006], [0.047, 0.01], [0.044, 0.006]], [0, 0, 0], BRASS, 28, { ...POLISHED, smooth: 50 });
      a.lathe([[0.0445, 0.006], [0, 0.0062]], [0, 0, 0], ENAMEL, 28, { isOpen: true });
      for (let i = 0; i < 21; i += 1) {
        const [angle, long] = [-2.3 + (i / 20) * 4.6, i % 5 ? 0.005 : 0.01];
        a.box([0.0016, long, 0.0008], [Math.sin(angle) * (0.041 - long / 2), Math.cos(angle) * (0.041 - long / 2), 0.0086], NAVY, 0, { turn: [0, 0, -angle] });
      }
      a.box([0.003, 0.036, 0.0012], [-0.009, 0.007, 0.0098], CORAL, 0, { turn: [0, 0, 0.9] });
      a.cylinder(0.005, 0.004, [0, 0, 0.0085], BRASS, 0.001, 10, POLISHED);
    });
    a.cylinder(0.018, 0.03, [0, 0, 0.134], BRASS, 0.003, 14, POLISHED);
    a.lathe([[0, 0.162], [0.05, 0.163], [0.12, 0.172], [0.152, 0.198], [0.16, 0.214], [0.1635, 0.213], [0.164, 0.218], [0.158, 0.22], [0.146, 0.2], [0.116, 0.18], [0, 0.17]], [0, 0, 0], BRASS, 34, { ...POLISHED, smooth: 60 });
    a.lathe([[0.075, 0.176], [0.05, 0.196], [0.022, 0.209], [0, 0.212]], [0.01, 0.006, 0], POWDERS[0], 16, { ...PAINTED, smooth: 60, isOpen: true });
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
      a.box([0.19, 0.075, 0.255], [0, 0, 0.1275], CORAL, 0.003);
      const front = -0.0375 - LIFT;
      a.quad(0.186, 0.082, [0, front, 0.071], 0xf4d06a);
      a.quad(0.186, 0.006, [0, front - LIFT / 2, 0.112], ENAMEL);
      a.at([0, front - LIFT / 2, 0.166], [UP, 0, 0], () => {
        a.lathe([[0.066, 0], [0, 0.0004]], [0, 0, 0], ENAMEL, 26, { isOpen: true });
        a.lathe([[0.059, LIFT / 2], [0, LIFT / 2 + 0.0004]], [0, 0, 0], 0x7fc0d8, 26, { isOpen: true });
      });
      a.print("FOAM", 0.044, [0, front - LIFT * 1.6, 0.166], ENAMEL, [0, 0, 0], 0.0046);
      for (const [x, z, r] of [[-0.062, 0.21, 0.012], [-0.04, 0.222, 0.007], [0.058, 0.206, 0.009], [0.07, 0.222, 0.005], [-0.066, 0.122, 0.006]] as const) a.at([x, front - LIFT * 1.2, z], [UP, 0, 0], () => a.lathe([[r, 0], [r * 0.7, 0.0008], [0, 0.0009]], [0, 0, 0], 0xf7fdff, 12, { isOpen: true }));
      a.print("FOR WHITES", 0.0145, [0, front - LIFT * 0.6, 0.082], PINE, [0, 0, 0], 0.0013);
      a.print("AND BRAVE COLOURS", 0.0105, [0, front - LIFT * 0.6, 0.06], PINE, [0, 0, 0], 0.001);
      for (const side of SIDES) {
        a.quad(0.06, 0.15, [side * (0.095 + LIFT), 0, 0.12], ENAMEL, { turn: [0, 0, side * UP] });
        for (let i = 0; i < 7; i += 1) a.quad(i % 3 === 2 ? 0.03 : 0.046, 0.003, [side * (0.095 + LIFT * 1.8), (i % 3 === 2 ? 0.008 : 0) * side, 0.178 - i * 0.017], NAVY, { turn: [0, 0, side * UP] });
      }
      a.quad(0.004, 0.07, [0, 0, 0.2555 + LIFT / 2], blend(CORAL, INK, 0.3), { turn: [-UP, 0, 0] });
      a.box([0.05, 0.006, 0.036], [0.066, -0.041, 0.2], DRUM_STEEL, 0.0015, { ...POLISHED, turn: [0.5, 0, 0] });
      a.quad(0.04, 0.028, [0.066, front - LIFT * 1.4, 0.196], INK);
    });
    return a;
  },
  rubber_duck: () => {
    const a = new Carver(9035, 0.05);
    a.good("duck", () => {
      const [yellow, orange] = [0xf6c83c, 0xe8743a] as const;
      const shine = { ...GLOSSY, smooth: 80 } as const;
      a.lathe([[0, 0.002], [0.036, 0.003], [0.052, 0.016], [0.0565, 0.036], [0.052, 0.058], [0.038, 0.074], [0.02, 0.083], [0, 0.085]], [0, 0, 0], yellow, 22, { ...shine, stretch: [1.32, 1, 1] });
      a.lathe([[0.017, 0], [0.014, 0.02], [0.007, 0.036], [0, 0.041]], [-0.056, 0, 0.05], yellow, 12, { ...shine, turn: [0, -0.85, 0], stretch: [0.7, 1.3, 1] });
      a.ball(0.0365, [0.04, 0, 0.107], yellow, 3, shine);
      for (const side of SIDES) {
        a.ball(0.03, [-0.012, side * 0.048, 0.05], blend(yellow, orange, 0.12), 2, { ...shine, stretch: [1.25, 0.42, 0.75], turn: [0, -0.35, side * 0.12] });
        a.ball(0.0085, [0.0665, side * 0.0175, 0.1185], 0xfffdf6, 2, shine);
        a.ball(0.0052, [0.0728, side * 0.0195, 0.1192], IRON, 2, shine);
      }
      a.ball(0.0165, [0.079, 0, 0.105], orange, 2, { ...shine, stretch: [1.15, 1.1, 0.36], turn: [0, 0.16, 0] });
      a.ball(0.014, [0.076, 0, 0.0985], blend(orange, INK, 0.18), 2, { ...shine, stretch: [1.05, 1, 0.34], turn: [0, -0.12, 0] });
      a.tube(curved([[0.034, 0, 0.142], [0.024, 0, 0.154], [0.012, 0, 0.152]], 3), 0.0045, yellow, 7, shine);
    });
    return a;
  },
  flat_iron: () => {
    const a = new Carver(9036, 0.06);
    a.good("iron", () => {
      const half = [[0.136, 0], [0.126, 0.014], [0.103, 0.031], [0.068, 0.047], [0.02, 0.058], [-0.04, 0.062], [-0.086, 0.06], [-0.1, 0.052], [-0.104, 0.03]] as const;
      const outline = [...half, ...half.slice(1).toReversed().map(([x, y]) => [x, -y] as const)];
      const sole = (size: number) => outline.map(([x, y]) => [x * size, y * size] as const);
      a.plate(sole(1), 0.012, [0, 0, 0], WHITE, 0.0025, POLISHED);
      a.plate(sole(0.92), 0.03, [0, 0, 0.012], CORAL, 0.008, GLOSSY);
      a.plate(sole(0.74), 0.018, [0, 0, 0.04], CORAL, 0.009, GLOSSY);
      a.lathe([[0.0195, 0], [0.0195, 0.008], [0.0165, 0.011], [0, 0.0115]], [0.03, 0, 0.056], ENAMEL, 18, { ...GLOSSY, smooth: 40 });
      a.box([0.003, 0.011, 0.0015], [0.03, 0.009, 0.0682], CORAL);
      a.tube(curved([[-0.078, 0, 0.05], [-0.086, 0, 0.09], [-0.066, 0, 0.12], [-0.02, 0, 0.125], [0.034, 0, 0.117], [0.062, 0, 0.09], [0.066, 0, 0.052]], 3), 0.0125, NAVY, 10, { ...GLOSSY, smooth: 80 });
      a.cylinder(0.0105, 0.03, [-0.088, 0, 0.066], IRON, 0.002, 10, { turn: [0, -UP, 0] });
      a.tube(curved([[-0.114, 0, 0.066], [-0.15, 0.012, 0.05], [-0.172, 0.05, 0.007], [-0.13, 0.108, 0.0055], [-0.055, 0.112, 0.0055], [-0.012, 0.09, 0.0055], [-0.045, 0.076, 0.0055]], 4), 0.004, ENAMEL, 6, { smooth: 80 });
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
    const round = 28;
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
