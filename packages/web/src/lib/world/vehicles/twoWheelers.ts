import { Carver } from "../carver.ts";
import type { Vec } from "../sculptor.ts";
import { CHROME, CREAM, mirror, PAINTED, spot } from "./bodyPlan.ts";
import { LEG, SHIN, THIGH, TWO_WHEELERS, type TwoWheelerName } from "./catalog.ts";
import { carveSitter, type Person, type Sitting, TOWNSPEOPLE } from "./people.ts";
import { LENS, SIDES, STOP, TURN } from "./trim.ts";

const UP = Math.PI / 2;
const RUBBER_COLOR = 0x2c2d33;
const STEEL = 0xb9bfc6;
const WICKER = 0xc99a5e;
const LEATHER = 0x8a5434;
const SHOE = 0x3a2c28;

const RIDERS: Readonly<Record<TwoWheelerName, { readonly who: Person; readonly sitting: Omit<Sitting, "side" | "size"> }>> = {
  cyclist_student: { who: TOWNSPEOPLE.student, sitting: { ahead: -0.21, hip: 0.96, hands: [0.2, 1.06, 0.27], lean: 0.2 } },
  cyclist_nurse: { who: TOWNSPEOPLE.nurse, sitting: { ahead: -0.21, hip: 0.96, hands: [0.2, 1.06, 0.27], lean: 0.1 } },
  cyclist_professor: { who: TOWNSPEOPLE.professor, sitting: { ahead: -0.21, hip: 0.96, hands: [0.2, 1.06, 0.27], lean: 0.05 } },
  cargo_father: { who: TOWNSPEOPLE.father, sitting: { ahead: -0.54, hip: 0.95, hands: [-0.1, 1.08, 0.27], lean: 0.12 } },
  scooter_diva: { who: { ...TOWNSPEOPLE.diva, hat: { kind: "helmet", color: 0xf0e2c4 }, scarf: 0xd9534a }, sitting: { ahead: -0.2, hip: 0.77, hands: [0.36, 0.98, 0.25], lean: 0.04 } },
};

function carveBackpack(a: Carver, { ahead, hip, lean }: Omit<Sitting, "side" | "size">, color: number): void {
  a.at(spot(ahead - 0.22 + lean * 0.25, 0, hip + 0.28), [lean, 0, 0], () => {
    a.box([0.29, 0.15, 0.38], [0, 0, 0], color, 0.05);
    a.box([0.22, 0.05, 0.16], [0, 0.08, -0.06], 0xf4e6c8, 0.02);
  });
}

const line = (path: readonly Vec[]) => [path, path.map(mirror)] as const;

function carveCargoBike(a: Carver, isFar: boolean): void {
  const sides = isFar ? 4 : 8;
  const paint = { paint: true, smooth: 70 } as const;
  a.tube([spot(-0.41, 0, 0.27), spot(-0.56, 0, 0.76)], 0.02, 0xffffff, sides, paint);
  a.tube([spot(-0.56, 0, 0.74), spot(-0.16, 0, 0.8)], 0.018, 0xffffff, sides, paint);
  a.tube([spot(-0.41, 0, 0.27), spot(-0.16, 0, 0.72)], 0.02, 0xffffff, sides, paint);
  a.tube([spot(-0.14, 0, 0.58), spot(-0.2, 0, 0.98)], 0.022, 0xffffff, sides, paint);
  a.tube([spot(-0.41, 0, 0.27), spot(-0.05, 0, 0.24), spot(0.62, 0, 0.24), spot(0.72, 0, 0.62)], 0.025, 0xffffff, sides, paint);
  for (const s of SIDES) {
    a.tube([spot(-0.41, s * 0.03, 0.27), spot(-0.86, s * 0.06, 0.3)], 0.011, 0xffffff, 6, paint);
    a.tube([spot(-0.56, s * 0.02, 0.72), spot(-0.86, s * 0.06, 0.3)], 0.01, 0xffffff, 6, paint);
    a.tube([spot(0.7, s * 0.05, 0.66), spot(0.98, s * 0.06, 0.3)], 0.014, 0xffffff, 6, paint);
  }
  a.tube([spot(-0.2, 0, 0.98), spot(-0.2, 0, 1.06)], 0.014, STEEL, 6);
  for (const path of line([spot(-0.2, 0, 1.06), spot(-0.18, 0.18, 1.08), spot(-0.12, 0.28, 1.06)])) a.tube(path, 0.012, STEEL, 6);
  for (const s of SIDES) a.tube([spot(-0.15, s * 0.24, 1.07), spot(-0.08, s * 0.285, 1.055)], 0.018, LEATHER, 6);
  a.tube([spot(-0.56, 0, 0.74), spot(-0.6, 0, 0.88)], 0.013, STEEL, 6);
  a.ball(0.1, spot(-0.64, 0, 0.9), LEATHER, isFar ? 1 : 2, { stretch: [1.1, 1.25, 0.4] });
  const wood = 0xcf9a5b;
  a.box([0.6, 0.66, 0.03], spot(0.3, 0, 0.3), 0x8a5f3a, 0.005);
  for (const s of SIDES) a.box([0.022, 0.7, 0.34], spot(0.3, s * 0.3, 0.47), wood, 0.008, { turn: [0, s * 0.09, 0] });
  a.box([0.62, 0.022, 0.34], spot(0.65, 0, 0.47), wood, 0.008, { turn: [0.09, 0, 0] });
  a.box([0.62, 0.022, 0.38], spot(-0.05, 0, 0.49), wood, 0.008);
  a.box([0.04, 0.02, 0.05], spot(-0.96, 0, 0.66), STOP.color, 0.008, { code: STOP.code });
  a.cylinder(0.04, 0.05, spot(0.67, 0, 0.72), LENS.color, 0.01, 8, { turn: [UP, 0, 0], code: LENS.code });
  if (isFar) {
    a.box([0.5, 0.5, 0.2], spot(0.3, 0, 0.66), 0xdba05a, 0.05);
    return;
  }
  a.at(spot(0.12, 0.05, 0.62), [0, 0, 0], () => {
    a.lathe([[0.1, -0.24], [0.13, -0.1], [0.13, 0.04], [0.07, 0.14]], [0, 0.02, 0.06], 0xb9713c, 10, { smooth: 70, stretch: [1, 1.1, 1] });
    a.ball(0.095, [0, -0.06, 0.26], 0xc98046, 2, { stretch: [1, 1.1, 0.95] });
    a.ball(0.05, [0, -0.16, 0.235], 0xf2e3cd, 2, { stretch: [0.85, 1.4, 0.8] });
    a.ball(0.019, [0, -0.228, 0.25], RUBBER_COLOR, 1);
    for (const s of SIDES) {
      a.ball(0.045, [s * 0.09, -0.02, 0.27], 0x8f5228, 1, { stretch: [0.45, 0.9, 1.6] });
      a.ball(0.013, [s * 0.036, -0.145, 0.285], RUBBER_COLOR, 1);
    }
    a.cylinder(0.098, 0.03, [0, 0, 0.15], 0xd9534a, 0.008, 10);
  });
  a.box([0.34, 0.24, 0.2], spot(0.46, -0.06, 0.42), WICKER, 0.03);
  for (const [i, tint] of [0xe9605a, 0xf4b24a, 0xf6eedc, 0xe98b7e].entries()) {
    const [ahead, side] = [0.4 + (i % 2) * 0.1, -0.13 + (i >> 1) * 0.13];
    a.tube([spot(ahead, side, 0.5), spot(ahead, side * 1.2, 0.72)], 0.006, 0x5f8f5a, 3);
    a.ball(0.045, spot(ahead, side * 1.2, 0.74), tint, 1, { stretch: [1, 1, 0.75] });
  }
  for (const [ahead, turn] of [[0.42, 0.2], [0.5, -0.15]] as const) a.cylinder(0.032, 0.42, spot(ahead, 0.16, 0.44), 0xd9a05a, 0.012, 7, { turn: [0.2, turn, 0] });
}

function carveScooter(a: Carver, isFar: boolean): void {
  const rows = isFar ? 4 : 9;
  const inside = spot(0, 0, 0.45);
  const shield = Array.from({ length: rows + 1 }, (_, i) => {
    const t = i / rows;
    const up = 0.27 + t * 0.55;
    const half = 0.2 + Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62) * 0.085 - Math.max(0, t - 0.75) * 0.5;
    const ahead = 0.4 - t * 0.09;
    return [-1, -0.8, -0.4, 0, 0.4, 0.8, 1].map((share) => spot(ahead + 0.1 * (1 - share * share), half * share, up));
  });
  a.sheet(shield, inside, () => PAINTED, 60);
  a.sheet(shield.map((row) => row.map(([x, y, z]): Vec => [x * 0.97, y + 0.018, z])), spot(3, 0, 0.45), () => CREAM, 60);
  a.box([0.42, 0.52, 0.04], spot(0.18, 0, 0.27), 0xffffff, 0.015, { paint: true });
  for (const s of [-0.1, 0, 0.1]) a.box([0.03, 0.44, 0.012], spot(0.18, s, 0.295), RUBBER_COLOR);
  a.lathe([[0.02, 0], [0.13, 0.02], [0.2, 0.14], [0.215, 0.28], [0.19, 0.38], [0.12, 0.42]], spot(-0.46, 0, 0.28), 0xffffff, isFar ? 7 : 16, { stretch: [0.86, 1.95, 1], smooth: 70, paint: true });
  for (const s of SIDES) a.ball(0.15, spot(-0.52, s * 0.15, 0.44), 0xffffff, isFar ? 1 : 3, { stretch: [0.55, 1.75, 1.05], paint: true });
  a.ball(0.18, spot(-0.34, 0, 0.73), LEATHER, isFar ? 1 : 2, { stretch: [0.82, 1.7, 0.28] });
  a.ball(0.17, spot(0.63, 0, 0.33), 0xffffff, isFar ? 1 : 2, { stretch: [0.5, 1.15, 0.72], paint: true });
  a.tube([spot(0.63, 0.06, 0.22), spot(0.5, 0.03, 0.5), spot(0.38, 0, 0.94)], 0.024, STEEL, 6);
  a.ball(0.085, spot(0.4, 0, 0.98), 0xffffff, isFar ? 1 : 2, { stretch: [1.25, 1.05, 0.95], paint: true });
  a.cylinder(0.058, 0.02, spot(0.475, 0, 0.98), LENS.color, 0.006, isFar ? 6 : 12, { turn: [UP, 0, 0], code: LENS.code });
  for (const s of SIDES) {
    a.tube([spot(0.4, s * 0.06, 0.98), spot(0.36, s * 0.31, 1)], 0.014, STEEL, 6);
    a.tube([spot(0.365, s * 0.21, 0.995), spot(0.355, s * 0.32, 1)], 0.021, RUBBER_COLOR, 6);
    const turn = s > 0 ? TURN.left : TURN.right;
    a.ball(0.026, spot(0.44, s * 0.22, 0.62), turn.color, 1, { code: turn.code });
    a.ball(0.026, spot(-0.82, s * 0.17, 0.5), turn.color, 1, { code: turn.code });
    a.tube([spot(-0.16, s * 0.1, 0.8), spot(0.18, s * 0.12, 0.8), spot(0.2, s * 0.11, 0.38)], 0.062, 0xe7dcc6, 7);
    a.box([0.08, 0.2, 0.06], spot(0.25, s * 0.11, 0.33), 0xc94b3e, 0.02);
    if (isFar) continue;
    a.tube([spot(0.38, s * 0.24, 1), spot(0.3, s * 0.36, 1.2)], 0.007, CHROME.color, 4, { code: CHROME.code });
    a.cylinder(0.05, 0.012, spot(0.3, s * 0.36, 1.21), CHROME.color, 0.004, 10, { turn: [UP, 0, 0], code: CHROME.code });
  }
  a.box([0.09, 0.03, 0.05], spot(-0.87, 0, 0.55), STOP.color, 0.012, { code: STOP.code });
  a.box([0.16, 0.012, 0.1], spot(-0.885, 0, 0.42), 0xf6f3ea, 0.004);
  if (isFar) return;
  a.tube([spot(-0.72, 0, 0.72), spot(-0.95, 0, 0.74)], 0.01, CHROME.color, 5, { code: CHROME.code });
  a.box([0.28, 0.2, 0.17], spot(-0.87, 0, 0.84), 0x9b5d3c, 0.03);
  for (const s of SIDES) a.box([0.03, 0.21, 0.18], spot(-0.87, s * 0.08, 0.84), 0xe7c98f, 0.005);
}

function carveFarBicycle(a: Carver): void {
  a.tube([spot(-0.08, 0, 0.28), spot(-0.24, 0, 0.78)], 0.02, 0xffffff, 3, { paint: true });
  a.tube([spot(-0.08, 0, 0.28), spot(0.42, 0, 0.66), spot(-0.23, 0, 0.73)], 0.02, 0xffffff, 3, { paint: true });
  a.tube([spot(-0.08, 0, 0.28), spot(-0.53, 0, 0.34), spot(-0.24, 0, 0.72)], 0.014, 0xffffff, 3, { paint: true });
  a.tube([spot(0.56, 0, 0.34), spot(0.38, 0, 0.82), spot(0.34, 0, 1)], 0.016, 0xffffff, 3, { paint: true });
  a.box([0.33, 0.25, 0.2], spot(0.59, 0, 0.84), WICKER);
}

function carveFarLegs(a: Carver, { hip, crank, trousers }: { readonly hip: readonly [number, number]; readonly crank: readonly [number, number]; readonly trousers: number }): void {
  for (const s of SIDES) a.tube([spot(hip[0], s * 0.09, hip[1]), spot(crank[0] + 0.22, s * 0.11, 0.66 + s * 0.08), spot(crank[0] + s * 0.1, s * 0.12, crank[1] + s * 0.12)], 0.055, trousers, 4);
}

export function carveTwoWheeler(name: TwoWheelerName, isFar: boolean): Carver {
  const a = new Carver(61, isFar ? 0 : 0.25);
  const { who, sitting } = RIDERS[name];
  const { pedals, wheels } = TWO_WHEELERS[name];
  carveSitter(a, who, { ...sitting, side: 0, size: 0.96 });
  if (name === "cyclist_student") carveBackpack(a, sitting, 0x3f6d8c);
  if (name === "scooter_diva") carveScooter(a, isFar);
  if (name === "cargo_father") carveCargoBike(a, isFar);
  if (!isFar) {
    if (pedals) a.lathe([[0.1, -0.05], [0.155, 0], [0.15, 0.1]], spot(sitting.ahead - 0.05, 0, sitting.hip - 0.02), pedals.trousers, 10, { stretch: [1.08, 0.85, 1], smooth: 70 });
    return a;
  }
  if (pedals) carveFarLegs(a, pedals);
  if (name.startsWith("cyclist")) carveFarBicycle(a);
  for (const { at } of [wheels.front, wheels.rear]) a.ring(wheels.radius - 0.03, 0.03, spot(at, 0, wheels.radius), RUBBER_COLOR, 12, 3, [0, UP, 0]);
  return a;
}

export function carveLegs(): readonly (readonly [string, Carver])[] {
  const thigh = new Carver(62, 0.1);
  thigh.tube([[0, 0, 0], [0, 0, -LEG.thigh / 2], [0, 0, -LEG.thigh]], 0.068, 0xffffff, 8, { paint: true });
  thigh.ball(0.062, [0, 0, -LEG.thigh], 0xffffff, 2, { paint: true });
  const shin = new Carver(63, 0.1);
  shin.lathe([[0.045, -LEG.shin], [0.058, -LEG.shin * 0.6], [0.06, 0]], [0, 0, 0], 0xffffff, 8, { paint: true, smooth: 70 });
  shin.ball(0.045, [0, 0, -LEG.shin], SHOE, 1);
  shin.box([0.085, 0.25, 0.06], [0, -0.07, -LEG.shin - 0.05], SHOE, 0.024);
  shin.box([0.088, 0.252, 0.016], [0, -0.07, -LEG.shin - 0.085], 0xf0e6d2, 0.005);
  return [[THIGH, thigh], [SHIN, shin]];
}

