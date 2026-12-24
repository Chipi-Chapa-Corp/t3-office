import { Carver } from "../../world/carver.ts";
import { blend, CHROME_CODE, LACQUER_CODE, LAMP_CODES, type Vec } from "../../world/sculptor.ts";
import { along, BRASS, CREAM, IRON, LIT, OAK, PAINTED, SIDES, TAU, turned, UP, WALNUT, WHITE } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";
import { CLOCK, COUNTER, SEAT } from "./sizes.ts";

type Profile = readonly (readonly [number, number])[];

const POLISHED = { code: CHROME_CODE } as const;
const ENAMEL = { code: LACQUER_CODE } as const;
const TO_THE_VIEWER: Vec = [UP, 0, 0];
const [NICKEL, RUBBER, PAPER, INK, NAVY, SIGNAL, HIDE, PIPING] = [0xd6dadf, 0x26262b, 0xf4ead2, 0x3a3128, 0x23365c, 0xc3402f, 0xa9432f, 0xf0e3c6] as const;

const facing = (a: Carver, profile: Profile, at: Vec, color: number, sides: number, finish = {}): void => turned(a, profile, at, color, sides, { ...finish, turn: TO_THE_VIEWER });

function counter(): Carver {
  const a = new Carver(1521, 0.35);
  const { width, depth, top } = COUNTER;
  const [front, panels] = [-depth / 2, 4];
  a.box([width - 0.04, depth - 0.09, top - 0.13], [0, 0.01, 0.09 + (top - 0.13) / 2], WHITE, 0.008, PAINTED);
  a.box([width - 0.1, depth - 0.16, 0.1], [0, 0.02, 0.05], IRON);
  a.box([width + 0.05, depth + 0.04, 0.032], [0, -0.01, top - 0.016], WALNUT, 0.011, ENAMEL);
  a.box([width, depth - 0.02, 0.022], [0, 0, top - 0.043], blend(WALNUT, IRON, 0.3), 0.006);
  for (const y of [-0.21, -0.07, 0.07, 0.2]) a.box([width + 0.02, 0.0015, 0.001], [0, y, top + 0.0002], blend(WALNUT, IRON, 0.35));
  along(panels, width - 0.06, (x) => {
    const [wide, tall] = [(width - 0.06) / panels - 0.05, top - 0.31];
    const middle = 0.13 + tall / 2;
    for (const side of SIDES) a.box([0.028, 0.022, tall], [x + side * (wide / 2 - 0.014), front + 0.045, middle], WHITE, 0.006, PAINTED);
    for (const side of SIDES) a.box([wide - 0.056, 0.022, 0.028], [x, front + 0.045, middle + side * (tall / 2 - 0.014)], WHITE, 0.006, PAINTED);
    a.box([wide - 0.11, 0.014, tall - 0.11], [x, front + 0.047, middle], WHITE, 0.0065, PAINTED);
  });
  a.box([width - 0.04, 0.012, 0.045], [0, front + 0.05, top - 0.115], NAVY, 0.004, ENAMEL);
  for (let i = 0; i < 26; i += 1) a.box([0.047, 0.004, 0.02], [-width / 2 + 0.075 + i * 0.098, front + 0.043, top - 0.104 - (i % 2) * 0.021], CREAM, 0, ENAMEL);
  a.tube([[-width / 2 + 0.05, front - 0.06, 0.17], [width / 2 - 0.05, front - 0.06, 0.17]], 0.017, BRASS, 12, POLISHED);
  for (const side of SIDES) a.ball(0.024, [side * (width / 2 - 0.045), front - 0.06, 0.17], BRASS, 2, POLISHED);
  along(4, width - 0.1, (x) => {
    a.tube([[x, front + 0.05, 0.2], [x, front - 0.03, 0.2], [x, front - 0.06, 0.17]], 0.0085, BRASS, 8, POLISHED);
    facing(a, [[0.024, 0], [0.022, 0.006], [0.01, 0.009]], [x, front + 0.047, 0.2], BRASS, 16, POLISHED);
  });
  along(3, width - 0.2, (x) => {
    a.box([0.72, 0.022, 0.15], [x, depth / 2 - 0.03, top - 0.2], WALNUT, 0.006);
    a.at([x, depth / 2 - 0.018, top - 0.2], [-UP, 0, 0], () => turned(a, [[0.016, 0], [0.012, 0.012], [0.019, 0.02], [0.014, 0.028], [0, 0.03]], [0, 0, 0], BRASS, 14, POLISHED));
  });
  return a;
}

function ledger(): Carver {
  const a = new Carver(1522, 0.1);
  a.box([0.56, 0.4, 0.006], [0, 0, 0.003], 0x2f4a3e, 0.002);
  for (const x of SIDES) for (const y of SIDES) a.box([0.075, 0.075, 0.003], [x * 0.243, y * 0.163, 0.0075], HIDE, 0.001);
  a.box([0.46, 0.31, 0.012], [0, 0, 0.012], 0x5c2f2a, 0.004);
  for (const side of SIDES) {
    a.at([side * 0.112, 0, 0.026], [0, side * 0.035, 0], () => {
      a.box([0.214, 0.294, 0.018], [0, 0, 0], PAPER, 0.003);
      for (const z of [-0.004, 0.001, 0.005]) a.box([0.2155, 0.2955, 0.0008], [0, 0, z], 0xd6c8a6);
      for (let row = 0; row < 9; row += 1) a.box([0.18, 0.0012, 0.0012], [0, 0.092 - row * 0.024, 0.0092], 0xa9bccb);
      a.box([0.0014, 0.26, 0.0012], [side * -0.035, 0, 0.0092], SIGNAL);
      for (let row = 0; row < (side < 0 ? 8 : 3); row += 1) {
        const reach = 0.06 + a.random() * 0.055;
        a.tube(Array.from({ length: 9 }, (_, i): Vec => [-0.078 + (i / 8) * reach, 0.0985 - row * 0.024 + (i % 2 ? 0.0052 : -0.0015) * (0.6 + a.random() * 0.6), 0.0098]), 0.0009, NAVY, 4);
      }
    });
  }
  a.box([0.012, 0.36, 0.0015], [0.006, -0.03, 0.0355], SIGNAL, 0, { turn: [0, 0, 0.04] });
  a.at([0.17, -0.02, 0.046], [0, 0, 0.65], () => {
    a.lathe([[0.0012, 0], [0.0052, 0.02], [0.0066, 0.045], [0.0066, 0.1], [0.0052, 0.135], [0, 0.138]], [0, -0.07, 0], RUBBER, 12, { ...ENAMEL, smooth: 60, turn: [-UP, 0, 0] });
    a.cylinder(0.0071, 0.007, [0, -0.021, 0], BRASS, 0.001, 12, { ...POLISHED, turn: [-UP, 0, 0] });
  });
  return a;
}

function bell(): Carver {
  const a = new Carver(1523, 0.06);
  turned(a, [[0.062, 0], [0.064, 0.008], [0.058, 0.015], [0.03, 0.02], [0.02, 0.03]], [0, 0, 0], RUBBER, 32, ENAMEL);
  turned(a, [[0.0555, 0.022], [0.0575, 0.024], [0.055, 0.036], [0.046, 0.052], [0.03, 0.063], [0.012, 0.067], [0.0085, 0.068]], [0, 0, 0], BRASS, 36, POLISHED);
  a.ring(0.0565, 0.0016, [0, 0, 0.0245], blend(BRASS, CREAM, 0.4), 36, 5);
  return a;
}

function bellButton(): Carver {
  const a = new Carver(1524, 0.02);
  turned(a, [[0.004, 0], [0.004, 0.012], [0.0125, 0.0135], [0.0135, 0.018], [0.01, 0.023], [0, 0.0245]], [0, 0, 0.066], NICKEL, 20, POLISHED);
  return a;
}

function settee(): Carver {
  const a = new Carver(1525, 0.35);
  const { width, up } = SEAT;
  const pleats = 11;
  const pleat = (width - 0.14) / pleats;
  a.box([width - 0.02, 0.56, 0.13], [0, 0.02, up - 0.17], HIDE, 0.045, ENAMEL);
  for (let i = 0; i < pleats; i += 1) {
    const x = (i - (pleats - 1) / 2) * pleat;
    a.box([pleat - 0.004, 0.47, 0.11], [x, -0.015, up - 0.06], i % 11 === 0 || i === pleats - 1 ? HIDE : PIPING, 0.036, ENAMEL);
    a.box([pleat - 0.004, 0.1, 0.36], [x, 0.236, up + 0.18], i % 11 === 0 || i === pleats - 1 ? HIDE : PIPING, 0.036, { ...ENAMEL, turn: [-0.2, 0, 0] });
  }
  a.box([width - 0.02, 0.09, 0.42], [0, 0.298, up + 0.16], HIDE, 0.035, { ...ENAMEL, turn: [-0.2, 0, 0] });
  a.tube([[-width / 2 + 0.03, -0.26, up - 0.115], [width / 2 - 0.03, -0.26, up - 0.115]], 0.0075, PIPING, 8, ENAMEL);
  a.tube([[-width / 2 + 0.04, 0.25, up + 0.33], [-width / 2 + 0.08, 0.262, up + 0.374], [width / 2 - 0.08, 0.262, up + 0.374], [width / 2 - 0.04, 0.25, up + 0.33]], 0.0085, PIPING, 8, ENAMEL);
  for (const side of SIDES) {
    a.box([0.115, 0.5, 0.075], [side * (width / 2 - 0.045), -0.01, up + 0.09], HIDE, 0.034, ENAMEL);
    a.tube([[side * (width / 2 - 0.04), -0.25, up + 0.085], [side * (width / 2 - 0.04), -0.23, up + 0.13]], 0.006, NICKEL, 8, POLISHED);
    a.tube([[side * (width / 2 - 0.1), -0.23, 0.012], [side * (width / 2 - 0.1), -0.23, up - 0.24], [side * (width / 2 - 0.1), 0.27, up - 0.24], [side * (width / 2 - 0.1), 0.27, 0.012]], 0.0145, NICKEL, 10, POLISHED);
    a.tube([[side * (width / 2 - 0.1), -0.27, 0.0135], [side * (width / 2 - 0.1), 0.31, 0.0135]], 0.0145, NICKEL, 10, POLISHED);
    for (const y of [-0.27, 0.31]) a.ball(0.019, [side * (width / 2 - 0.1), y, 0.017], RUBBER, 1);
    for (const y of [-0.17, 0.12]) a.cylinder(0.012, 0.008, [side * (width / 2 - 0.012), y, up - 0.17], NICKEL, 0.002, 12, { ...POLISHED, turn: [0, side * UP, 0] });
  }
  return a;
}

function tyre(a: Carver, z: number, wall: number): void {
  const [radius, half] = [0.3, 0.085];
  a.lathe([[0.19, -half * 0.62], [0.215, -half * 0.94], [0.255, -half], [0.286, -half * 0.8], [radius, -half * 0.52], [radius + 0.004, 0], [radius, half * 0.52], [0.286, half * 0.8], [0.255, half], [0.215, half * 0.94], [0.19, half * 0.62], [0.19, -half * 0.62]], [0, 0, z], RUBBER, 44, { smooth: 50, isOpen: true });
  for (const s of SIDES) a.lathe([[0.222, 0], [0.248, 0.0012], [0.25, 0.0028], [0.22, 0.0024]], [0, 0, z + s * half * 0.985 - (s < 0 ? 0.0016 : 0)], wall, 44, { isOpen: true, smooth: 30 });
  for (let i = 0; i < 44; i += 1) {
    const turn = (i / 44) * TAU;
    a.box([0.012, 0.024, half * 0.82], [Math.cos(turn) * (radius + 0.002), Math.sin(turn) * (radius + 0.002), z], 0x33333a, 0.0035, { turn: [i % 2 ? 0.32 : -0.32, 0, turn] });
  }
}

function tyreTable(): Carver {
  const a = new Carver(1526, 0.3);
  tyre(a, 0.086, 0xe8dfc8);
  a.at([0.012, -0.008, 0.172], [0, 0, 0.4], () => tyre(a, 0.086, 0xe8dfc8));
  a.cylinder(0.33, 0.022, [0, 0, 0.352], OAK, 0.008, 48, ENAMEL);
  a.ring(0.3305, 0.0042, [0, 0, 0.363], NICKEL, 48, 7);
  a.at([-0.08, 0.05, 0.375], [0, 0, 0.35], () => {
    a.box([0.19, 0.26, 0.006], [0, 0, 0.003], PAPER, 0.001);
    a.box([0.188, 0.258, 0.0012], [0, 0, 0.0068], SIGNAL);
    a.box([0.15, 0.11, 0.0012], [0, -0.02, 0.0078], 0x8fd0c4);
    a.write("OPEN ROADS", 0.024, [0, 0.092, 0.0082], CREAM, [-UP, 0, 0], 0.0021);
    a.tube([[-0.075, -0.06, 0.009], [-0.03, -0.035, 0.009], [0.01, -0.045, 0.009], [0.075, 0.015, 0.009]], 0.004, CREAM, 5);
  });
  a.at([0.16, -0.1, 0.374], [0, 0, -0.5], () => {
    turned(a, [[0.024, 0], [0.034, 0.006], [0.0385, 0.04], [0.0385, 0.082], [0.035, 0.083], [0.034, 0.03], [0, 0.026]], [0, 0, 0], CREAM, 28, ENAMEL);
    a.cylinder(0.0342, 0.0018, [0, 0, 0.066], 0x3d2517, 0, 24, ENAMEL);
    a.tube([[0.037, 0, 0.066], [0.058, 0, 0.067], [0.066, 0, 0.048], [0.056, 0, 0.028], [0.036, 0, 0.024]], 0.0058, CREAM, 8, ENAMEL);
    a.ring(0.0386, 0.0014, [0, 0, 0.073], NAVY, 28, 4);
  });
  return a;
}

function pump(): Carver {
  const a = new Carver(1527, 0.3);
  const face = -0.2;
  a.box([0.56, 0.48, 0.09], [0, 0, 0.045], IRON, 0.018);
  a.box([0.48, 0.4, 0.98], [0, 0, 0.58], SIGNAL, 0.075, ENAMEL);
  a.box([0.52, 0.42, 0.5], [0, 0, 1.24], SIGNAL, 0.11, ENAMEL);
  a.box([0.3, 0.26, 0.09], [0, 0, 1.52], CREAM, 0.03, ENAMEL);
  turned(a, [[0.11, 0], [0.095, 0.02], [0.088, 0.05]], [0, 0, 1.56], NICKEL, 30, POLISHED);
  for (const z of [0.98, 1.0, 1.02]) a.box([0.5, 0.412, 0.009], [0, 0, z], NICKEL, 0.0035, POLISHED);
  a.box([0.36, 0.012, 0.6], [0, face - 0.001, 0.54], CREAM, 0.005, ENAMEL);
  a.box([0.4, 0.008, 0.64], [0, face + 0.004, 0.54], NICKEL, 0.003, POLISHED);
  a.write("DRIVE", 0.085, [0, face - 0.0085, 0.7], NAVY, [0, 0, 0], 0.0075);
  a.box([0.24, 0.002, 0.007], [0, face - 0.008, 0.625], SIGNAL);
  a.write("AND BRING IT BACK", 0.026, [0, face - 0.0085, 0.575], NAVY, [0, 0, 0], 0.0023);
  for (let i = 0; i < 5; i += 1) a.box([0.25, 0.006, 0.009], [0, face - 0.008, 0.31 + i * 0.026], IRON, 0.002);
  facing(a, [[0.176, 0], [0.182, 0.004], [0.18, 0.017], [0.165, 0.021], [0.16, 0.012]], [0, face - 0.006, 1.24], NICKEL, 44, POLISHED);
  a.cylinder(0.163, 0.012, [0, face - 0.006, 1.24], PAPER, 0, 44, { turn: TO_THE_VIEWER });
  for (let i = 0; i < 20; i += 1) {
    const [turn, isLong] = [(i / 20) * TAU, i % 5 === 0];
    a.box([isLong ? 0.0055 : 0.003, 0.0015, isLong ? 0.022 : 0.013], [Math.sin(turn) * 0.142, face - 0.0187, 1.24 + Math.cos(turn) * 0.142], INK, 0, { turn: [0, turn, 0] });
  }
  for (const [digit, turn] of [["0", 0], ["5", 1], ["10", 2], ["15", 3]] as const) a.write(digit, 0.027, [Math.sin((turn * TAU) / 4) * 0.105, face - 0.019, 1.24 + Math.cos((turn * TAU) / 4) * 0.105], INK, [0, 0, 0], 0.0025);
  a.box([0.008, 0.002, 0.125], [0.03, face - 0.0225, 1.285], SIGNAL, 0, { turn: [0, 0.62, 0] });
  facing(a, [[0.0125, 0], [0.0125, 0.004], [0, 0.007]], [0, face - 0.021, 1.24], BRASS, 16, POLISHED);
  a.box([0.05, 0.13, 0.19], [0.275, -0.02, 1.1], NICKEL, 0.016, POLISHED);
  a.tube([[0.25, 0.09, 0.4], [0.31, 0.09, 0.36], [0.36, 0.07, 0.22], [0.36, 0, 0.12], [0.355, -0.07, 0.26], [0.34, -0.1, 0.62], [0.325, -0.1, 0.93]], 0.016, RUBBER, 12);
  a.tube([[0.325, -0.1, 0.93], [0.322, -0.09, 1.02], [0.315, -0.055, 1.085], [0.305, -0.02, 1.16], [0.303, 0.012, 1.195]], 0.0125, NICKEL, 12, POLISHED);
  a.box([0.026, 0.055, 0.1], [0.324, -0.103, 1.0], NICKEL, 0.009, { ...POLISHED, turn: [-0.2, 0, 0] });
  a.tube([[0.324, -0.13, 0.955], [0.324, -0.158, 0.99], [0.324, -0.142, 1.05], [0.32, -0.095, 1.065]], 0.0042, BRASS, 7, POLISHED);
  return a;
}

function globe(): Carver {
  const a = new Carver(1528, 0);
  a.ball(0.165, [0, 0, 0], 0xfff1cf, 3, { code: LAMP_CODES.left, stretch: [1, 0.62, 1] });
  for (const face of SIDES) {
    a.at([0, face * 0.095, 0], [0, 0, face > 0 ? Math.PI : 0], () => {
      a.at([0, 0, 0], TO_THE_VIEWER, () => a.ring(0.105, 0.0052, [0, 0, 0], SIGNAL, 36, 6));
      a.write("GO", 0.09, [0, -0.0085, 0], SIGNAL, [0, 0, 0], 0.0088);
    });
  }
  return a;
}

function townMap(): Carver {
  const a = new Carver(1529, 0.08);
  const [w, h] = [1.5, 0.96];
  a.box([w, 0.012, h], [0, 0.012, 0], OAK);
  a.box([w - 0.06, 0.004, h - 0.06], [0, 0.004, 0], 0xe9e2c8);
  for (const side of SIDES) {
    a.box([0.045, 0.032, h + 0.045], [side * (w / 2), 0.004, 0], WALNUT, 0.009, ENAMEL);
    a.box([w - 0.045, 0.032, 0.045], [0, 0.004, side * (h / 2)], WALNUT, 0.009, ENAMEL);
  }
  const lay = (points: readonly (readonly [number, number])[], thick: number, color: number, y = 0.0012) => a.tube(points.map(([x, z]): Vec => [x, y, z]), thick, color, 4);
  for (const [x, z, wide, tall] of [[-0.42, 0.2, 0.34, 0.2], [0.03, 0.26, 0.3, 0.16], [0.03, -0.27, 0.3, 0.16], [-0.42, -0.24, 0.34, 0.2], [0.46, 0.25, 0.3, 0.17], [0.46, -0.26, 0.28, 0.17]] as const) a.box([wide, 0.0018, tall], [x, 0.0014, z], 0xdccfa6);
  a.box([0.3, 0.0018, 0.16], [0.03, 0.0014, 0], 0xb9cf9d);
  a.box([0.12, 0.0024, 0.09], [0.03, 0.0006, 0], 0x8b5e46);
  lay([[-0.68, 0.12], [-0.5, 0.05], [-0.42, -0.02], [-0.5, -0.09], [-0.68, -0.13]], 0.012, 0x8fbfd2);
  for (const street of [[[-0.7, 0.33], [0.7, 0.34]], [[-0.7, 0.11], [0.7, 0.11]], [[-0.7, -0.11], [0.7, -0.115]], [[-0.7, -0.36], [0.7, -0.37]], [[-0.22, 0.43], [-0.21, -0.43]], [[0.27, 0.43], [0.265, -0.43]], [[-0.62, 0.43], [-0.615, -0.43]], [[0.64, 0.43], [0.645, -0.43]]] as const) lay(street, 0.0075, CREAM, 0.0006);
  lay([[0.3, -0.115], [0.64, -0.117], [0.64, 0.338], [-0.22, 0.335], [-0.215, -0.36], [0.267, -0.365], [0.268, -0.12]], 0.0036, SIGNAL, -0.0042);
  for (let i = 0; i < 3; i += 1) a.box([0.03, 0.002, 0.012], [0.35 + i * 0.09, -0.0065, -0.117], SIGNAL, 0, { turn: [0, UP / 2, 0] });
  a.at([0.3, 0, -0.118], [0.35, 0, 0], () => {
    a.tube([[0, 0, 0], [0, -0.03, 0]], 0.0014, NICKEL, 5, POLISHED);
    a.ball(0.0115, [0, -0.036, 0], NAVY, 2, ENAMEL);
  });
  a.box([0.17, 0.0016, 0.05], [0.42, 0.0004, -0.182], PAPER);
  a.write("YOU ARE HERE", 0.0155, [0.42, -0.0016, -0.182], NAVY, [0, 0, 0], 0.0014);
  a.box([0.46, 0.0016, 0.07], [-0.46, 0.0004, 0.42], PAPER);
  a.write("ONCE ROUND THE TOWN", 0.026, [-0.46, -0.0016, 0.42], SIGNAL, [0, 0, 0], 0.0022);
  a.at([0.62, 0.0002, 0.4], TO_THE_VIEWER, () => {
    a.ring(0.034, 0.0016, [0, 0, 0], NAVY, 24, 4);
    a.plate([[0, 0.05], [-0.009, 0], [0, -0.012], [0.009, 0]], 0.002, [0, 0, 0], SIGNAL);
  });
  return a;
}

function plates(): Carver {
  const a = new Carver(1530, 0.05);
  for (const [text, x, z, tilt, base, ink] of [["MOON 1", -0.31, 0.2, 0.03, 0xf3ecd8, NAVY], ["CAT 88", 0.29, 0.22, -0.05, NAVY, CREAM], ["T3 0471", -0.27, -0.02, -0.02, 0xe4b344, INK], ["GO 2222", 0.32, 0, 0.04, 0xf3ecd8, 0x2f6b4c], ["SEA 9", -0.02, -0.24, 0.02, 0x9c3c34, CREAM]] as const) {
    a.at([x, 0, z], [0, tilt, 0], () => {
      a.box([0.5, 0.006, 0.165], [0, 0.002, 0], base, 0.002, ENAMEL);
      for (const side of SIDES) {
        a.box([0.476, 0.004, 0.005], [0, -0.0022, side * 0.0715], ink, 0.001, ENAMEL);
        a.box([0.005, 0.004, 0.147], [side * 0.236, -0.0022, 0], ink, 0.001, ENAMEL);
        facing(a, [[0.0065, 0], [0.005, 0.003], [0, 0.004]], [side * 0.205, -0.001, 0.055], NICKEL, 10, POLISHED);
      }
      a.write(text, 0.082, [0, -0.0038, -0.004], ink, [0, 0, 0], 0.0072);
    });
  }
  return a;
}

function clock(): Carver {
  const a = new Carver(1531, 0.05);
  const { radius } = CLOCK;
  facing(a, [[radius - 0.01, 0], [radius + 0.018, 0.004], [radius + 0.022, 0.024], [radius + 0.012, 0.038], [radius - 0.004, 0.036], [radius - 0.008, 0.02]], [0, 0.034, 0], SIGNAL, 48, ENAMEL);
  a.cylinder(radius - 0.004, 0.016, [0, 0.034, 0], PAPER, 0, 44, { turn: TO_THE_VIEWER });
  for (let i = 0; i < 12; i += 1) {
    const [turn, isLong] = [(i / 12) * TAU, i % 3 === 0];
    a.box([isLong ? 0.011 : 0.006, 0.002, isLong ? 0.036 : 0.022], [Math.sin(turn) * (radius - 0.036), 0.0172, Math.cos(turn) * (radius - 0.036)], INK, 0, { turn: [0, turn, 0] });
  }
  a.write("FILL UP", 0.019, [0, 0.0168, -0.06], SIGNAL, [0, 0, 0], 0.0017);
  return a;
}

function hand(seed: number, long: number, wide: number, color: number): Carver {
  const a = new Carver(seed, 0);
  a.box([wide, 0.0022, long], [0, 0, long / 2 - 0.018], color, 0.0008);
  facing(a, [[wide * 1.1, 0], [wide * 0.9, 0.0035], [0, 0.0045]], [0, 0.001, 0], color, 16);
  return a;
}

function domeLamp(): Carver {
  const a = new Carver(1534, 0);
  turned(a, [[0.052, 0], [0.052, -0.012], [0.02, -0.03], [0.008, -0.04]], [0, 0, 0], NAVY, 28, ENAMEL);
  a.tube([[0, 0, -0.03], [0, 0, -0.42]], 0.0042, IRON, 7);
  turned(a, [[0.022, -0.4], [0.034, -0.415], [0.036, -0.46], [0.075, -0.475], [0.15, -0.51], [0.2, -0.565], [0.207, -0.59], [0.2, -0.592], [0.145, -0.525], [0.05, -0.488]], [0, 0, 0], NAVY, 44, ENAMEL);
  turned(a, [[0.196, -0.588], [0.143, -0.523], [0.05, -0.486]], [0, 0, 0], 0xfff3dc, 40);
  a.ring(0.2045, 0.0042, [0, 0, -0.59], CREAM, 44, 6);
  a.lathe([[0.017, -0.49], [0.02, -0.515], [0.042, -0.555], [0.044, -0.58], [0.03, -0.608], [0, -0.618]], [0, 0, 0], 0xffe7b4, 20, { ...LIT, smooth: 60, isOpen: true });
  return a;
}

export const FURNITURE = {
  counter,
  ledger,
  desk_bell: bell,
  bell_button: bellButton,
  settee,
  tyre_table: tyreTable,
  petrol_pump: pump,
  pump_globe: globe,
  town_map: townMap,
  number_plates: plates,
  wall_clock: clock,
  hour_hand: () => hand(1532, 0.105, 0.0105, INK),
  minute_hand: () => hand(1533, 0.158, 0.0072, INK),
  dome_lamp: domeLamp,
} satisfies Recipes;
