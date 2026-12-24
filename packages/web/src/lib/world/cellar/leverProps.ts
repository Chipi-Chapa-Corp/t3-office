import { type Lever, LEVERS } from "@t3-office/protocol";
import { Carver } from "../carver.ts";
import { blend, type Vec } from "../sculptor.ts";
import { BRASS, CREAM, IRON, LIT, SIDES, STEEL, UP } from "../shopJoinery.ts";
import { PARTY_COLORS } from "./partyColors.ts";
import { BALL, LEVER, LEVER_ACROSS } from "./leverPlan.ts";

const BOARD = 0x56616b;
const PLATE = 0x3a434c;
const GRIP = 0xd2453a;
const RUBBER = 0x24272c;
const TAPE = 0xe2d2a4;
const SILVERS = [0xffffff, 0xdfe9f2, 0xc3d2e0, 0xf4f7fa, 0xa9bccd] as const;
const OUT = { turn: [UP, 0, 0] } as const;

type Sign = (a: Carver, x: number, z: number) => void;
const inked = (a: Carver, width: number, height: number, x: number, z: number, turn = 0) => a.box([width, 0.012, height], [x, -0.086, z], RUBBER, 0, { turn: [0, turn, 0] });
const dot = (a: Carver, radius: number, x: number, z: number, color: number = RUBBER) => a.cylinder(radius, 0.012, [x, -0.08, z], color, 0, 16, OUT);

const SIGNS: Readonly<Record<Lever, Sign>> = {
  light: (a, x, z) => {
    dot(a, 0.042, x, z + 0.012);
    inked(a, 0.036, 0.034, x, z - 0.045);
    for (let i = 0; i < 5; i += 1) inked(a, 0.01, 0.026, x + Math.sin((i - 2) * 0.8) * 0.072, z + 0.012 + Math.cos((i - 2) * 0.8) * 0.072, (i - 2) * 0.8);
  },
  music: (a, x, z) => {
    for (const side of SIDES) {
      dot(a, 0.024, x + side * 0.036 - 0.012, z - 0.045 + side * 0.008);
      inked(a, 0.011, 0.1, x + side * 0.036 + 0.007, z + 0.006 + side * 0.008);
    }
    inked(a, 0.083, 0.022, x + 0.007, z + 0.052, -0.2);
  },
  ball: (a, x, z) => {
    inked(a, 0.008, 0.05, x, z + 0.07);
    dot(a, 0.06, x, z - 0.012);
    for (const at of [-0.024, 0.024]) {
      a.box([0.104, 0.005, 0.006], [x, -0.094, z - 0.012 + at], CREAM);
      a.box([0.006, 0.005, 0.104], [x + at, -0.094, z - 0.012], CREAM);
    }
  },
  fog: (a, x, z) => {
    for (const [side, radius, up] of [[-0.045, 0.03, 0], [0, 0.044, 0.014], [0.046, 0.028, 0]] as const) dot(a, radius, x + side, z + up);
    inked(a, 0.12, 0.03, x, z - 0.02);
    for (const low of [0.05, 0.07]) inked(a, 0.1, 0.009, x + (low - 0.06) * 1.2, z - low);
  },
  laundry: (a, x, z) => {
    a.box([0.15, 0.008, 0.045], [x, -0.084, z], TAPE, 0, { turn: [0, 0.08, 0] });
    a.box([0.012, 0.004, 0.012], [x + 0.03, -0.09, z], RUBBER);
  },
};

function leverBoard(): Carver {
  const a = new Carver(970, 0);
  a.box([3.2, 0.05, 1.42], [0, -0.025, 1.36], BOARD, 0.012);
  a.box([3.26, 0.09, 0.05], [0, -0.045, 2.08], STEEL, 0.008);
  for (const x of [-1.5, 1.5]) for (const z of [0.72, 2]) a.cylinder(0.018, 0.016, [x, -0.048, z], STEEL, 0, 8, OUT);
  for (const lever of LEVERS) {
    const [x, isOdd] = [LEVER_ACROSS[lever], lever === "laundry"];
    a.box([isOdd ? 0.34 : 0.56, 0.03, 1.2], [x, isOdd ? -0.015 : -0.062, 1.36], isOdd ? blend(BOARD, 0x8a5a3c, 0.45) : PLATE, 0.01);
    for (const side of SIDES) a.box([0.035, 0.1, 0.16], [x + side * 0.075, -0.115, LEVER.pivot], STEEL, 0.008);
    a.cylinder(0.022, 0.24, [x - 0.12, -LEVER.out, LEVER.pivot], BRASS, 0, 12, { turn: [0, UP, 0] });
    for (const [z, color] of [[LEVER.pivot + 0.33, 0x8a9298], [LEVER.pivot - 0.33, 0xd9b04c]] as const) for (const side of SIDES) a.box([0.02, 0.05, 0.09], [x + side * 0.05, -0.1, z], color, 0.004);
    if (!isOdd) a.box([0.2, 0.012, 0.2], [x, -0.075, 0.87], CREAM, 0.004);
    SIGNS[lever](a, x, 0.87);
    a.tube([[x, -0.04, 2.08], [x, -0.05, 2.35], [x, -0.05, 2.8]], isOdd ? 0.012 : 0.024, isOdd ? 0x9a3b34 : RUBBER, 7);
  }
  return a;
}

function handle(): Carver {
  const a = new Carver(971, 0);
  for (const side of SIDES) a.box([0.018, 0.05, LEVER.length], [side * 0.045, 0, LEVER.length / 2], 0xc7cdd1, 0.004);
  a.box([0.14, 0.05, 0.03], [0, 0, LEVER.length - 0.05], 0xc7cdd1, 0.006);
  a.cylinder(0.034, 0.24, [-0.12, 0, LEVER.length + 0.02], GRIP, 0.01, 14, { turn: [0, UP, 0] });
  return a;
}

function lamp(isLit: boolean): Carver {
  const a = new Carver(972, 0);
  a.cylinder(0.062, 0.05, [0, 0, 0], IRON, 0.008, 16, OUT);
  a.ball(0.05, [0, -0.055, 0], isLit ? 0x9dffb0 : 0x3d5a48, 2, isLit ? { ...LIT, stretch: [1, 0.8, 1] } : { stretch: [1, 0.8, 1] });
  return a;
}

function mirrorBall(): Carver {
  const a = new Carver(973, 0);
  const { radius } = BALL;
  a.ball(radius * 0.965, [0, 0, 0], 0x7f93a6, 2);
  const rows = 11;
  for (let row = 0; row < rows; row += 1) {
    const lift = ((row + 0.5) / rows - 0.5) * Math.PI;
    const count = Math.max(4, Math.round(24 * Math.cos(lift)));
    for (let i = 0; i < count; i += 1) {
      const turn = (i / count) * Math.PI * 2;
      const at: Vec = [Math.sin(turn) * Math.cos(lift) * radius, -Math.cos(turn) * Math.cos(lift) * radius, Math.sin(lift) * radius];
      a.at(at, [0, 0, turn], () => a.quad(radius * 0.235, radius * 0.25, [0, 0, 0], SILVERS[Math.floor(a.random() * SILVERS.length)]!, { turn: [-lift, 0, 0], ...(a.random() > 0.86 ? LIT : {}) }));
    }
  }
  a.cylinder(0.05, 0.06, [0, 0, radius - 0.01], STEEL, 0, 12);
  a.cylinder(0.008, 1.2, [0, 0, radius + 0.04], STEEL, 0, 6);
  return a;
}

function partyCan(color: number): Carver {
  const a = new Carver(974, 0);
  a.cylinder(0.1, 0.24, [0, 0, -0.14], RUBBER, 0.012, 16);
  a.cylinder(0.112, 0.03, [0, 0, 0.09], RUBBER, 0, 16);
  a.cylinder(0.088, 0.01, [0, 0, 0.116], color, 0, 16, LIT);
  return a;
}

function speaker(): Carver {
  const a = new Carver(975, 0.2);
  a.box([0.5, 0.36, 0.66], [0, 0, 0.33], 0x2b2f36, 0.02);
  for (const [z, radius] of [[0.24, 0.17], [0.52, 0.08]] as const) {
    a.ring(radius, 0.014, [0, -0.182, z], 0x6b7480, 20, 6, [UP, 0, 0]);
    a.cylinder(radius * 0.94, 0.008, [0, -0.176, z], 0x15171b, 0, 20, OUT);
    a.ball(radius * 0.36, [0, -0.18, z], 0x4a525c, 2, { stretch: [1, 0.5, 1] });
  }
  a.box([0.06, 0.2, 0.06], [0, 0.24, 0.33], STEEL, 0.006);
  return a;
}

export const LEVER_PROPS = {
  lever_board: leverBoard,
  lever_handle: handle,
  lever_lamp: () => lamp(false),
  lever_lamp_lit: () => lamp(true),
  mirror_ball: mirrorBall,
  speaker,
  party_can_0: () => partyCan(PARTY_COLORS[0]),
  party_can_1: () => partyCan(PARTY_COLORS[1]),
  party_can_2: () => partyCan(PARTY_COLORS[2]),
  party_can_3: () => partyCan(PARTY_COLORS[3]),
} satisfies Readonly<Record<string, () => Carver>>;
