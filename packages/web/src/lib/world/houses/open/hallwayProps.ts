import { Carver } from "../../carver.ts";
import { blend, type Vec } from "../../sculptor.ts";
import { along, BRASS, CREAM, IRON, LIT, OAK, SIDES, STEEL, TAU, turned, UP, WALNUT } from "../../shopJoinery.ts";
import { FACING, INK, mitred, screw, WORN } from "./hallCraft.ts";
import { cupboardDoor, doorBells, flatDoor, frontDoor } from "./hallDoors.ts";
import { print } from "./hallPrints.ts";
import { baluster, handrail, newel, runner, stairRod, tread } from "./hallStairs.ts";

const ENAMEL = 0x2f5a5e;
const OPAL = 0xffe2b4;
const CORK = 0xb98a5a;
const COIR = 0x8a6a44;
const IRONWORK = 0x4a5058;

function letterbox(a: Carver, x: number, z: number, flat: string, isFull: boolean): void {
  const [w, h, front] = [0.27, 0.34, -0.075];
  a.box([w, 0.065, h], [x, -0.0425, z], blend(ENAMEL, 0, 0.35), 0.012);
  a.box([w - 0.018, 0.014, h - 0.018], [x, front - 0.002, z], ENAMEL, 0.006);
  a.box([w * 0.72, 0.006, 0.05], [x, front - 0.011, z + h * 0.3], IRON);
  a.box([w * 0.76, 0.007, 0.052], [x, front - 0.02, z + h * 0.31], BRASS, 0.003, { turn: [-0.24, 0, 0] });
  a.tube([[x - w * 0.38, front - 0.013, z + h * 0.385], [x + w * 0.38, front - 0.013, z + h * 0.385]], 0.0055, WORN, 8);
  if (isFull) for (const [shift, turn, color] of [[-0.02, 0.08, CREAM], [0.03, -0.1, 0xd9e2e8]] as const) a.box([w * 0.52, 0.09, 0.004], [x + shift, front - 0.03, z + h * 0.275 + shift * 0.2], color, 0, { turn: [-0.3, 0, turn] });
  a.box([w * 0.5, 0.005, 0.062], [x, front - 0.011, z - 0.005], BRASS, 0.002);
  a.box([w * 0.42, 0.002, 0.042], [x, front - 0.0145, z - 0.005], CREAM);
  a.write(flat, 0.026, [x, front - 0.017, z - 0.005], INK, [0, 0, 0], 0.0019);
  a.cylinder(0.013, 0.007, [x + w * 0.33, front - 0.009, z - h * 0.3], BRASS, 0.002, 18, { turn: FACING });
  a.box([0.0025, 0.002, 0.011], [x + w * 0.33, front - 0.0165, z - h * 0.3], IRON);
  for (const side of SIDES) a.cylinder(0.006, 0.05, [x - w / 2 + 0.002, front, z + side * h * 0.28 - 0.025], WORN, 0.0015, 10);
}

function letterboxes(): Carver {
  const a = new Carver(9101, 0.16);
  a.box([1.06, 0.022, 0.54], [0, -0.011, 1.3], WALNUT, 0.008);
  a.box([1.1, 0.06, 0.03], [0, -0.03, 1.585], OAK, 0.01);
  ["0B", "1B", "2B"].forEach((flat, i) => letterbox(a, (i - 1) * 0.32, 1.27, flat, i === 1));
  a.box([0.32, 0.008, 0.075], [0, -0.028, 1.51], BRASS, 0.003);
  a.write("SOUTH STREET 63", 0.02, [0, -0.034, 1.51], INK, [0, 0, 0], 0.0016);
  for (const side of SIDES) screw(a, side * 0.148, -0.032, 1.51);
  a.box([0.17, 0.11, 0.004], [-0.36, -0.045, 1.604], CREAM, 0, { turn: [0, 0, 0.2] });
  a.box([0.12, 0.09, 0.05], [0.33, -0.04, 1.626], 0xb98a5a, 0.003, { turn: [0, 0, -0.12] });
  a.box([0.02, 0.092, 0.052], [0.33, -0.04, 1.626], 0xd8c9a0, 0, { turn: [0, 0, -0.12] });
  return a;
}

function notice(a: Carver, x: number, z: number, w: number, h: number, paper: number, turn: number, pin: number, draw: () => void): void {
  a.at([x, -0.026, z], [0, turn, 0], () => {
    const curl = Array.from({ length: 5 }, (_, row) => {
      const t = row / 4;
      const bend = 0.002 + 0.016 * (1 - t) ** 2;
      return [[-w / 2, -bend, (t - 0.5) * h], [w / 2, -bend * 1.5, (t - 0.5) * h]] as readonly Vec[];
    });
    a.sheet(curl, [0, 1, 0], () => ({ color: paper }));
    draw();
    a.ball(0.008, [0, -0.012, h / 2 - 0.016], pin, 2);
    a.cylinder(0.004, 0.009, [0, -0.002, h / 2 - 0.016], blend(pin, 0, 0.3), 0, 8, { turn: FACING });
  });
}

const lines = (a: Carver, count: number, w: number, top: number, step: number): void => {
  for (let i = 0; i < count; i += 1) a.box([w * (i === count - 1 ? 0.55 : 0.92 - (i % 3) * 0.06), 0.0012, 0.0035], [i === count - 1 ? -w * 0.2 : 0, -0.0075, top - i * step], INK);
};

function noticeboard(): Carver {
  const a = new Carver(9102, 0.12);
  a.box([0.84, 0.014, 0.6], [0, -0.012, 1.56], CORK);
  for (let i = 0; i < 60; i += 1) a.box([0.012 + a.random() * 0.012, 0.0014, 0.005], [(a.random() - 0.5) * 0.76, -0.0195, 1.56 + (a.random() - 0.5) * 0.52], blend(CORK, a.random() < 0.6 ? 0x6b4a2c : 0xe2bd88, 0.55), 0, { turn: [0, a.random() * 3, 0] });
  mitred(a, 0.9, 0.66, 1.56, 0, 0.045, 0.036, WALNUT);
  notice(a, -0.27, 1.62, 0.2, 0.28, CREAM, 0.03, 0xb9443c, () => {
    a.write("CHOIR", 0.036, [0, -0.0075, 0.07], 0x9c3f38, [0, 0, 0], 0.0028);
    lines(a, 5, 0.15, 0.03, 0.017);
    a.write("SUN 5", 0.022, [0, -0.0085, -0.09], INK, [0, 0, 0], 0.0018);
  });
  notice(a, -0.03, 1.66, 0.19, 0.19, 0xf0d98a, -0.06, 0x3f6f78, () => {
    a.write("LOST", 0.03, [0, -0.0075, 0.042], INK, [0, 0, 0], 0.0024);
    a.ball(0.026, [0, -0.0065, -0.018], 0xc98a4a, 2, { stretch: [1, 0.12, 0.86] });
    for (const side of SIDES) a.box([0.016, 0.003, 0.016], [side * 0.016, -0.0065, 0.008], 0xc98a4a, 0, { turn: [0, UP / 2, 0] });
    lines(a, 2, 0.13, -0.058, 0.014);
  });
  notice(a, 0.2, 1.6, 0.17, 0.26, 0xcfe0e6, 0.05, 0xc9a053, () => {
    a.write("PIANO", 0.028, [0, -0.0075, 0.075], INK, [0, 0, 0], 0.0022);
    lines(a, 4, 0.13, 0.04, 0.016);
    along(7, 0.158, (x, i) => i !== 2 && a.box([0.019, 0.0014, 0.06], [x, -0.012 - (i % 3) * 0.003, -0.096], blend(0xcfe0e6, 0xffffff, 0.35), 0, { turn: [0.08 * (i % 3), 0, 0] }));
  });
  notice(a, -0.06, 1.44, 0.22, 0.13, 0xf2c3b4, 0.02, 0x3f5878, () => {
    a.write("BINS WED", 0.024, [0, -0.0085, 0.012], INK, [0, 0, 0], 0.002);
    lines(a, 2, 0.17, -0.02, 0.016);
  });
  a.tube([[0.36, -0.03, 1.8], [0.37, -0.045, 1.6], [0.355, -0.045, 1.43]], 0.0025, CREAM, 5);
  a.cylinder(0.005, 0.12, [0.355, -0.045, 1.31], 0xe0b04a, 0.001, 6);
  a.lathe([[0.005, 0], [0.0015, 0.02]], [0.355, -0.045, 1.31], OAK, 6, { turn: [Math.PI, 0, 0] });
  return a;
}

function lantern(): Carver {
  const a = new Carver(9103, 0.2);
  turned(a, [[0.075, 0], [0.07, -0.012], [0.03, -0.03], [0.012, -0.036], [0, -0.036]], [0, 0, 0], BRASS, 28);
  for (let i = 0; i < 9; i += 1) a.ring(0.011, 0.0028, [0, 0, -0.046 - i * 0.0185], i % 2 ? WORN : BRASS, 12, 6, [UP, 0, i % 2 ? UP : 0]);
  const top = -0.23;
  turned(a, [[0, 0.03], [0.016, 0.026], [0.022, 0.006], [0.04, -0.012], [0.105, -0.05], [0.112, -0.058], [0.106, -0.066], [0, -0.066]], [0, 0, top], BRASS, 6, { smooth: 20 });
  const [high, low, radius] = [top - 0.066, top - 0.33, 0.092];
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * TAU;
    const [x, y] = [Math.sin(angle) * radius, Math.cos(angle) * radius];
    a.tube([[x, y, low], [x, y, high]], 0.0055, BRASS, 8);
    const middle = angle + TAU / 12;
    const face = radius * Math.cos(TAU / 12) - 0.003;
    a.quad(radius - 0.006, high - low, [Math.sin(middle) * face, Math.cos(middle) * face, (high + low) / 2], 0xfff2da, { glass: true, turn: [0, 0, -middle] });
  }
  turned(a, [[0, 0], [0.104, 0], [0.11, -0.01], [0.1, -0.022], [0.05, -0.03], [0.018, -0.045], [0.014, -0.06], [0, -0.066]], [0, 0, low], BRASS, 6, { smooth: 20 });
  a.cylinder(0.016, 0.05, [0, 0, low], CREAM, 0.002, 16);
  turned(a, [[0.013, 0], [0.03, 0.03], [0.036, 0.055], [0.03, 0.082], [0.012, 0.1], [0, 0.104]], [0, 0, low + 0.05], OPAL, 20, LIT);
  return a;
}

function ceilingLamp(): Carver {
  const a = new Carver(9104, 0.2);
  turned(a, [[0.21, 0], [0.205, -0.014], [0.18, -0.02], [0.176, -0.034], [0.166, -0.036]], [0, 0, 0], BRASS, 40);
  turned(a, [[0.166, -0.03], [0.162, -0.062], [0.135, -0.1], [0.085, -0.126], [0.03, -0.135], [0, -0.136]], [0, 0, 0], OPAL, 40, LIT);
  turned(a, [[0.018, -0.13], [0.022, -0.138], [0.01, -0.146], [0.012, -0.156], [0, -0.166]], [0, 0, 0], WORN, 18);
  for (let i = 0; i < 3; i += 1) a.ball(0.009, [Math.sin((i / 3) * TAU) * 0.176, Math.cos((i / 3) * TAU) * 0.176, -0.028], WORN, 2);
  return a;
}

function umbrella(a: Carver, x: number, y: number, lean: number, color: number): void {
  a.at([x, y, 0.03], [lean, lean * 0.7, 0], () => {
    turned(a, [[0.004, 0], [0.006, 0.05], [0.026, 0.12], [0.034, 0.3], [0.03, 0.46], [0.012, 0.52]], [0, 0, 0], color, 9, { smooth: 25 });
    a.ring(0.034, 0.003, [0, 0, 0.36], blend(color, 0, 0.4), 16, 5);
    a.tube([[0, 0, 0.5], [0, 0, 0.72], [0.006, 0, 0.765], [0.028, 0, 0.785], [0.05, 0, 0.768], [0.054, 0, 0.735]], 0.009, WALNUT, 10);
  });
}

function umbrellaStand(): Carver {
  const a = new Carver(9107, 0.3);
  turned(a, [[0.02, 0], [0.125, 0.004], [0.13, 0.016], [0.12, 0.03], [0.1, 0.034], [0, 0.034]], [0, 0, 0], IRONWORK, 28);
  for (const z of [0.2, 0.46]) a.ring(0.115, 0.007, [0, 0, z], IRONWORK, 28, 8);
  for (let i = 0; i < 8; i += 1) {
    const [x, y] = [Math.sin((i / 8) * TAU), Math.cos((i / 8) * TAU)];
    a.tube([[x * 0.112, y * 0.112, 0.03], [x * 0.124, y * 0.124, 0.12], [x * 0.115, y * 0.115, 0.24], [x * 0.115, y * 0.115, 0.46]], 0.0045, IRONWORK, 6);
  }
  umbrella(a, -0.03, 0.02, 0.1, 0x2f4468);
  umbrella(a, 0.045, -0.02, -0.08, 0x9c3f38);
  return a;
}

function radiator(): Carver {
  const a = new Carver(9108, 0.3);
  const columns = 9;
  along(columns, 0.63, (x, i) => {
    a.box([0.052, 0.12, 0.56], [x, -0.1, 0.4], CREAM, 0.02);
    a.box([0.058, 0.03, 0.44], [x, -0.165, 0.4], blend(CREAM, 0xffffff, 0.3), 0.013);
    if (i === 0 || i === columns - 1) for (const y of [-0.065, -0.14]) turned(a, [[0.012, 0], [0.016, 0.01], [0.01, 0.04], [0.014, 0.12]], [x, y, 0], CREAM, 12);
  });
  for (const z of [0.18, 0.62]) a.tube([[-0.33, -0.1, z], [0.33, -0.1, z]], 0.02, CREAM, 12);
  a.tube([[0.33, -0.1, 0.18], [0.4, -0.1, 0.18], [0.415, -0.1, 0.165], [0.415, -0.1, 0]], 0.011, 0xb87a4a, 10);
  turned(a, [[0.02, 0], [0.024, 0.01], [0.022, 0.05], [0.014, 0.058], [0, 0.058]], [0.415, -0.1, 0.19], WALNUT, 12);
  a.box([0.76, 0.2, 0.026], [0, -0.1, 0.735], OAK, 0.01);
  for (const side of SIDES) a.box([0.03, 0.15, 0.08], [side * 0.3, -0.085, 0.685], OAK, 0.006);
  turned(a, [[0.02, 0], [0.035, 0.004], [0.06, 0.03], [0.068, 0.045], [0.063, 0.044], [0.03, 0.012], [0, 0.01]], [0.2, -0.1, 0.748], 0x3f6f78, 24);
  a.tube([[0.18, -0.1, 0.766], [0.205, -0.12, 0.77], [0.225, -0.1, 0.768]], 0.003, STEEL, 6);
  return a;
}

function coatHooks(): Carver {
  const a = new Carver(9110, 0.12);
  a.box([0.9, 0.022, 0.12], [0, -0.011, 1.72], OAK, 0.008);
  a.box([0.96, 0.15, 0.022], [0, -0.075, 1.8], OAK, 0.008);
  along(5, 0.86, (x) => {
    a.box([0.03, 0.006, 0.07], [x, -0.025, 1.71], BRASS, 0.003);
    a.tube([[x, -0.026, 1.69], [x, -0.05, 1.672], [x, -0.075, 1.69], [x, -0.078, 1.712]], 0.0058, BRASS, 8);
    a.tube([[x, -0.026, 1.735], [x, -0.07, 1.748], [x, -0.098, 1.77]], 0.0058, BRASS, 8);
    for (const at of [[x, -0.078, 1.714], [x, -0.1, 1.773]] as const) a.ball(0.0105, at, WORN, 2);
  });
  const felt = 0x5a4636;
  turned(a, [[0.145, 0], [0.15, 0.006], [0.1, 0.012], [0.088, 0.03], [0.082, 0.09], [0.07, 0.105], [0.03, 0.098], [0, 0.094]], [0.22, -0.08, 1.811], felt, 32);
  a.ring(0.0885, 0.009, [0.22, -0.08, 1.832], 0x2f2b2d, 32, 6);
  const scarf = 0xc08a2c;
  for (const [y, long, shift] of [[-0.085, 0.62, -0.012], [-0.05, 0.5, 0.02]] as const) {
    const rows = Array.from({ length: 8 }, (_, row) => {
      const t = row / 7;
      return [-0.05, -0.02, 0.015, 0.05].map((x, i): Vec => [-0.19 + shift + x * (0.6 + 0.4 * t), y + Math.sin(i * 2.2 + t * 3) * 0.012, 1.705 - t * long]);
    });
    for (const inside of [1, -1]) a.sheet(rows, [-0.19, y + inside, 1.5], (row) => ({ color: row % 3 === 1 ? CREAM : scarf }));
    along(7, 0.09, (x) => a.tube([[-0.19 + shift + x, y, 1.705 - long], [-0.19 + shift + x * 1.05, y - 0.004, 1.67 - long]], 0.0028, scarf, 4));
  }
  return a;
}

function doormat(): Carver {
  const a = new Carver(9111, 0.3);
  a.box([0.86, 0.5, 0.018], [0, 0, 0.009], COIR, 0.006);
  for (const side of SIDES) {
    a.box([0.8, 0.012, 0.004], [0, side * 0.21, 0.019], INK);
    a.box([0.012, 0.42, 0.004], [side * 0.394, 0, 0.019], INK);
  }
  for (let i = 0; i < 90; i += 1) a.box([0.018, 0.0035, 0.003], [(a.random() - 0.5) * 0.76, (a.random() - 0.5) * 0.4, 0.0185], blend(COIR, a.random() < 0.5 ? 0x5a4228 : 0xc9a56e, 0.5), 0, { turn: [0, 0, a.random() * 3] });
  a.write("63", 0.2, [0, 0, 0.021], INK, [-UP, 0, 0], 0.014);
  return a;
}

const flatMat = (seed: number, wool: number) => (): Carver => {
  const a = new Carver(seed, 0.3);
  a.box([0.68, 0.42, 0.014], [0, 0, 0.007], wool, 0.006);
  for (const [inset, wide, color] of [[0.045, 0.014, CREAM], [0.075, 0.008, blend(wool, 0, 0.35)]] as const) for (const side of SIDES) {
    a.box([0.68 - inset * 2, wide, 0.0024], [0, side * (0.21 - inset), 0.0145], color);
    a.box([wide, 0.42 - inset * 2, 0.0024], [side * (0.34 - inset), 0, 0.0145], color);
  }
  for (const x of [-0.15, 0, 0.15]) for (const [size, color] of [[0.085, CREAM], [0.05, blend(wool, 0, 0.35)]] as const) a.box([size, size, 0.0016 + (0.09 - size) * 0.02], [x, 0, 0.0146], color, 0, { turn: [0, 0, UP / 2] });
  for (const side of SIDES) along(26, 0.4, (y) => a.box([0.024, 0.005, 0.004], [side * 0.35, y, 0.004], CREAM, 0, { turn: [0, 0, (a.random() - 0.5) * 0.5] }));
  return a;
};

function lightSwitch(): Carver {
  const a = new Carver(9112, 0.1);
  a.box([0.078, 0.008, 0.112], [0, -0.004, 1.2], BRASS, 0.004);
  turned(a, [[0.017, 0], [0.016, 0.008], [0.011, 0.012], [0, 0.012]], [0, -0.008, 1.2], WORN, 18, { turn: FACING });
  a.tube([[0, -0.018, 1.2], [0, -0.034, 1.191]], 0.0042, CREAM, 8);
  for (const z of [1.158, 1.242]) screw(a, 0, -0.008, z);
  return a;
}

export const HALLWAY_PROPS = {
  hall_letterboxes: letterboxes,
  hall_noticeboard: noticeboard,
  hall_lantern: lantern,
  hall_ceiling_lamp: ceilingLamp,
  hall_newel: newel,
  hall_baluster: baluster,
  hall_umbrellas: umbrellaStand,
  hall_radiator: radiator,
  hall_bells: doorBells,
  hall_cupboard_door: cupboardDoor,
  hall_flat_door: flatDoor,
  hall_front_door: frontDoor,
  hall_flat_mat_blue: flatMat(9121, 0x3a4a6b),
  hall_flat_mat_green: flatMat(9122, 0x3f5d4a),
  hall_flat_mat_red: flatMat(9123, 0x8a3b34),
  hall_handrail: handrail,
  hall_print_hills: print("hills", WALNUT),
  hall_print_sea: print("sea", OAK),
  hall_print_town: print("town", INK),
  hall_runner_a: runner(9117, 0.3),
  hall_runner_b: runner(9118, 0.42),
  hall_stair_rod: stairRod,
  hall_tread: tread,
  hall_coat_hooks: coatHooks,
  hall_mat: doormat,
  hall_switch: lightSwitch,
} satisfies Readonly<Record<string, () => Carver>>;
