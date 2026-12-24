import { FOR_HIRE } from "../../motoring/hire.ts";
import { drawKey } from "../../motoring/racer.ts";
import { Carver } from "../../world/carver.ts";
import { blend, CHROME_CODE, LACQUER_CODE, LAMP_CODES, type Vec } from "../../world/sculptor.ts";
import { BRASS, CREAM, IRON, SIDES, TAU, turned, UP, WHITE } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";
import { BOARD, BULB, HOOK, hookAcross, KEY, KEY_SIGN } from "./sizes.ts";

type Outline = readonly (readonly [number, number])[];

const POLISHED = { code: CHROME_CODE } as const;
const ENAMEL = { code: LACQUER_CODE } as const;
const TO_THE_VIEWER: Vec = [UP, 0, 0];
const SLATS = [0x9fb59a, 0xa6bb9f, 0x98af94, 0xa2b89c] as const;
const FRAME = 0x3e5a4c;
const SHADOW = 0x6f8a72;
const NAVY = 0x23365c;
const CARD = 0xf4ead2;
const INK = 0x3a3128;
const TIN = 0xf7f1e2;
const SLATTED = 10;
const FACE = -BOARD.depth / 2;

const LOOKS: Readonly<Record<(typeof FOR_HIRE)[number]["model"], { readonly name: string; readonly says: string; readonly body: Outline; readonly cabin: Outline; readonly wheels: readonly [number, number] }>> = {
  spider: {
    name: "SPIDER",
    says: "2 SEATS. FAST",
    body: [[-0.1, 0.014], [0.096, 0.014], [0.104, 0.028], [0.09, 0.04], [0.02, 0.046], [-0.06, 0.047], [-0.1, 0.036]],
    cabin: [[0.012, 0.045], [0.024, 0.045], [0.006, 0.066], [0, 0.066]],
    wheels: [0.062, -0.062],
  },
  riviera: {
    name: "RIVIERA",
    says: "4 SEATS. NO DOORS",
    body: [[-0.082, 0.014], [0.08, 0.014], [0.087, 0.034], [0.068, 0.046], [-0.07, 0.047], [-0.085, 0.034]],
    cabin: [[0.03, 0.045], [0.02, 0.086], [-0.062, 0.088], [-0.066, 0.082], [0.012, 0.079], [0.022, 0.045]],
    wheels: [0.053, -0.053],
  },
  woody: {
    name: "WOODY",
    says: "4 SEATS. A ROOF RACK",
    body: [[-0.108, 0.014], [0.104, 0.014], [0.11, 0.03], [0.1, 0.045], [0.04, 0.051], [-0.106, 0.051], [-0.112, 0.03]],
    cabin: [[0.04, 0.05], [0.02, 0.083], [-0.094, 0.084], [-0.104, 0.05]],
    wheels: [0.068, -0.068],
  },
  pickup: {
    name: "PICKUP",
    says: "2 SEATS. A BIG BED",
    body: [[-0.114, 0.016], [0.108, 0.016], [0.114, 0.034], [0.102, 0.052], [0.006, 0.054], [-0.112, 0.05]],
    cabin: [[0.092, 0.05], [0.066, 0.09], [0.018, 0.09], [0.012, 0.05]],
    wheels: [0.079, -0.063],
  },
  scooter: {
    name: "SCOOTER",
    says: "2 IF YOU HOLD ON",
    body: [[-0.056, 0.018], [0.012, 0.012], [0.03, 0.016], [0.026, 0.024], [-0.006, 0.026], [-0.012, 0.046], [-0.05, 0.048], [-0.062, 0.034]],
    cabin: [[0.026, 0.018], [0.034, 0.02], [0.022, 0.074], [0.012, 0.074]],
    wheels: [0.036, -0.04],
  },
};

function upright(a: Carver, outline: Outline, thick: number, [x, y, z]: Vec, color: number, finish = {}): void {
  a.at([x, y, z], TO_THE_VIEWER, () => a.plate(outline, thick, [0, 0, 0], color, thick * 0.35, finish));
}

function screw(a: Carver, x: number, y: number, z: number, turn: number, size = 1): void {
  turned(a, [[0.007 * size, 0], [0.006 * size, 0.0024], [0, 0.0032]], [x, y, z], BRASS, 12, { ...POLISHED, turn: TO_THE_VIEWER });
  a.box([0.0105 * size, 0.0012, 0.0018], [x, y - 0.0032, z], IRON, 0, { turn: [0, turn, 0] });
}

function panel(a: Carver): void {
  const { width, low, high, depth } = BOARD;
  const slat = (high - low - 0.1) / SLATTED;
  a.box([width - 0.06, 0.02, high - low - 0.06], [0, depth / 2 - 0.01, (low + high) / 2], IRON);
  for (let i = 0; i < SLATTED; i += 1) {
    const z = low + 0.05 + (i + 0.5) * slat;
    const color = SLATS[i % SLATS.length]!;
    a.box([width - 0.08, 0.03, slat - 0.004], [0, 0, z], color, 0.004);
    for (let k = 0; k < 3; k += 1) a.box([0.24 + a.random() * 0.4, 0.001, 0.0015], [(a.random() - 0.5) * (width - 0.8), FACE + 0.0098, z + (a.random() - 0.5) * slat * 0.7], blend(color, FRAME, 0.35));
  }
  for (const side of SIDES) {
    a.box([0.075, depth + 0.03, high - low], [side * (width / 2 - 0.0375), 0, (low + high) / 2], FRAME, 0.012, ENAMEL);
    a.box([0.014, 0.012, high - low - 0.13], [side * (width / 2 - 0.08), FACE - 0.004, (low + high) / 2], blend(FRAME, CREAM, 0.35), 0.005, ENAMEL);
  }
  for (const z of [low + 0.0375, high - 0.0375]) {
    a.box([width - 0.15, depth + 0.026, 0.075], [0, 0, z], FRAME, 0.012, ENAMEL);
    const inward = Math.sign((low + high) / 2 - z);
    a.box([width - 0.15, 0.012, 0.014], [0, FACE - 0.004, z + inward * 0.0425], blend(FRAME, CREAM, 0.35), 0.005, ENAMEL);
    for (const x of SIDES) screw(a, x * (width / 2 - 0.0375), FACE - 0.015, z, z * 9 + x, 1.3);
  }
  a.box([width + 0.09, depth + 0.075, 0.03], [0, -0.014, high + 0.015], FRAME, 0.01, ENAMEL);
  a.box([width + 0.04, depth + 0.045, 0.026], [0, -0.008, high - 0.01], blend(FRAME, IRON, 0.2), 0.008, ENAMEL);
  a.box([0.94, 0.012, 0.115], [-0.3, FACE - 0.003, high - 0.135], NAVY, 0.005, ENAMEL);
  a.box([0.91, 0.003, 0.088], [-0.3, FACE - 0.0095, high - 0.135], TIN, 0.001, ENAMEL);
  a.write("TAKE A KEY. TAKE A CAR", 0.05, [-0.3, FACE - 0.0118, high - 0.135], NAVY, [0, 0, 0], 0.0042);
  for (const side of SIDES) screw(a, -0.3 + side * 0.462, FACE - 0.0095, high - 0.135, side, 0.7);
}

function station(a: Carver, nth: number): void {
  const { model, paint } = FOR_HIRE[nth]!;
  const { name, says, body, cabin, wheels } = LOOKS[model];
  const x = hookAcross(nth);
  const plate = HOOK.up + 0.115;
  a.lathe([[0.044, 0], [0.047, 0.002], [0.046, 0.007], [0.034, 0.0105], [0, 0.0115]], [x - 0.082, FACE + 0.01, plate], TIN, 28, { ...ENAMEL, smooth: 60, turn: TO_THE_VIEWER, stretch: [1, 0.78, 1] });
  a.at([x - 0.082, FACE + 0.0012, plate], TO_THE_VIEWER, () => a.tube(Array.from({ length: 28 }, (_, i): Vec => [Math.cos((i / 28) * TAU) * 0.0385, Math.sin((i / 28) * TAU) * 0.0295, 0]), 0.0018, NAVY, 5, { isClosed: true }));
  a.write(String(nth + 1), 0.035, [x - 0.082, FACE - 0.0014, plate], NAVY, [0, 0, 0], 0.0036);
  a.at([x + 0.03, FACE + 0.006, plate - 0.036], [0, 0, 0], () => {
    upright(a, body, 0.007, [0, 0, 0], paint, ENAMEL);
    upright(a, cabin, 0.005, [0, 0.0005, 0], model === "riviera" ? CREAM : blend(paint, IRON, 0.28), ENAMEL);
    if (model === "woody") upright(a, [[-0.104, 0.024], [0.03, 0.024], [0.03, 0.046], [-0.103, 0.046]], 0.0016, [0, -0.0068, 0], 0xb98a5a, ENAMEL);
    for (const ahead of wheels) {
      a.cylinder(0.0165, 0.009, [ahead, 0.001, 0.0165], IRON, 0.002, 18, { turn: TO_THE_VIEWER });
      a.cylinder(0.0085, 0.002, [ahead, -0.0082, 0.0165], CREAM, 0.0006, 14, { turn: TO_THE_VIEWER });
    }
  });
  turned(a, [[0.021, 0], [0.021, 0.003], [0.015, 0.006], [0.0085, 0.0085], [0.0075, 0.012]], [x, FACE + 0.011, HOOK.up + 0.012], BRASS, 20, { ...POLISHED, turn: TO_THE_VIEWER });
  a.tube([[x, FACE, HOOK.up + 0.012], [x, -0.05, HOOK.up + 0.01], [x, -HOOK.out + 0.028, HOOK.up - 0.002], [x, -HOOK.out + 0.008, HOOK.up - 0.004], [x, -HOOK.out - 0.006, HOOK.up + 0.008], [x, -HOOK.out - 0.009, HOOK.up + 0.022]], 0.0042, BRASS, 10, POLISHED);
  a.ball(0.0068, [x, -HOOK.out - 0.0095, HOOK.up + 0.026], BRASS, 2, POLISHED);
  shadowOfKey(a, x);
  turned(a, [[0.022, 0], [0.022, 0.004], [0.017, 0.008], [0.0145, 0.0045]], [x, FACE + 0.011, BULB.up], BRASS, 22, { ...POLISHED, turn: TO_THE_VIEWER });
  a.at([x, FACE + 0.008, BULB.up - 0.112], [0, (nth % 2 ? -1 : 1) * 0.012, 0], () => {
    a.box([0.272, 0.0024, 0.106], [0, 0, 0], CARD, 0.0008);
    for (const side of SIDES) a.box([0.012, 0.004, 0.113], [side * 0.136, -0.001, 0], BRASS, 0.0014, POLISHED);
    a.write(name, 0.026, [0, -0.0022, 0.024], INK, [0, 0, 0], 0.0022);
    a.box([0.19, 0.0006, 0.0014], [0, -0.0015, 0.0025], 0xb8462f);
    a.write(says, 0.016, [0, -0.0018, -0.022], INK, [0, 0, 0], 0.0013);
  });
}

function shadowOfKey(a: Carver, x: number): void {
  const size = KEY.hung * KEY.carved;
  const y = FACE + 0.0062;
  const paint = (width: number, tall: number, across: number, down: number, turn: number) => a.box([width * size, 0.002, tall * size], [x + across * size, y, HOOK.up - down * size], SHADOW, 0.0008, { turn: [0, turn, 0] });
  a.cylinder(0.02 * size, 0.0022, [x - 0.017 * size, y + 0.001, HOOK.up - 0.046 * size], SHADOW, 0, 22, { turn: TO_THE_VIEWER });
  paint(0.013, 0.062, -0.027, 0.098, 0.16);
  paint(0.024, 0.07, 0.029, 0.066, -0.13);
}

function outsized(a: Carver): void {
  const y = FACE + 0.0064;
  const [x, bow] = [BOARD.outsized, 1.79];
  for (const side of SIDES) {
    turned(a, [[0.088, 0], [0.156, 0], [0.156, 0.0024], [0.088, 0.0024], [0.088, 0]], [x + side * KEY_SIGN.loops, y, bow], SHADOW, 40, { turn: TO_THE_VIEWER });
    a.cylinder(0.0045, 0.03, [x + side * KEY_SIGN.loops, FACE + 0.012, bow + 0.112], IRON, 0.001, 9, { turn: TO_THE_VIEWER });
    turned(a, [[0.0095, 0], [0.0085, 0.003], [0, 0.004]], [x + side * KEY_SIGN.loops, FACE - 0.017, bow + 0.112], IRON, 12, { turn: TO_THE_VIEWER });
  }
  for (const [width, tall, up] of [[0.104, 0.17, bow - 0.02], [0.074, 0.27, bow - 0.21], [0.106, 0.034, bow - 0.29], [0.092, 0.03, bow - 0.15], [0.084, 0.07, bow - 0.355]] as const) a.box([width, 0.0024, tall], [x, y, up], SHADOW, 0.0008);
}

function chain(a: Carver, x: number, from: number, to: number): void {
  const links = Math.round((to - from) / 0.034);
  for (let i = 0; i < links; i += 1) {
    a.at([x, 0, from + ((i + 0.5) / links) * (to - from)], [UP, 0, i % 2 ? UP : 0], () => a.tube(Array.from({ length: 12 }, (_, k): Vec => {
      const angle = (k / 12) * TAU;
      return [Math.cos(angle) * 0.011, Math.sin(angle) * 0.0225, 0];
    }), 0.0036, BRASS, 6, { ...POLISHED, isClosed: true }));
  }
}

export const BOARDS = {
  key_board: () => {
    const a = new Carver(1511, 0.12);
    panel(a);
    FOR_HIRE.forEach((_, nth) => station(a, nth));
    outsized(a);
    return a;
  },
  hook_bulb: () => {
    const a = new Carver(1512, 0);
    a.ball(0.0145, [0, 0, 0], 0xf0a53c, 2, { code: LAMP_CODES.left, stretch: [1, 0.8, 1] });
    return a;
  },
  winding_key: () => {
    const a = new Carver(1513, 0.15);
    a.good("winding_key", () => drawKey(a));
    return a;
  },
  key_chains: () => {
    const a = new Carver(1514, 0.06);
    const top = 2.86 - KEY_SIGN.up;
    const hook = [[-0.014, 0.1], [-0.012, 0.122], [0, 0.13], [0.012, 0.122], [0.015, 0.1], [0.032, 0.045], [0.04, 0], [0.029, -0.026], [0, -0.036], [-0.029, -0.026], [-0.04, 0.006]] as const;
    for (const side of SIDES) {
      const x = side * KEY_SIGN.loops;
      turned(a, [[0.045, 0], [0.045, -0.008], [0.03, -0.018], [0.012, -0.026], [0.009, -0.034]], [x, 0, top], BRASS, 24, POLISHED);
      a.ring(0.0135, 0.0034, [x, 0, top - 0.045], BRASS, 16, 6, [UP, 0, 0]);
      chain(a, x, KEY_SIGN.rim + 0.128, top - 0.052);
      a.tube(hook.map(([y, up]): Vec => [x, y, KEY_SIGN.rim + up]), 0.0056, IRON, 8);
    }
    return a;
  },
} satisfies Recipes;
