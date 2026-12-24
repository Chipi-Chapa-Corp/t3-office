import type { Carver } from "../carver.ts";
import { blend, type Vec } from "../sculptor.ts";
import { BRASS, CREAM, IRON, OAK, PAINTED, SIDES, TAU, UP, WALNUT, WHITE } from "../shopJoinery.ts";
import { curved, GLOSSY, INK, planks, POLISHED, screw } from "./fittings.ts";

const [BROTH, NOODLE, EGG, YOLK, PINK, NORI, SCALLION] = [0xb9762f, 0xf0d694, 0xfaf4e4, 0xf0a030, 0xe58aa8, 0x25332b, 0x7fa84a] as const;
const WIDTH = 1.5;

function noodles(a: Carver): void {
  for (let k = 0; k < 9; k += 1) {
    const [side, bow] = [-0.055 + k * 0.012, 0.02 * Math.sin(k * 1.7)];
    a.tube(curved([[side - 0.03, -0.082 + (k % 3) * 0.012, 0.078], [side + bow, -0.03, 0.088], [side - bow, 0.03, 0.089], [side + 0.03, 0.08 - (k % 2) * 0.014, 0.078]], 3), 0.0042, blend(NOODLE, OAK, (k % 3) * 0.09), 5, GLOSSY);
  }
}

export function ramenBowl(a: Carver, color: number): void {
  a.lathe([[0.046, 0], [0.05, 0.003], [0.049, 0.014], [0.085, 0.03], [0.116, 0.058], [0.132, 0.09], [0.13, 0.0935], [0.126, 0.092], [0.113, 0.066]], [0, 0, 0], color, 26, { ...GLOSSY, isOpen: true, smooth: 50 });
  a.lathe([[0.1262, 0.074], [0.1295, 0.081]], [0, 0, 0], CREAM, 26, { isOpen: true });
  a.lathe([[0.121, 0.078], [0, 0.08]], [0, 0, 0], BROTH, 24, { ...GLOSSY, isOpen: true });
  noodles(a);
  for (const [x, y, turn] of [[-0.062, -0.034, 0.4], [-0.07, 0.022, 1.1]] as const) a.at([x, y, 0.087], [0.25, -0.2, turn], () => {
    a.lathe([[0, -0.016], [0.018, -0.012], [0.026, 0], [0.024, 0.0045], [0, 0.005]], [0, 0, 0], EGG, 16, { ...GLOSSY, stretch: [1.25, 1, 1], smooth: 60 });
    a.lathe([[0.0145, 0.0048], [0.012, 0.0075], [0, 0.0085]], [0.003, 0, 0], YOLK, 14, { ...GLOSSY, isOpen: true, smooth: 70 });
  });
  a.at([0.05, 0.034, 0.088], [0.22, 0.1, 0], () => {
    a.cylinder(0.028, 0.009, [0, 0, 0], EGG, 0.0025, 18);
    a.tube(Array.from({ length: 15 }, (_, i): Vec => [Math.cos(i * 0.72) * (0.004 + i * 0.0011), Math.sin(i * 0.72) * (0.004 + i * 0.0011), 0.0095]), 0.002, PINK, 5);
  });
  for (const lean of [0, 0.022]) a.box([0.062, 0.0018, 0.075], [0.022 + lean, 0.084 + lean * 0.4, 0.105], NORI, 0, { turn: [-0.3, 0.12, 0.1 - lean * 4] });
  for (let k = 0; k < 9; k += 1) a.ring(0.0062, 0.0018, [0.03 + Math.cos(k * 2.4) * 0.008 * Math.sqrt(k), -0.044 + Math.sin(k * 2.4) * 0.008 * Math.sqrt(k), 0.0855 + (k % 3) * 0.002], blend(SCALLION, WHITE, (k % 3) * 0.18), 8, 4, [k % 2 ? 0.5 : 0.1, 0.3, 0]);
  for (const s of SIDES) a.tube([[0.072 + s * 0.006, -0.155, 0.101], [0.094 + s * 0.004, 0.125, 0.099]], 0.0034, WALNUT, 7, GLOSSY);
}

export function ramenFront(a: Carver): void {
  a.box([WIDTH, 0.26, 0.9], [0, 0.23, 0.45], blend(WALNUT, IRON, 0.35), 0.004);
  planks(a, 11, [WIDTH - 0.09, 0.024, 0.62], [0, 0.092, 0.49], blend(WALNUT, OAK, 0.4));
  for (const s of SIDES) {
    a.box([0.05, 0.3, 0.88], [s * (WIDTH / 2 - 0.02), 0.215, 0.46], WALNUT, 0.006);
    a.box([0.02, 0.05, 0.05], [s * 0.6, 0.06, 0.2], BRASS, 0.004, POLISHED);
    for (const z of [0.23, 0.76]) screw(a, [s * (WIDTH / 2 - 0.02), 0.064, z]);
  }
  a.box([WIDTH - 0.08, 0.034, 0.07], [0, 0.084, 0.835], 0xb83c30, 0.007, GLOSSY);
  a.box([WIDTH - 0.08, 0.034, 0.05], [0, 0.084, 0.165], WALNUT, 0.007);
  a.box([WIDTH - 0.06, 0.28, 0.13], [0, 0.22, 0.065], IRON, 0.005);
  a.tube([[-0.69, 0.022, 0.2], [0.69, 0.022, 0.2]], 0.017, BRASS, 12, POLISHED);
  for (const s of SIDES) a.ball(0.024, [s * 0.69, 0.022, 0.2], BRASS, 2, POLISHED);
  a.box([WIDTH + 0.02, 0.42, 0.018], [0, 0.13, 0.905], WHITE, 0.006, PAINTED);
  for (const [i, y] of [-0.047, 0.12, 0.287].entries()) a.box([WIDTH + 0.04, 0.165, 0.052], [0, y, 0.934], blend(OAK, i % 2 ? WALNUT : WHITE, 0.08), 0.006);
  a.lathe([[0.03, 0], [0.034, 0.004], [0.036, 0.1], [0.033, 0.103], [0.031, 0.095], [0.03, 0.03]], [0.25, 0.27, 0.96], INK, 14, { ...GLOSSY, isOpen: true, smooth: 40 });
  for (let k = 0; k < 7; k += 1) a.tube([[0.25 + Math.cos(k * 2.4) * 0.012, 0.27 + Math.sin(k * 2.4) * 0.012, 0.97], [0.25 + Math.cos(k * 2.4) * 0.03, 0.27 + Math.sin(k * 2.4) * 0.03, 1.15 + (k % 3) * 0.006]], 0.0032, k % 2 ? OAK : WALNUT, 5);
  a.lathe([[0.022, 0], [0.026, 0.006], [0.026, 0.05], [0.014, 0.072], [0.013, 0.084], [0.017, 0.086], [0.017, 0.1], [0, 0.104]], [-0.25, 0.27, 0.96], 0x6b2a1e, 14, { ...GLOSSY, smooth: 45 });
  a.quad(0.02, 0.022, [-0.25, 0.243, 0.988], CREAM);
}
