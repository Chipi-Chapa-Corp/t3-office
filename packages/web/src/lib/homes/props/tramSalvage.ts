import type { Carver } from "../../world/carver.ts";
import { along, BRASS, CREAM, IRON, LIT, OAK, SIDES, STEEL, TAU, turned, UP, WALNUT } from "../../world/shopJoinery.ts";
import { made, type Recipes } from "./common.ts";
import { SIGNAL, TRUNK } from "./sizes.ts";

const ENAMEL = [0x24324f, 0x2f5d46, 0xb0322c, 0x24324f, 0x6d5080] as const;
const FLEET_NUMBERS = ["104", "117", "4", "131", "88"] as const;
const LENSES = { stop: 0xff3b2a, go: 0x3dff9a } as const;
const ROUND = { smooth: 60 } as const;

function wheel(a: Carver): void {
  const radius = 0.33;
  a.at([0, -0.09, radius], [UP - 0.16, 0, 0], () => {
    a.lathe([[0.27, 0.045], [0.31, 0.05], [0.315, -0.02], [radius, -0.028], [radius, -0.045], [0.27, -0.045], [0.262, 0], [0.27, 0.045]], [0, 0, 0], 0x7d8288, 36, { ...ROUND, isOpen: true });
    turned(a, [[0.085, -0.05], [0.085, 0.05], [0.06, 0.062], [0.045, 0.062], [0.045, 0.03], [0, 0.03]], [0, 0, 0], 0x5a4a40, 20);
    for (let i = 0; i < 8; i += 1) {
      const turn = (i / 8) * TAU;
      a.tube([[Math.cos(turn) * 0.07, Math.sin(turn) * 0.07, 0.01], [Math.cos(turn + 0.12) * 0.17, Math.sin(turn + 0.12) * 0.17, 0.02], [Math.cos(turn) * 0.272, Math.sin(turn) * 0.272, 0]], 0.017, 0x6b5a4e, 7);
    }
    for (let i = 0; i < 5; i += 1) a.cylinder(0.009, 0.012, [Math.cos((i / 5) * TAU) * 0.066, Math.sin((i / 5) * TAU) * 0.066, 0.062], STEEL, 0, 6);
  });
  for (const x of SIDES) a.box([0.07, 0.12, 0.05], [x * 0.13, -0.1, 0.025], OAK, 0.008, { turn: [0, x * -0.3, 0] });
}

function signal(a: Carver): void {
  turned(a, [[0.15, 0], [0.15, 0.02], [0.09, 0.05], [0.035, 0.07]], [0, 0, 0], IRON, 20);
  a.cylinder(0.024, 0.84, [0, 0, 0.03], CREAM, 0, 12);
  for (const z of [0.25, 0.55]) a.cylinder(0.0255, 0.1, [0, 0, z], 0xb0322c, 0, 12);
  a.box([0.17, 0.12, 0.36], [0, 0, 1.03], IRON, 0.02);
  a.box([0.19, 0.14, 0.02], [0, 0, 1.22], IRON, 0.008);
  for (const up of [SIGNAL.stop, SIGNAL.go]) {
    a.ring(0.056, 0.008, [0, -0.062, up], BRASS, 20, 6, [UP, 0, 0]);
    a.ball(0.05, [0, -0.052, up], 0x1c2a28, 2, { stretch: [1, 0.4, 1] });
    a.tube(Array.from({ length: 9 }, (_, i) => [Math.cos((i / 8) * Math.PI) * 0.064, -0.09, up + Math.sin((i / 8) * Math.PI) * 0.064] as const), 0.011, IRON, 5);
  }
  a.write("4", 0.07, [0.055, -0.064, 0.885], CREAM, [0, 0, 0], 0.004);
}

const lens = (color: number) => (a: Carver) => a.ball(0.052, [0, -0.055, 0], color, 2, { stretch: [1, 0.45, 1], ...LIT });

function numbers(a: Carver): void {
  a.box([1.3, 0.022, 0.05], [0, -0.011, 0.1], WALNUT, 0.006);
  along(5, 1.26, (x, i) => {
    const tilt = (a.random() - 0.5) * 0.09;
    a.at([x, -0.026, 0], [0, tilt, 0], () => {
      a.at([0, 0, 0], [UP, 0, 0], () => {
        a.cylinder(0.115, 0.008, [0, 0, 0], CREAM, 0.002, 28);
        a.cylinder(0.104, 0.009, [0, 0, 0.001], ENAMEL[i]!, 0, 28);
      });
      const name = FLEET_NUMBERS[i]!;
      a.print(name, 0.085, [0, -0.012, 0], CREAM, [0, 0, 0], 0.002);
      for (const up of SIDES) a.ball(0.006, [0, -0.01, up * 0.09], BRASS, 1);
    });
  });
}

function trunk(a: Carver): void {
  const { wide, deep, high } = TRUNK;
  const board = 0.018;
  for (const y of [-board / 2, board / 2 - deep]) a.box([wide, board, high], [0, y, high / 2], 0x5d6b4a, 0.004);
  for (const x of SIDES) {
    a.box([board, deep - board * 2, high], [x * (wide / 2 - board / 2), -deep / 2, high / 2], 0x5d6b4a, 0.004);
    a.tube([[x * (wide / 2 + 0.004), -deep / 2 - 0.07, high * 0.62], [x * (wide / 2 + 0.03), -deep / 2 - 0.05, high * 0.56], [x * (wide / 2 + 0.03), -deep / 2 + 0.05, high * 0.56], [x * (wide / 2 + 0.004), -deep / 2 + 0.07, high * 0.62]], 0.008, 0x6f4426, 6);
    a.box([0.035, deep + 0.012, high], [x * wide * 0.3, -deep / 2, high / 2], OAK, 0.004);
  }
  a.box([wide - 0.04, deep - 0.04, 0.02], [0, -deep / 2, 0.02], WALNUT);
  a.box([0.07, 0.012, 0.09], [0, -deep - 0.006, high - 0.05], BRASS, 0.004);
  a.write("LINE 4", 0.075, [0, -deep - 0.003, high * 0.36], 0xe8c878, [0, 0, 0], 0.003);
  for (const [i, color] of [0xefe5d2, 0x24324f, 0xefe5d2, 0xd8ccb4].entries()) {
    const [long, shift, y, z] = [wide * 0.7, (i % 2) * 0.05 - 0.03, -0.1 - i * 0.075, 0.2 + (i % 2) * 0.05];
    a.cylinder(0.045, long, [shift - long / 2, y, z], color, 0, 12, { turn: [0, UP, 0] });
    a.cylinder(0.018, long + 0.08, [shift - long / 2 - 0.04, y, z], OAK, 0, 10, { turn: [0, UP, 0] });
  }
}

function lid(a: Carver): void {
  const { wide, deep } = TRUNK;
  a.box([wide + 0.02, deep + 0.015, 0.05], [0, -deep / 2, 0.025], 0x5d6b4a, 0.012);
  a.box([wide - 0.05, deep - 0.05, 0.004], [0, -deep / 2, -0.001], 0xc9a77a);
  for (const x of SIDES) {
    a.box([0.036, deep + 0.024, 0.058], [x * wide * 0.3, -deep / 2, 0.026], OAK, 0.005);
    a.box([0.05, 0.02, 0.03], [x * wide * 0.3, -0.004, 0.012], BRASS, 0.003);
  }
  a.box([0.05, 0.012, 0.05], [0, -deep - 0.012, 0.01], BRASS, 0.004);
}

function umbrellas(a: Carver): void {
  turned(a, [[0, 0.012], [0.125, 0.012], [0.13, 0], [0.14, 0.03], [0.135, 0.42], [0.145, 0.45], [0.125, 0.45], [0.122, 0.03]], [0, -0.17, 0], 0x3f5a50, 22);
  for (const z of [0.12, 0.34]) a.ring(0.138, 0.006, [0, -0.17, z], BRASS, 22, 5);
  for (const [i, color] of [0x24262c, 0xb0322c, 0x3f6f9f, 0xe0a030].entries()) {
    const turn = i * 1.7 + 0.4;
    a.at([Math.cos(turn) * 0.05, -0.17 + Math.sin(turn) * 0.05, 0.03], [Math.sin(turn) * -0.13, Math.cos(turn) * 0.13, turn], () => {
      turned(a, [[0.008, 0], [0.012, 0.09], [0.034, 0.5], [0.026, 0.58], [0.01, 0.62]], [0, 0, 0], color, 9);
      a.ring(0.032, 0.005, [0, 0, 0.46], CREAM, 9, 4);
      a.tube([[0, 0, 0.6], [0, 0, 0.74], [0.015, 0, 0.775], [0.045, 0, 0.78], [0.062, 0, 0.75]], 0.009, i % 2 ? WALNUT : OAK, 7);
      a.tube([[0.03, 0, 0.47], [0.055, 0.01, 0.42]], 0.0015, CREAM, 3);
      a.box([0.034, 0.002, 0.055], [0.058, 0.01, 0.39], 0xe9c46a);
    });
  }
}

export const TRAM_SALVAGE: Recipes = {
  tram_wheel: made(101, wheel, 0.2),
  tram_signal: made(102, signal, 0.2),
  tram_signal_stop: made(103, lens(LENSES.stop), 0),
  tram_signal_go: made(103, lens(LENSES.go), 0),
  tram_numbers: made(104, numbers, 0),
  tram_trunk: made(105, trunk, 0.2),
  tram_trunk_lid: made(106, lid, 0),
  tram_umbrellas: made(107, umbrellas, 0.1),
};
