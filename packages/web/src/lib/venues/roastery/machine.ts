import { Carver } from "../../world/carver.ts";
import { CHROME_CODE, type Vec } from "../../world/sculptor.ts";
import { BRASS, IRON, LIT, OAK, SIDES, STEEL, TAU, UP, WALNUT } from "../../world/shopJoinery.ts";
import { enlarged, GLOSSY, scattered } from "../kitchen/ingredients.ts";
import { CHART, CHUTE, DRUM, GLASS, HOPPER, LEVER, TRAY } from "./places.ts";
import { heatAt, type Line, LINES, PAPER } from "./roast.ts";

const ENAMEL = 0x7a2a26;
const CAST = 0x23272b;
const SHINY = { code: CHROME_CODE } as const;
const FACING: Vec = [UP, 0, 0];

function rivets(a: Carver, radius: number, count: number, y: number): void {
  for (let i = 0; i < count; i += 1) a.ball(0.011, [Math.cos((i / count) * TAU) * radius, y, DRUM.up + Math.sin((i / count) * TAU) * radius], BRASS, 1, { ...SHINY, stretch: [1, 0.6, 1] });
}

const roaster = (): Carver => {
  const a = new Carver(1801, 0.5);
  const { up, radius, front, back } = DRUM;
  a.box([0.98, 1.06, 0.07], [0, -0.02, 0.035], CAST, 0.02, GLOSSY);
  for (const x of SIDES) for (const y of [-0.42, 0.36]) {
    a.lathe([[0.075, 0], [0.05, 0.04], [0.036, 0.12], [0.044, 0.34], [0.07, 0.4]], [x * 0.38, y, 0.06], CAST, 12, { ...GLOSSY, isOpen: true });
    a.ring(0.052, 0.011, [x * 0.38, y, 0.12], BRASS, 14, 5);
  }
  a.box([0.94, 0.94, 0.3], [0, -0.02, 0.6], ENAMEL, 0.03, GLOSSY);
  a.box([0.82, 0.02, 0.2], [0, -0.49, 0.6], CAST, 0.012);
  a.box([0.6, 0.012, 0.09], [0, -0.492, 0.585], 0x100c0b);
  for (let i = 0; i < 6; i += 1) a.cylinder(0.016, 0.1, [-0.25 + i * 0.1, -0.47, 0.545], BRASS, 0.003, 8, SHINY);
  a.box([0.022, 0.6, 0.16], [0.475, -0.02, 0.6], CAST, 0.006);
  for (let i = 0; i < 6; i += 1) a.box([0.014, 0.5, 0.009], [0.488, -0.02, 0.54 + i * 0.024], STEEL, 0.002);
  a.lathe([[radius, front + 0.03], [radius, back]], [0, 0, up], ENAMEL, 40, { ...GLOSSY, turn: [-UP, 0, 0], isOpen: true });
  for (const y of [front + 0.1, 0, back - 0.06]) a.ring(radius + 0.004, 0.012, [0, y, up], BRASS, 40, 6, FACING);
  a.lathe([[0, 0], [radius + 0.045, 0], [radius + 0.05, 0.012], [radius + 0.05, 0.04], [radius + 0.03, 0.055], [0, 0.055]], [0, front + 0.05, up], CAST, 44, { ...GLOSSY, turn: FACING });
  a.ring(radius + 0.02, 0.007, [0, front - 0.006, up], BRASS, 44, 5, FACING);
  rivets(a, radius + 0.034, 20, front - 0.004);
  a.lathe([[0, 0], [radius, 0], [radius - 0.03, 0.05], [0.1, 0.09], [0, 0.09]], [0, back, up], CAST, 36, { ...GLOSSY, turn: [-UP, 0, 0] });
  a.box([0.2, 0.3, 0.42], [0, 0.42, 1.02], CAST, 0.02, GLOSSY);
  a.lathe([[GLASS.radius + 0.022, 0], [GLASS.radius + 0.024, 0.016], [GLASS.radius, 0.022], [GLASS.radius, 0.004], [0, 0.004]], [GLASS.x, front - 0.004, GLASS.up], BRASS, 26, { ...SHINY, turn: FACING });
  a.lathe([[GLASS.radius - 0.002, 0], [0, 0.0005]], [GLASS.x, front - 0.011, GLASS.up], 0x1b0f0a, 24, { turn: FACING, isOpen: true });
  for (let i = 0; i < 4; i += 1) a.ball(0.007, [GLASS.x + Math.cos(i * UP + 0.8) * 0.096, front - 0.025, GLASS.up + Math.sin(i * UP + 0.8) * 0.096], CAST, 1);
  a.lathe([[0.075, 0], [0.077, 0.014], [0.066, 0.02], [0, 0.02]], [0.17, front - 0.002, 1.4], 0xf4ecd8, 26, { ...GLOSSY, turn: FACING });
  a.ring(0.075, 0.009, [0.17, front - 0.016, 1.4], BRASS, 26, 6, FACING);
  for (let i = 0; i < 9; i += 1) a.box([0.003, 0.002, 0.013], [0.17 + Math.sin(-2.1 + i * 0.525) * 0.056, front - 0.023, 1.4 + Math.cos(-2.1 + i * 0.525) * 0.056], IRON, 0, { turn: [0, -2.1 + i * 0.525, 0] });
  a.cylinder(0.017, 0.12, [-0.02, front - 0.1, 1.4], STEEL, 0.003, 10, { ...SHINY, turn: FACING });
  a.lathe([[0.008, 0], [0.02, 0.01], [0.022, 0.05], [0.014, 0.066], [0, 0.068]], [-0.02, front - 0.05, 1.4], WALNUT, 12, { ...GLOSSY, turn: FACING });
  const lip = CHUTE.up;
  a.box([0.24, 0.05, 0.17], [0, front - 0.02, lip + 0.03], STEEL, 0.01, SHINY);
  a.box([0.22, 0.17, 0.012], [0, front - 0.09, lip - 0.055], STEEL, 0.004, { ...SHINY, turn: [0.5, 0, 0] });
  for (const x of SIDES) a.box([0.01, 0.17, 0.06], [x * 0.108, front - 0.09, lip - 0.028], STEEL, 0.003, { ...SHINY, turn: [0.5, 0, 0] });
  a.tube([[0.13, front - 0.03, lip + 0.05], [0.2, front - 0.05, lip + 0.05], [0.21, front - 0.13, lip + 0.05]], 0.009, IRON, 7);
  a.ball(0.024, [0.21, front - 0.145, lip + 0.05], WALNUT, 2, GLOSSY);
  a.lathe([[0.07, up + radius - 0.03], [0.075, HOPPER.up - 0.24], [0.21, HOPPER.up - 0.02], [0.215, HOPPER.up], [0.2, HOPPER.up], [0.066, HOPPER.up - 0.23]], [0, -HOPPER.ahead, 0], STEEL, 28, { ...SHINY, isOpen: true });
  a.ring(0.212, 0.009, [0, -HOPPER.ahead, HOPPER.up], BRASS, 28, 6);
  a.box([0.2, 0.012, 0.03], [0.09, -HOPPER.ahead, HOPPER.up - 0.26], BRASS, 0.004, SHINY);
  a.box([0.1, 0.18, 0.22], [0.45, 0.14, up - 0.02], CAST, 0.02, GLOSSY);
  a.lathe([[0.15, 0], [0.155, 0.02], [0.13, 0.04], [0.05, 0.045], [0, 0.045]], [0.5, 0.14, up - 0.02], ENAMEL, 26, { ...GLOSSY, turn: [0, UP, 0] });
  a.ring(0.115, 0.006, [0.548, 0.14, up - 0.02], BRASS, 24, 5, [0, UP, 0]);
  a.box([0.05, 0.12, 0.1], [LEVER.x - 0.02, -LEVER.ahead, LEVER.up], CAST, 0.012, GLOSSY);
  for (let i = 0; i < 5; i += 1) a.box([0.004, 0.004, 0.016], [LEVER.x + 0.008, -LEVER.ahead + Math.sin((i - 2) * 0.45) * 0.055, LEVER.up + 0.02 + Math.cos((i - 2) * 0.45) * 0.055], BRASS, 0, { turn: [(i - 2) * -0.45, 0, 0] });
  a.box([0.3, 0.004, 0.075], [0, front - 0.007, 1.585], BRASS, 0.003, SHINY);
  a.write("VESTA", 0.026, [0, front - 0.011, 1.585], CAST, [0, 0, 0], 0.0022);

  const { ahead, top, radius: wide } = TRAY;
  a.lathe([[0.19, 0], [0.16, 0.03], [0.06, 0.09], [0.05, 0.5], [0.12, top - 0.2], [0.2, top - 0.16]], [0, -ahead, 0], CAST, 26, { ...GLOSSY, isOpen: true });
  a.lathe([[0.16, top - 0.17], [wide - 0.01, top - 0.15], [wide, top - 0.13], [wide, top - 0.005], [wide + 0.008, top], [wide - 0.012, top], [wide - 0.016, top - 0.07], [0, top - 0.07]], [0, -ahead, 0], STEEL, 48, { ...SHINY, isOpen: true });
  a.ring(wide, 0.012, [0, -ahead, top], BRASS, 48, 6);
  scattered(a, 90, wide - 0.05, (x, y) => a.lathe([[0.006, 0], [0, 0.0006]], [x, y - ahead, top - 0.0695], 0x3a3f45, 5, { isOpen: true }));
  a.box([0.16, 0.36, 0.1], [0, -0.55, 0.56], CAST, 0.02, GLOSSY);
  a.box([0.17, 0.05, 0.11], [wide - 0.1, -ahead - wide + 0.12, top - 0.2], CAST, 0.012, { ...GLOSSY, turn: [0, 0, 0.75] });
  return a;
};

const chimney = (): Carver => {
  const a = new Carver(1802, 0.3);
  const color = 0x8d9399;
  const elbow = Array.from({ length: 9 }, (_, i): Vec => [0, 0.34 - Math.cos((i / 8) * UP) * 0.2, 1.88 + Math.sin((i / 8) * UP) * 0.2]);
  a.tube([[0, 0.14, 1.62], ...elbow, [0, 0.55, 2.08]], 0.075, color, 18, SHINY);
  a.lathe([[0.02, 1.02], [0.05, 1.06], [0.17, 1.5], [0.175, 2.18], [0.16, 2.22], [0.08, 2.24], [0.08, 2.8]], [0, 0.62, 0], color, 26, { ...SHINY, isOpen: true });
  for (const [r, z] of [[0.177, 1.52], [0.178, 2.16], [0.083, 2.42], [0.083, 2.7]] as const) a.ring(r, 0.007, [0, 0.62, z], 0x6b7076, 26, 5);
  a.lathe([[0.12, 0], [0.13, 0.02], [0.13, 0.3], [0.12, 0.31]], [0, 0.62, 0.72], IRON, 20, { ...GLOSSY, isOpen: true });
  for (const x of SIDES) a.tube([[x * 0.09, 0.62, 0], [x * 0.12, 0.62, 0.74]], 0.012, IRON, 6);
  return a;
};

const lever = (): Carver => {
  const a = enlarged(1803, 0.05);
  a.lathe([[0.02, -0.008], [0.022, 0], [0.02, 0.012], [0, 0.014]], [0, 0, 0], BRASS, 16, { ...SHINY, turn: [0, UP, 0] });
  a.tube([[0.012, 0, 0.01], [0.022, 0, LEVER.long - 0.04]], 0.0065, STEEL, 8, SHINY);
  a.lathe([[0.007, 0], [0.013, 0.01], [0.015, 0.035], [0.01, 0.055], [0, 0.057]], [0.022, 0, LEVER.long - 0.05], WALNUT, 12, GLOSSY);
  return a;
};

const needle = (): Carver => {
  const a = enlarged(1804, 0);
  a.plate([[-0.004, -0.016], [0.004, -0.016], [0.0012, 0.056], [-0.0012, 0.056]], 0.002, [0, 0, 0], 0xb5382a, 0, { turn: FACING });
  a.cylinder(0.007, 0.005, [0, 0, 0], BRASS, 0.001, 10, { ...SHINY, turn: FACING });
  return a;
};

const burner = (): Carver => {
  const a = enlarged(1805, 0);
  a.lathe([[0.006, 0], [0.014, 0.012], [0.011, 0.034], [0.004, 0.056], [0, 0.066]], [0, 0, 0], 0x4b8dff, 8, { ...LIT, isOpen: true });
  a.lathe([[0.003, 0.006], [0.0075, 0.016], [0.004, 0.04], [0, 0.046]], [0, -0.008, 0], 0xffd27a, 7, { ...LIT, isOpen: true });
  return a;
};

export function bean(a: Carver, at: Vec, turn: Vec, size: number): void {
  a.ball(size, at, 0xffffff, 1, { paint: true, stretch: [1.32, 0.95, 0.62], turn, smooth: 80, foot: 0xb8b0a8 });
  a.at(at, turn, () => a.box([size * 2, size * 0.16, size * 0.1], [0, 0, size * 0.6], 0x8a7a70, 0, { paint: true }));
}

function heap(a: Carver, radius: number, high: number, count: number, size: number): void {
  const rise = (away: number) => high * (1 - (away / radius) ** 2 * 0.75);
  a.lathe([[radius, 0], ...[1, 0.8, 0.6, 0.4, 0.2, 0].map((share): [number, number] => [share * radius, rise(share * radius) * 0.94])], [0, 0, 0], 0xb0a8a0, 30, { paint: true, isOpen: true, smooth: 80 });
  scattered(a, count, radius * 0.98, (x, y) => bean(a, [x, y, rise(Math.hypot(x, y))], [(a.random() - 0.5) * 1.1, (a.random() - 0.5) * 1.1, a.random() * TAU], size * (0.9 + a.random() * 0.25)));
}

const cooling = (): Carver => {
  const a = new Carver(1806, 0);
  heap(a, TRAY.radius - 0.022, 0.05, 110, 0.018);
  return a;
};

const tumbling = (): Carver => {
  const a = enlarged(1807, 0.03);
  a.plate(Array.from({ length: 17 }, (_, i): [number, number] => [Math.cos((i / 16) * Math.PI + 3.5) * (GLASS.radius - 0.005), Math.sin((i / 16) * Math.PI + 3.5) * (GLASS.radius - 0.005)]), 0.002, [0, 0, 0], 0xa09890, 0, { paint: true, turn: FACING });
  for (let i = 0; i < 26; i += 1) {
    const [turn, away] = [3.5 + a.random() * Math.PI, Math.sqrt(a.random()) * 0.066];
    bean(a, [Math.cos(turn) * away, -0.004, Math.sin(turn) * away], [UP + (a.random() - 0.5), 0, a.random() * TAU], 0.0085);
  }
  return a;
};

const pouringBeans = (): Carver => {
  const a = enlarged(1808, 0);
  for (let i = 0; i < 22; i += 1) bean(a, [(a.random() - 0.5) * 0.1, (a.random() - 0.5) * 0.04, (i / 22) * 0.24], [a.random() * TAU, a.random() * TAU, a.random() * TAU], 0.011);
  return a;
};

const stirrer = (): Carver => {
  const a = new Carver(1809, 0.1);
  const reach = TRAY.radius - 0.04;
  a.lathe([[0.034, -0.05], [0.034, 0.04], [0.022, 0.06], [0, 0.066]], [0, 0, 0], BRASS, 18, SHINY);
  for (let i = 0; i < 3; i += 1) a.at([0, 0, 0], [0, 0, (i / 3) * TAU], () => {
    a.box([reach, 0.018, 0.016], [reach / 2, 0, 0.022], STEEL, 0.004, SHINY);
    for (const x of [0.16, 0.27, 0.37]) a.box([0.075, 0.007, 0.07], [x, 0, -0.012], STEEL, 0.002, { ...SHINY, turn: [0, 0, 0.6] });
  });
  return a;
};

export const onPaper = (seconds: number, heat: number): readonly [x: number, up: number] => [(seconds / PAPER.seconds - 0.5) * CHART.width, ((heat - PAPER.low) / (PAPER.high - PAPER.low) - 0.5) * CHART.height];
const curveOf = (line: Line, scale: number, y: number): Vec[] =>
  Array.from({ length: PAPER.seconds + 1 }, (_, second) => onPaper(second, heatAt(LINES[line].changes, second))).map(([x, up]): Vec => [x * scale, y, up * scale]);

function gridOf(a: Carver, scale: number, y: number, color: number): void {
  for (let second = 0; second <= PAPER.seconds; second += 4) a.quad(second % 16 ? 0.0024 : 0.005, CHART.height * scale, [onPaper(second, 0)[0] * scale, y, 0], color);
  for (let heat = PAPER.low; heat <= PAPER.high; heat += 30) a.quad(CHART.width * scale, 0.0024, [0, y, onPaper(0, heat)[1] * scale], color);
}

const chartOnTheWall = (): Carver => {
  const a = new Carver(1810, 0.1);
  const [wide, tall] = [CHART.width + 0.2, CHART.height + 0.3];
  a.box([wide + 0.1, 0.03, tall + 0.1], [0, 0, 0.03], OAK, 0.008, GLOSSY);
  a.box([wide, 0.006, tall], [0, -0.016, 0.03], 0xf2e8d0);
  for (const x of SIDES) a.box([0.1, 0.02, 0.03], [x * wide * 0.36, -0.03, 0.03 + tall / 2], IRON, 0.006, GLOSSY);
  gridOf(a, 1, -0.0205, 0xcdbf9f);
  a.print("ROAST", 0.07, [-0.52, -0.021, CHART.height / 2 + 0.085], 0x3a2a20, [0, 0, 0], 0.005);
  a.print("OUR HOUSE LINE", 0.034, [0.4, -0.021, CHART.height / 2 + 0.08], 0xb5382a, [0, 0, 0], 0.0026);
  for (const second of [0, 16, 32, 48]) a.print(String(second), 0.036, [onPaper(second, 0)[0], -0.021, -CHART.height / 2 - 0.045], 0x3a2a20, [0, 0, 0], 0.003);
  for (const heat of [70, 130, 190, 250]) a.print(String(heat), 0.03, [-CHART.width / 2 - 0.052, -0.021, onPaper(0, heat)[1] - 0.02], 0x3a2a20, [0, 0, 0], 0.0026);
  a.ribbon(curveOf("house", 1, -0.0225), 0.0055, 0xc4463a);
  a.box([0.42, 0.05, 0.02], [0.4, -0.04, -tall / 2 + 0.01], OAK, 0.005, GLOSSY);
  return a;
};

const ink = (): Carver => {
  const a = new Carver(1811, 0);
  a.quad(1, 0.014, [0, 0, 0], 0x1d2a4a);
  return a;
};

const pen = (): Carver => {
  const a = enlarged(1812, 0.03);
  a.tube([[0, -0.004, 0], [0.012, -0.016, 0.02]], 0.0035, BRASS, 6, SHINY);
  a.tube([[0.012, -0.016, 0.02], [0.075, -0.07, 0.12]], 0.0065, 0x24324f, 10, GLOSSY);
  return a;
};

function framed(a: Carver, wood: number): void {
  for (const side of SIDES) {
    a.box([0.036, 0.032, 0.56], [side * 0.352, 0, 0], wood, 0.008, GLOSSY);
    a.box([0.74, 0.032, 0.036], [0, 0, side * 0.262], wood, 0.008, GLOSSY);
  }
  a.box([0.7, 0.008, 0.52], [0, 0.008, 0], 0xf0e7d3);
}

const HILLS = [0xb9a78a, 0x8d7a60, 0x5f4d3b] as const;
const photograph = (): Carver => {
  const a = new Carver(1813, 0.03);
  framed(a, WALNUT);
  const scale = 0.42;
  const [half, low] = [(CHART.width * scale) / 2, (-CHART.height * scale) / 2];
  a.quad(half * 2, CHART.height * scale + 0.05, [0, 0.0015, 0.025], 0xe3cfa6);
  a.lathe([[0.035, 0], [0, 0.0004]], [0.05, 0.0005, 0.11], 0xfaf0d6, 20, { turn: FACING, isOpen: true });
  const ridge = curveOf("ridge", scale, -0.0005);
  a.sheet([ridge, ridge.map(([x]): Vec => [x, -0.0005, low])], [0, 1, 0], () => ({ color: HILLS[1] }), 80);
  a.sheet([ridge.map(([x, , up]): Vec => [x, -0.001, up]), ridge.map(([x, , up], i): Vec => [x, -0.001, up - 0.006 - 0.016 * Math.abs(Math.sin(i * 1.7))])], [0, 1, 0], () => ({ color: 0xf4ead2 }), 80);
  const near = ridge.map(([x], i): Vec => [x, -0.002, low + 0.045 + 0.02 * Math.sin(i * 0.22) + 0.004 * Math.sin(i * 2.1)]);
  a.sheet([near, near.map(([x]): Vec => [x, -0.002, low])], [0, 1, 0], () => ({ color: HILLS[2] }), 80);
  a.quad(0.03, 0.018, [-0.1, -0.003, low + 0.062], 0xf6eedc);
  a.plate([[-0.02, 0], [0.02, 0], [0, 0.014]], 0.001, [-0.1, -0.003, low + 0.071], 0xa0522d, 0, { turn: FACING });
  for (let second = 0; second <= PAPER.seconds; second += 4) a.quad(0.0024, second % 16 ? 0.008 : 0.016, [onPaper(second, 0)[0] * scale, -0.003, low - 0.012], 0x3a2a20);
  for (const second of [0, 16, 32, 48]) a.print(String(second), 0.018, [onPaper(second, 0)[0] * scale, -0.003, low - 0.034], 0x3a2a20, [0, 0, 0], 0.0018);
  a.print("HOME", 0.026, [0.24, -0.003, 0.215], 0x5f4d3b, [0, 0, 0], 0.0022);
  return a;
};

const recipe = (name: string, changes: (typeof LINES)[Line]["changes"], color: number) => (): Carver => {
  const a = new Carver(1814, 0.03);
  framed(a, OAK);
  gridOf(a, 0.42, 0.002, 0xd9ccae);
  a.ribbon(Array.from({ length: PAPER.seconds + 1 }, (_, second): Vec => {
    const [x, up] = onPaper(second, heatAt(changes, second));
    return [x * 0.42, 0, up * 0.42];
  }), 0.004, color);
  a.print(name, 0.032, [-0.16, 0, 0.205], 0x3a2a20, [0, 0, 0], 0.0026);
  a.lathe([[0.022, 0], [0.02, 0.003], [0, 0.003]], [0.26, 0.002, -0.2], 0xa8352b, 14, { turn: FACING, isOpen: true });
  return a;
};

export const MACHINE = {
  roaster,
  chimney,
  gas_lever: lever,
  needle,
  burner,
  cooling_beans: cooling,
  tumbling_beans: tumbling,
  pouring_beans: pouringBeans,
  stirrer,
  chart: chartOnTheWall,
  ink,
  pen,
  photograph,
  recipe_brasil: recipe("BRASIL", LINES.house.changes, 0x8a5a34),
  recipe_kenya: recipe("KENYA", [{ at: 0, level: 3 }, { at: 24, level: 4 }], 0xb5382a),
  recipe_java: recipe("JAVA", [{ at: 0, level: 1 }, { at: 12, level: 2 }, { at: 26, level: 3 }], 0x3f6148),
} as const;
