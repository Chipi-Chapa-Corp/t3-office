import { cakeStand, croissant } from "../bakery/pastries.ts";
import { Carver } from "../carver.ts";
import { blend, type Vec } from "../sculptor.ts";
import { along, BRASS, counter, COUNTER_TOP as TOP, CREAM, IRON, SIDES, STEEL, TAU, UP, WALNUT, WHITE } from "../shopJoinery.ts";

const [ENAMEL, CHROME, DARK, COFFEE, CREMA, MILK, BEANS, HOPPER] = [0x9c3f38, 0xc9d0d4, 0x1f2226, 0x3a2318, 0xc08a4c, 0xfaf6ee, 0x3b2417, 0x8a5f42];
const MACHINE: Vec = [-0.4, 0.06, TOP];
const GROUPS = [-0.17, 0.13] as const;

export function cup(a: Carver, [x, y, z]: Vec, turn: number, color: number, filled: number | null, hasSaucer = true): void {
  a.at([x, y, z], [0, 0, turn], () => a.good("cup", () => {
    const foot = hasSaucer ? 0.007 : 0;
    if (hasSaucer) a.lathe([[0.026, 0], [0.03, 0.003], [0.056, 0.0095], [0.0675, 0.0135], [0.066, 0.0155], [0.05, 0.0115], [0.03, 0.006], [0, 0.006]], [0, 0, 0], color, 24, { smooth: 60 });
    a.lathe([[0.02, 0], [0.022, 0.004], [0.036, 0.018], [0.0425, 0.04], [0.0435, 0.06], [0.0415, 0.0605], [0.0395, 0.05]], [0, 0, foot], color, 22, { smooth: 65 });
    a.lathe([[0.0398, 0.049], [0.03, 0.0495], [0, 0.05]], [0, 0, foot], filled ?? blend(color, IRON, 0.25), 20, { isOpen: true, smooth: 80 });
    a.tube([[0.04, 0, foot + 0.049], [0.058, 0, foot + 0.049], [0.062, 0, foot + 0.034], [0.052, 0, foot + 0.022], [0.0375, 0, foot + 0.021]], 0.0042, color, 7);
  }));
}

function portafilter(a: Carver): void {
  a.lathe([[0.024, -0.03], [0.034, -0.024], [0.0355, 0], [0.038, 0.002], [0.038, 0.008], [0.0325, 0.008], [0.031, -0.002], [0, -0.003]], [0, 0, 0], CHROME, 20, { smooth: 45 });
  a.lathe([[0.0305, -0.0015], [0, 0.0005]], [0, 0, 0], BEANS, 16, { isOpen: true });
  a.tube([[0, -0.034, -0.008], [0, -0.075, -0.012]], 0.0085, CHROME, 9);
  a.tube([[0, -0.072, -0.012], [0, -0.1, -0.016], [0, -0.165, -0.027], [0, -0.178, -0.029]], 0.0128, WALNUT, 10);
  a.lathe([[0.0135, 0], [0.0135, 0.007]], [0, -0.075, -0.012], BRASS, 12, { turn: [UP, 0, 0] });
  for (const side of SIDES) a.tube([[0, 0, -0.027], [side * 0.012, 0, -0.04], [side * 0.014, 0, -0.052]], 0.0052, CHROME, 7);
}

function machine(a: Carver): void {
  a.at(MACHINE, [0, 0, 0], () => {
    for (const x of SIDES) for (const y of SIDES) a.cylinder(0.02, 0.03, [x * 0.31, y * 0.15, 0], DARK, 0.004, 14);
    a.box([0.72, 0.43, 0.052], [0, 0, 0.056], CHROME, 0.014);
    a.box([0.6, 0.16, 0.006], [0, -0.115, 0.082], DARK);
    along(20, 0.59, (x) => a.box([0.013, 0.158, 0.006], [x, -0.115, 0.087], STEEL, 0.002));
    a.box([0.7, 0.22, 0.27], [0, 0.095, 0.215], ENAMEL, 0.03);
    a.box([0.64, 0.012, 0.13], [0, -0.0165, 0.165], CHROME, 0.005);
    a.box([0.72, 0.34, 0.095], [0, 0.03, 0.3825], ENAMEL, 0.028);
    a.box([0.724, 0.344, 0.008], [0, 0.03, 0.37], CHROME, 0.003);
    a.write("VAPORE", 0.034, [0.17, -0.1415, 0.392], CREAM, [0, 0, 0], 0.0026);
    for (const x of GROUPS) {
      a.lathe([[0.03, 0], [0.043, 0.006], [0.045, 0.03], [0.036, 0.038], [0.036, 0.075]], [x, -0.075, 0.262], CHROME, 22, { smooth: 40 });
      a.at([x, -0.075, 0.256], [0, 0, x < 0 ? -0.22 : 0.08], () => portafilter(a));
    }
    for (const [i, x] of [-0.29, -0.262, -0.234].entries()) a.cylinder(0.0085, 0.007, [x, -0.138, 0.395], [0x6fae7a, CREAM, CREAM][i]!, 0.002, 12, { turn: [UP, 0, 0] });
    a.at([-0.12, -0.137, 0.39], [UP, 0, 0], () => {
      a.lathe([[0.033, 0], [0.034, 0.008], [0.03, 0.011], [0.029, 0.006], [0, 0.006]], [0, 0, 0], BRASS, 24, { smooth: 40 });
      a.cylinder(0.0285, 0.0015, [0, 0, 0.0055], CREAM, 0, 22);
      for (let i = 0; i < 8; i += 1) a.box([0.0018, 0.005, 0.001], [Math.sin(-2.3 + i * 0.66) * 0.023, Math.cos(-2.3 + i * 0.66) * 0.023, 0.0074], i > 5 ? ENAMEL : DARK, 0, { turn: [0, 0, 2.3 - i * 0.66] });
      a.box([0.0024, 0.022, 0.0014], [0.006, 0.007, 0.0084], ENAMEL, 0, { turn: [0, 0, -0.7] });
    });
    for (const side of SIDES) {
      a.tube([[side * 0.33, -0.1, 0.345], [side * 0.335, -0.135, 0.33], [side * 0.325, -0.15, 0.25], [side * 0.29, -0.14, 0.155]], 0.0062, CHROME, 9);
      a.lathe([[0.012, 0], [0.024, 0.005], [0.026, 0.018], [0.02, 0.028], [0, 0.03]], [side * 0.36, -0.03, 0.39], DARK, 12, { turn: [0, side * UP, 0], smooth: 35 });
    }
    const rail = [[-0.33, -0.12], [0.33, -0.12], [0.33, 0.18], [-0.33, 0.18]] as const;
    a.tube(rail.map(([x, y]): Vec => [x, y, 0.462]), 0.0045, BRASS, 7, { isClosed: true });
    for (const [x, y] of [...rail, [0, -0.12], [0, 0.18]] as const) a.tube([[x, y, 0.428], [x, y, 0.462]], 0.0038, BRASS, 6);
    along(6, 0.6, (x, i) => cup(a, [x, -0.055, 0.43], 2.1 + (i % 3) * 0.3, i % 4 === 1 ? 0x7fa3a8 : CREAM, null, false));
    along(5, 0.52, (x, i) => cup(a, [x + 0.03, 0.055, 0.43], 0.7 + (i % 2) * 0.5, i === 3 ? 0xd9a441 : CREAM, null, false));
    catCup(a, [0.27, 0.13, 0.43]);
    cup(a, [GROUPS[0] - 0.008, -0.085, 0.09], -0.6, WHITE, CREMA);
    pitcher(a, [0.268, -0.135, 0.09]);
  });
}

function catCup(a: Carver, at: Vec): void {
  a.at(at, [0, 0, 0.1], () => {
    a.lathe([[0.02, 0], [0.036, 0.016], [0.0425, 0.04], [0.0435, 0.062], [0.041, 0.062], [0.039, 0.05], [0, 0.05]], [0, 0, 0], 0x2f3036, 22, { smooth: 65 });
    for (const side of SIDES) {
      a.plate([[-0.012, 0], [0.012, 0], [side * 0.003, 0.021]], 0.004, [side * 0.024, -0.031, 0.059], 0x2f3036, 0.001, { turn: [UP, 0, 0] });
      a.ball(0.0034, [side * 0.013, -0.0405, 0.041], 0xf0d060, 1);
      for (const up of [0.028, 0.0235]) a.box([0.016, 0.001, 0.0012], [side * 0.023, -0.0345, up], CREAM, 0, { turn: [0, side * -0.12, side * 0.55] });
    }
    a.ball(0.0024, [0, -0.0415, 0.032], 0xe89ab4, 1);
  });
}

function pitcher(a: Carver, at: Vec): void {
  a.at(at, [0, 0, 0.5], () => a.good("mug", () => {
    a.lathe([[0.036, 0], [0.039, 0.004], [0.04, 0.03], [0.033, 0.07], [0.036, 0.09], [0.034, 0.0895], [0.0315, 0.07]], [0, 0, 0], CHROME, 22, { smooth: 60 });
    a.lathe([[0.0318, 0.069], [0.018, 0.0705], [0, 0.0735]], [0, 0, 0], MILK, 18, { isOpen: true, smooth: 80 });
    a.plate([[-0.01, 0], [0.01, 0], [0, 0.017]], 0.003, [0, -0.0335, 0.085], CHROME, 0.001, { turn: [0.5, 0, Math.PI] });
    a.tube([[0, 0.034, 0.078], [0, 0.06, 0.074], [0, 0.063, 0.045], [0, 0.04, 0.022]], 0.0042, CHROME, 7);
  }));
}

function grinder(a: Carver, at: Vec): void {
  a.at(at, [0, 0, -0.1], () => {
    a.box([0.15, 0.2, 0.03], [0, -0.01, 0.017], DARK, 0.009);
    a.lathe([[0.062, 0.03], [0.066, 0.036], [0.066, 0.17], [0.054, 0.185], [0.054, 0.215], [0.06, 0.222]], [0, 0.025, 0], ENAMEL, 26, { smooth: 40 });
    a.lathe([[0.034, 0.216], [0.088, 0.292], [0.092, 0.35], [0.089, 0.352]], [0, 0.025, 0], HOPPER, 26, { smooth: 40 });
    a.lathe([[0.088, 0.335], [0.05, 0.346], [0, 0.35]], [0, 0.025, 0], BEANS, 20, { isOpen: true, smooth: 60 });
    for (let i = 0; i < 26; i += 1) {
      const [turn, out] = [i * 2.39996, 0.078 * Math.sqrt((i + 0.5) / 26)];
      a.ball(0.0068, [Math.cos(turn) * out, 0.025 + Math.sin(turn) * out, 0.35 - out * 0.12], i % 3 ? BEANS : 0x54341f, 1, { stretch: [0.7, 1, 0.55], turn: [0, 0, i] });
    }
    a.at([0.1, 0.13, 0.17], [-1.25, 0, -0.5], () => {
      a.lathe([[0.094, 0], [0.095, 0.007], [0.04, 0.016], [0.012, 0.018], [0.014, 0.03], [0, 0.034]], [0, 0, 0], DARK, 24, { smooth: 45 });
    });
    a.box([0.05, 0.05, 0.03], [0, -0.055, 0.15], CHROME, 0.009);
    a.lathe([[0.012, 0], [0.018, 0.035]], [0, -0.075, 0.105], CHROME, 12, { isOpen: true });
    for (const side of SIDES) a.tube([[side * 0.03, -0.04, 0.075], [side * 0.03, -0.1, 0.075]], 0.004, STEEL, 6);
    a.lathe([[0.034, 0], [0.012, 0.006], [0, 0.011]], [0.012, -0.075, 0.032], BEANS, 12, { isOpen: true, smooth: 80 });
  });
}

function tamping(a: Carver, at: Vec): void {
  a.at(at, [0, 0, -0.5], () => {
    a.box([0.13, 0.17, 0.008], [0, 0, 0.004], DARK, 0.003);
    a.at([0, 0.01, 0.047], [0.1, 0, 0], () => portafilter(a));
    a.at([0.115, 0.03, 0], [0, 0, 0], () => a.good("tool", () => {
      a.lathe([[0.0285, 0], [0.029, 0.003], [0.029, 0.011], [0.011, 0.018], [0.0095, 0.03], [0.017, 0.045], [0.0205, 0.064], [0.014, 0.077], [0, 0.079]], [0, 0, 0], WALNUT, 18, { smooth: 55 });
      a.lathe([[0.0287, 0], [0.0293, 0.003], [0.0293, 0.0112], [0.012, 0.0182]], [0, 0, 0], CHROME, 18, { smooth: 45 });
    }));
    for (let i = 0; i < 14; i += 1) a.box([0.003, 0.003, 0.0016], [Math.cos(i * 2.4) * (0.04 + (i % 4) * 0.014), Math.sin(i * 2.4) * (0.05 + (i % 3) * 0.012), 0.0088], COFFEE, 0, { turn: [0, 0, i] });
  });
}

export function coffeeBar(): Carver {
  const a = new Carver(315, 0.3);
  counter(a, 1.9);
  machine(a);
  grinder(a, [0.13, 0.09, TOP]);
  tamping(a, [0.36, 0.06, TOP]);
  a.at([0.66, 0.05, TOP], [0, 0, 0], () => {
    cakeStand(a, 0.155, 0.11, CREAM);
    for (const [x, y, z, turn] of [[-0.07, -0.042, 0, 0.3], [0.066, -0.046, 0, 2.2], [0.005, 0.07, 0, 4.1], [0, -0.005, 0.043, 1.2]] as const) croissant(a, [x, y, 0.121 + z], turn);
  });
  cup(a, [0.86, 0.2, TOP], 2.6, WHITE, COFFEE);
  a.at([0.79, 0.235, TOP + 0.004], [0, 0, 0.9], () => {
    a.lathe([[0.009, 0], [0.007, 0.0025], [0, 0.003]], [0, 0.052, 0], STEEL, 10, { stretch: [0.8, 1.35, 1] });
    a.tube([[0, 0.044, 0.002], [0, 0, 0.004], [0, -0.05, 0.001]], 0.002, STEEL, 5);
  });
  for (const [i, turn] of [0.3, 1.1].entries()) for (let k = 0; k < TAU; k += TAU) a.lathe([[0.026, 0], [0.056, 0.0065], [0.0675, 0.0105], [0.066, 0.0125], [0.03, 0.004], [0, 0.004]], [0.49 + i * 0.002, 0.235, TOP + i * 0.009], i ? 0x7fa3a8 : CREAM, 24, { smooth: 60, turn: [0, 0, turn] });
  return a;
}
