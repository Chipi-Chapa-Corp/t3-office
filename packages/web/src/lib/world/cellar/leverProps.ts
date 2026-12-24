import { type Lever, LEVERS } from "@t3-office/protocol";
import { Carver } from "../carver.ts";
import { blend, type Vec } from "../sculptor.ts";
import { along, BRASS, CREAM, LIT, SIDES, STEEL, UP } from "../shopJoinery.ts";
import { cable, makersPlate, numberTag, OUTWARDS, screw, switchBase, switchHandle, pilotLamp, wire } from "./knifeSwitch.ts";
import { PARTY_COLORS } from "./partyColors.ts";
import { BALL, FACE, LEVER, LEVER_ACROSS } from "./leverPlan.ts";

const BOARD = 0x56616b;
const PLATE = 0x3a434c;
const RUBBER = 0x24272c;
const TAPE = 0xe2d2a4;
const SILVERS = [0xffffff, 0xdfe9f2, 0xc3d2e0, 0xf4f7fa, 0xa9bccd] as const;
const OUT = { turn: OUTWARDS } as const;
const SIGN_AT = 0.86;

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

function enamelSign(a: Carver, lever: Lever, x: number): void {
  a.box([0.2, 0.012, 0.2], [x, -0.075, SIGN_AT], CREAM, 0.004);
  for (const side of SIDES) for (const up of SIDES) a.ball(0.0055, [x + side * 0.088, -0.081, SIGN_AT + up * 0.088], STEEL, 1, { stretch: [1, 0.6, 1] });
  SIGNS[lever](a, x, SIGN_AT);
}

function oddSwitch(a: Carver, x: number): void {
  for (const [side, tone] of [[-1, 0x7a5238], [1, 0x6e4830]] as const) {
    a.box([0.158, 0.03, 1.24], [x + side * 0.081, -0.015, 1.345], tone, 0.005);
    for (const z of [0.76, 1.93]) screw(a, [x + side * 0.12, -0.03, z], BRASS);
    for (const [from, long] of [[-0.045, 0.7], [0.01, 0.42], [0.05, 0.86]] as const) a.box([0.0025, 0.002, long], [x + side * 0.081 + from, -0.0302, 1.4 - from * 3], blend(tone, 0x000000, 0.22));
  }
  a.at([0, FACE.panel - FACE.plank, 0], [0, 0, 0], () => SIGNS.laundry(a, x, SIGN_AT));
  a.at([x, -FACE.plank, 0], [0, 0, 0], () => switchBase(a, FACE.plank));
  wire(a, [[x + 0.02, -0.02, 1.95], [x - 0.015, -0.012, 2.12], [x + 0.03, -0.008, 2.3], [x + 0.005, -0.008, 2.5], [x + 0.035, -0.008, 2.8]], 0.009, 0x9a3b34);
  for (const [across, z] of [[-0.004, 2.16], [0.026, 2.32], [0.012, 2.56]] as const) a.at([x + across, -0.008, z], [0, 0, Math.PI], () => a.ring(0.011, 0.0022, [0, 0, 0], STEEL, 8, 5, [0, 0, 0], Math.PI));
}

function leverBoard(): Carver {
  const a = new Carver(970, 0.3);
  a.box([3.2, 0.05, 1.42], [0, -0.025, 1.36], BOARD, 0.012);
  a.box([3.26, 0.09, 0.05], [0, -0.045, 2.08], STEEL, 0.008);
  a.box([3.2, 0.066, 0.03], [0, -0.033, 0.665], blend(BOARD, 0x000000, 0.25), 0.006);
  for (const side of SIDES) a.box([0.03, 0.066, 1.4], [side * 1.585, -0.033, 1.36], blend(BOARD, 0x000000, 0.25), 0.006);
  for (const z of [0.665, 2.08]) along(17, 3.1, (x) => a.ball(0.011, [x, z > 1 ? -0.09 : -0.066, z], blend(STEEL, BOARD, 0.35), 2, { stretch: [1, 0.55, 1] }));
  for (const [i, lever] of LEVERS.entries()) {
    const x = LEVER_ACROSS[lever];
    if (lever === "laundry") {
      oddSwitch(a, x);
      continue;
    }
    a.box([0.56, 0.027, 1.26], [x, -0.0635, 1.345], PLATE, 0.01);
    for (const side of SIDES) for (const z of [0.755, 1.935]) screw(a, [x + side * 0.245, -0.077, z], STEEL, 0.011);
    a.at([x, -FACE.panel, 0], [0, 0, 0], () => switchBase(a, FACE.panel));
    enamelSign(a, lever, x);
    numberTag(a, `${i + 1}`, [x - 0.2, -0.077, LEVER.lamp]);
    cable(a, x, 2.105, 2.82);
  }
  makersPlate(a, [0, -0.05, 1.62]);
  return a;
}

function handle(): Carver {
  const a = new Carver(971, 0.12);
  switchHandle(a);
  return a;
}

function lamp(isLit: boolean): Carver {
  const a = new Carver(972, 0.08);
  pilotLamp(a, isLit);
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
