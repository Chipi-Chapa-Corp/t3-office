import { Carver } from "../carver.ts";
import { blend, GLOW_CODE, type Vec } from "../sculptor.ts";
import { BRASS, CREAM, IRON, LIT, SIDES, TAU, UP, WHITE } from "../shopJoinery.ts";
import { arc, curved, GLOSSY, POLISHED } from "./fittings.ts";

const WARM = 0xffe6b4;
const LACQUERED = 0x2a1a18;

function flex(a: Carver, drop: number): void {
  a.lathe([[0.012, -0.05], [0.014, -0.046], [0.03, -0.03], [0.05, -0.016], [0.054, -0.006], [0.054, 0]], [0, 0, 0], IRON, 16, { ...GLOSSY, smooth: 50 });
  a.tube([[0, 0, -0.045], [0, 0, -drop]], 0.004, 0x1d1f24, 7);
  a.lathe([[0.007, -drop], [0.0095, -drop + 0.006], [0.0075, -drop + 0.03], [0.004, -drop + 0.036]], [0, 0, 0], IRON, 10, { smooth: 40 });
}

export function hanging(drop: number, draw: (a: Carver) => void): () => Carver {
  return () => {
    const a = new Carver(400, 0);
    a.closeUp(() => flex(a, drop), () => {
      a.cylinder(0.05, 0.03, [0, 0, -0.03], IRON, 0, 8);
      a.box([0.012, 0.012, drop], [0, 0, -drop / 2], IRON);
    });
    a.at([0, 0, -drop], [0, 0, 0], () => draw(a));
    return a;
  };
}

export function lampDome(a: Carver): void {
  a.closeUp(() => {
    a.lathe([[0.211, -0.158], [0.207, -0.13], [0.19, -0.095], [0.155, -0.055], [0.105, -0.02], [0.06, 0.004], [0.044, 0.014]], [0, 0, 0], WHITE, 28, { isOpen: true, smooth: 70, paint: true });
    a.lathe([[0.041, 0.008], [0.1, -0.026], [0.15, -0.061], [0.185, -0.1], [0.203, -0.133], [0.207, -0.158]], [0, 0, 0], 0xf6f0e2, 28, { ...GLOSSY, isOpen: true, smooth: 70 });
    a.ring(0.2095, 0.0045, [0, 0, -0.159], IRON, 28, 7);
    a.lathe([[0.046, 0.011], [0.05, 0.016], [0.046, 0.024], [0.034, 0.03], [0.034, 0.05], [0.028, 0.056], [0.01, 0.06]], [0, 0, 0], BRASS, 16, { ...POLISHED, smooth: 35 });
    for (let k = 0; k < 3; k += 1) a.cylinder(0.0045, 0.008, [Math.cos(k * 2.0944) * 0.032, Math.sin(k * 2.0944) * 0.032, 0.04], BRASS, 0.001, 8, { ...POLISHED, turn: [0, UP, k * 2.0944] });
    a.cylinder(0.021, 0.045, [0, 0, -0.045], CREAM, 0.003, 12, GLOSSY);
    a.lathe([[0, -0.152], [0.022, -0.147], [0.038, -0.13], [0.043, -0.112], [0.037, -0.09], [0.022, -0.066], [0.0155, -0.046]], [0, 0, 0], WARM, 16, { ...LIT, isOpen: true });
  }, () => {
    a.lathe([[0.21, 0], [0.2, 0.05], [0.09, 0.16], [0.03, 0.2]], [0, 0, -0.16], WHITE, 14, { smooth: 50, paint: true });
    a.ball(0.065, [0, 0, -0.13], WARM, 1, LIT);
  });
}

export function lampGlobe(a: Carver): void {
  a.closeUp(() => {
    const rows = Array.from({ length: 17 }, (_, row) => {
      const angle = -UP + (row / 16) * (TAU / 2 - 0.42);
      return arc(Math.max(0.0005, Math.cos(angle) * 0.15), 0, TAU, 28).map(([x, y]): Vec => [x, y, -0.13 + Math.sin(angle) * 0.15]);
    });
    a.sheet(rows, [0, 0, -0.13], (row) => ({ color: blend(0xffefd2, 0xd9b684, (Math.abs(row - 7.5) / 8) ** 2), code: GLOW_CODE }), 80);
    a.lathe([[0.064, -0.004], [0.069, 0], [0.069, 0.016], [0.061, 0.022], [0.04, 0.03], [0.022, 0.034], [0.018, 0.05], [0.009, 0.056]], [0, 0, 0], BRASS, 20, { ...POLISHED, smooth: 35 });
    for (let k = 0; k < 3; k += 1) {
      const [x, y] = [Math.cos(k * 2.0944), Math.sin(k * 2.0944)];
      a.tube([[x * 0.066, y * 0.066, 0.008], [x * 0.084, y * 0.084, 0.008]], 0.0025, BRASS, 6, POLISHED);
      a.ball(0.0065, [x * 0.086, y * 0.086, 0.008], BRASS, 1, POLISHED);
    }
  }, () => a.ball(0.15, [0, 0, -0.13], 0xffeccc, 2, LIT));
}

export function lampNeon(a: Carver): void {
  a.closeUp(() => {
    a.box([0.98, 0.075, 0.028], [0, 0, 0.026], IRON, 0.008, GLOSSY);
    a.box([0.2, 0.05, 0.024], [0.18, 0, 0.05], blend(IRON, WHITE, 0.15), 0.005);
    for (const [y, color] of [[-0.05, 0xf07ab8], [0.05, 0x54d8d0]] as const) {
      a.tube(curved([[-0.43, y * 0.3, 0.012], [-0.445, y, 0.004], [-0.4, y, -0.004], [0, y, -0.004], [0.4, y, -0.004], [0.445, y, 0.004], [0.43, y * 0.3, 0.012]], 4), 0.0095, color, 10, LIT);
      a.tube([[-0.39, y, -0.004], [0.39, y, -0.004]], 0.0045, WHITE, 6, LIT);
      for (const s of SIDES) {
        a.cylinder(0.0125, 0.03, [s * 0.43, y * 0.3, 0.006], CREAM, 0.003, 10);
        a.tube(curved([[s * 0.43, y * 0.3, 0.03], [s * 0.36, y * 0.4, 0.052], [s * 0.18, y * 0.2, 0.05]], 3), 0.0025, 0x1d1f24, 5);
      }
      for (const x of [-0.24, 0.02, 0.27]) {
        a.cylinder(0.004, 0.022, [x, y * 0.72, -0.006], 0xdfe8ec, 0, 7);
        a.ring(0.0115, 0.0022, [x, y, -0.004], 0xdfe8ec, 10, 5, [0, UP, 0]);
      }
    }
  }, () => {
    a.box([0.9, 0.04, 0.03], [0, -0.05, 0], 0xf07ab8, 0, LIT);
    a.box([0.9, 0.04, 0.03], [0, 0.05, 0], 0x54d8d0, 0, LIT);
  });
}

export function lanternRed(a: Carver): void {
  const [paper, rib] = [0xe0442f, 0xa3261c];
  const widthAt = (z: number) => 0.078 + 0.112 * Math.sqrt(Math.max(0, 1 - ((z + 0.21) / 0.2) ** 2));
  a.closeUp(() => {
    const ribs = 11;
    for (let i = 0; i < ribs; i += 1) {
      const [low, high] = [-0.4 + (i / ribs) * 0.38, -0.4 + ((i + 1) / ribs) * 0.38];
      const middle = (low + high) / 2;
      a.lathe([[widthAt(low), low], [widthAt(middle) - 0.004, middle], [widthAt(high), high]], [0, 0, 0], blend(paper, 0xffa458, 0.45 * (1 - ((middle + 0.21) / 0.2) ** 2)), 24, { ...LIT, isOpen: true });
      if (i > 0) a.ring(widthAt(low), 0.0022, [0, 0, low], rib, 24, 5);
    }
    for (const [z, up] of [[-0.42, 1], [-0.02, -1]] as const) {
      a.lathe([[0.082, -0.012], [0.088, -0.009], [0.088, 0.009], [0.082, 0.012], [0.05, 0.012]], [0, 0, z], LACQUERED, 20, { ...GLOSSY, smooth: 35 });
      a.ring(0.0885, 0.0022, [0, 0, z + up * 0.004], BRASS, 20, 5);
    }
    for (const [y, turn] of [[-1, 0], [1, UP * 2]] as const) a.at([0, 0, -0.205], [0, 0, turn], () => {
      a.ring(0.052, 0.0032, [0, -0.187, 0], 0xf3cf7a, 20, 5, [UP, 0, 0]);
      for (const [w, h, x, z] of [[0.05, 0.007, 0, 0.02], [0.062, 0.007, 0, -0.022], [0.007, 0.046, 0, 0], [0.034, 0.006, 0, 0]] as const) a.box([w, 0.004, h], [x, -0.192, z], 0xf3cf7a, 0, { turn: [0, y * 0.04, 0] });
    });
    a.tube([[0, 0, -0.43], [0, 0, -0.475]], 0.003, BRASS, 6);
    a.ball(0.013, [0, 0, -0.478], BRASS, 1, POLISHED);
    a.lathe([[0.011, 0], [0.017, -0.012], [0.014, -0.02], [0.019, -0.075], [0.013, -0.076]], [0, 0, -0.487], 0xc23a2a, 12, { smooth: 40 });
    a.ring(0.0165, 0.0025, [0, 0, -0.505], BRASS, 12, 5);
    for (let k = 0; k < 10; k += 1) a.tube([[Math.cos(k * 0.6283) * 0.0155, Math.sin(k * 0.6283) * 0.0155, -0.508], [Math.cos(k * 0.6283) * 0.02, Math.sin(k * 0.6283) * 0.02, -0.568 - (k % 3) * 0.004]], 0.002, 0xa3261c, 4);
  }, () => {
    a.lathe([[0.08, 0], [0.17, 0.08], [0.19, 0.2], [0.17, 0.32], [0.08, 0.4]], [0, 0, -0.4], paper, 12, { smooth: 60, glow: true });
    for (const z of [-0.42, -0.02]) a.cylinder(0.085, 0.03, [0, 0, z], IRON, 0, 10);
    a.box([0.02, 0.02, 0.14], [0, 0, -0.49], BRASS);
  });
}

export function chandelier(a: Carver): void {
  a.closeUp(() => {
    for (let k = 0; k < 5; k += 1) a.ring(0.009, 0.0022, [0, 0, 0.05 - k * 0.0135], BRASS, 10, 5, [UP, 0, k % 2 ? UP : 0]);
    a.lathe([[0, -0.24], [0.013, -0.234], [0.016, -0.22], [0.009, -0.21], [0.03, -0.19], [0.046, -0.16], [0.04, -0.135], [0.018, -0.115], [0.013, -0.09], [0.024, -0.075], [0.026, -0.06], [0.012, -0.045], [0.01, -0.01], [0, -0.004]], [0, 0, 0], BRASS, 16, { ...POLISHED, smooth: 50 });
    for (let k = 0; k < 6; k += 1) {
      a.at([0, 0, 0], [0, 0, (k / 6) * TAU], () => {
        a.tube(curved([[0.03, 0, -0.14], [0.09, 0, -0.2], [0.18, 0, -0.215], [0.27, 0, -0.18], [0.3, 0, -0.112]], 4), 0.0075, BRASS, 8, POLISHED);
        a.tube(curved([[0.02, 0, -0.07], [0.08, 0, -0.05], [0.12, 0, -0.1], [0.09, 0, -0.13], [0.075, 0, -0.105]], 3), 0.004, BRASS, 6, POLISHED);
        a.lathe([[0.006, -0.116], [0.03, -0.106], [0.036, -0.1], [0.033, -0.099], [0.012, -0.105]], [0.3, 0, 0], BRASS, 14, { ...POLISHED, smooth: 40 });
        a.lathe([[0.0125, -0.104], [0.0125, -0.028], [0.009, -0.022], [0, -0.024]], [0.3, 0, 0], CREAM, 12);
        a.tube([[0.312, 0.003, -0.03], [0.3135, 0.004, -0.06]], 0.0032, CREAM, 6);
        a.lathe([[0, -0.022], [0.0095, -0.008], [0.011, 0.006], [0.006, 0.026], [0, 0.045]], [0.3, 0, 0], 0xffe0a0, 10, { ...LIT, smooth: 60 });
        for (const [x, z] of [[0.18, -0.225], [0.3, -0.12], [0.24, -0.208]] as const) {
          a.ball(0.0045, [x, 0, z - 0.004], BRASS, 1, POLISHED);
          a.lathe([[0, z - 0.052], [0.0125, z - 0.034], [0.004, z - 0.01]], [x, 0, 0], 0xe8f0f4, 6, { ...GLOSSY, smooth: 5 });
        }
      });
    }
  }, () => {
    a.lathe([[0, 0], [0.05, 0.06], [0.03, 0.18]], [0, 0, -0.2], BRASS, 9);
    for (let k = 0; k < 6; k += 1) {
      const [x, y] = [Math.cos((k / 6) * TAU), Math.sin((k / 6) * TAU)];
      a.tube([[0, 0, -0.12], [x * 0.16, y * 0.16, -0.2], [x * 0.3, y * 0.3, -0.1]], 0.012, BRASS, 5);
      a.cylinder(0.014, 0.08, [x * 0.3, y * 0.3, -0.1], CREAM, 0, 6);
      a.ball(0.03, [x * 0.3, y * 0.3, 0.01], 0xffe0a0, 1, { glow: true, stretch: [1, 1, 1.5] });
      a.ball(0.022, [x * 0.2, y * 0.2, -0.28], 0xe8f0f4, 1);
    }
  });
}
