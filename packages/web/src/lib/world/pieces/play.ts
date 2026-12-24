import type { Carver } from "../carver.ts";
import { PAINT } from "../paints.ts";
import { blend } from "../sculptor.ts";
import { SWING_ROPE } from "../seatPoses.ts";
import { SIDES, STEEL, UP, WHITE } from "../shopJoinery.ts";
import { curved, GLOSSY, POLISHED } from "./fittings.ts";

const { orange, navy, ink } = PAINT;
const HEMP = 0xc9ae7c;
const BEAM = 2.4;
const HOOKS = [-0.7, 0.7] as const;

export function swingFrame(a: Carver): void {
  a.tube([[-1.6, 0, BEAM], [1.6, 0, BEAM]], 0.062, navy, 16, GLOSSY);
  for (const x of [-1.5, 1.5]) {
    const outward = Math.sign(x);
    a.tube([[x + outward * 0.1, 0, BEAM], [x + outward * 0.108, 0, BEAM]], 0.068, blend(navy, WHITE, 0.15), 16, GLOSSY);
    a.tube([[x - 0.062, 0, BEAM], [x + 0.062, 0, BEAM]], 0.077, orange, 16, GLOSSY);
    a.tube([[x, -0.42, 1.06], [x, 0.42, 1.06]], 0.024, orange, 10, GLOSSY);
    for (const s of SIDES) {
      a.tube([[x, s * 0.75, 0], [x, s * 0.02, 2.36]], 0.043, orange, 14, GLOSSY);
      a.tube([[x, s * 0.755, -0.01], [x, s * 0.725, 0.09]], 0.052, 0x2a2d33, 14);
      a.lathe([[0.15, 0], [0.145, 0.016], [0.07, 0.024]], [x, s * 0.75, 0], 0xb3ada2, 16, { isOpen: true });
      a.cylinder(0.014, 0.02, [x + outward * 0.02, s * 0.1, 2.24], STEEL, 0.003, 6, { ...POLISHED, turn: [0, outward * UP, 0] });
      a.ring(0.045, 0.006, [x, s * 0.425, 1.06], blend(orange, WHITE, 0.2), 14, 6, [UP - s * 0.31, 0, 0]);
    }
  }
  for (const hook of HOOKS) for (const s of SIDES) {
    const x = hook + s * SWING_ROPE;
    a.tube([[x - 0.02, 0, BEAM], [x + 0.02, 0, BEAM]], 0.07, STEEL, 16, POLISHED);
    a.ring(0.019, 0.0055, [x, 0, BEAM - 0.083], STEEL, 14, 7, [UP, 0, 0]);
  }
}

export function swingSeat(a: Carver): void {
  for (const s of SIDES) {
    const x = s * SWING_ROPE;
    a.tube([[x, 0, 2.31], [x, 0, 0.62]], 0.0105, HEMP, 9);
    for (const [low, high] of [[2.18, 2.27], [0.7, 0.8]] as const) for (let k = 0; k < 9; k += 1) a.ring(0.0115, 0.0036, [x, 0, low + ((high - low) * k) / 8], blend(HEMP, 0x7a5a34, k % 2 ? 0.35 : 0.1), 10, 5, [0.25, 0, 0]);
    a.tube(curved([[x, 0, 2.27], [x - 0.02, 0, 2.3], [x, 0, 2.327], [x + 0.02, 0, 2.3], [x, 0, 2.27]], 4), 0.0095, HEMP, 8);
    a.ball(0.024, [x, 0, 0.535], HEMP, 1, { stretch: [1, 1, 0.8] });
    a.tube(curved([[x, 0, 0.53], [x + s * 0.004, 0.004, 0.5], [x + s * 0.012, 0.008, 0.475]], 3), 0.009, HEMP, 8);
    a.cylinder(0.021, 0.003, [x, 0, 0.603], STEEL, 0.001, 14, POLISHED);
    a.box([0.018, 0.236, 0.044], [s * 0.301, 0, 0.58], 0xffffff, 0.006, { paint: true });
  }
  const outline = [[-0.29, -0.12], [0.29, -0.12], [0.29, 0.12], [-0.29, 0.12]] as const;
  a.plate(outline, 0.042, [0, 0, 0.5595], 0xffffff, 0.01, { paint: true });
  a.plate([[-0.17, -0.085], [-0.1, -0.104], [0.1, -0.104], [0.17, -0.085], [0.19, 0], [0.17, 0.085], [0.1, 0.104], [-0.1, 0.104], [-0.17, 0.085], [-0.19, 0]], 0.0015, [0, 0, 0.6015], 0xd8b88c);
  for (const y of [-0.05, 0, 0.05]) a.box([0.3, 0.003, 0.001], [0, y, 0.6032], 0xb18a5c);
}

export function duck(a: Carver): void {
  const [yellow, bill] = [0xffcb3d, 0xf07a30];
  const crease = blend(yellow, orange, 0.55);
  a.ball(0.42, [0, 0.06, 0.36], yellow, 3, { ...GLOSSY, stretch: [1, 1.2, 0.8] });
  a.ball(0.29, [0, -0.24, 0.86], yellow, 3, GLOSSY);
  a.lathe([[0.262, 0.6], [0.236, 0.64], [0.234, 0.665], [0.26, 0.71]], [0, -0.2, 0], yellow, 32, { ...GLOSSY, isOpen: true, smooth: 80 });
  a.ball(0.17, [0, 0.5, 0.54], yellow, 3, { ...GLOSSY, stretch: [0.86, 1.25, 0.72], turn: [0.75, 0, 0] });
  a.ball(0.06, [0, -0.17, 1.145], yellow, 2, { ...GLOSSY, stretch: [0.7, 1.7, 0.8], turn: [0.6, 0, 0] });
  for (const s of SIDES) {
    a.at([s * 0.39, 0.12, 0.42], [-0.3, 0, s * 0.12], () => {
      a.ball(0.23, [0, 0, 0], blend(yellow, orange, 0.12), 3, { ...GLOSSY, stretch: [0.34, 1.18, 0.7] });
      for (const [k, tone] of [0.2, 0.3].entries()) a.ball(0.14, [s * (0.028 + k * 0.012), 0.13 + k * 0.05, 0.05 - k * 0.07], blend(yellow, orange, tone), 2, { ...GLOSSY, stretch: [0.34, 1.05, 0.42], turn: [0.35, 0, 0] });
    });
    a.at([s * 0.128, -0.488, 0.94], [0.12, 0, s * 0.3], () => {
      a.ball(0.056, [0, 0, 0], WHITE, 2, { ...GLOSSY, stretch: [0.85, 0.35, 1.15] });
      a.ball(0.038, [0, -0.012, -0.004], ink, 2, { ...GLOSSY, stretch: [0.9, 0.35, 1.15] });
      a.ball(0.0115, [s * -0.012, -0.026, 0.018], WHITE, 1, { stretch: [1, 0.5, 1] });
      a.tube(curved([[-0.036, 0.004, 0.074], [0, -0.004, 0.088], [0.036, 0.004, 0.074]], 4), 0.006, crease, 6);
    });
    a.ball(0.0085, [s * 0.036, -0.612, 0.857], blend(bill, ink, 0.6), 1, { stretch: [1, 1.4, 0.6] });
    a.ball(0.06, [s * 0.2, -0.43, 0.83], blend(yellow, 0xf08a6a, 0.45), 2, { stretch: [0.9, 0.32, 0.6], turn: [0, 0, s * 0.62] });
  }
  a.lathe([[0, 0], [0.09, 0.002], [0.135, 0.012], [0.145, 0.026], [0.12, 0.044], [0.07, 0.062], [0, 0.07]], [0, -0.53, 0.815], bill, 24, { ...GLOSSY, stretch: [1, 0.92, 1], turn: [-0.12, 0, 0], smooth: 60 });
  a.lathe([[0, -0.052], [0.06, -0.048], [0.1, -0.03], [0.118, -0.006], [0.1, 0], [0, 0]], [0, -0.515, 0.805], blend(bill, ink, 0.1), 24, { ...GLOSSY, stretch: [1, 0.9, 1], turn: [0.08, 0, 0], smooth: 60 });
}
