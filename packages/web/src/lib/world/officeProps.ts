import { Carver } from "./carver.ts";
import { PAINT } from "./paints.ts";
import { standing } from "./pieces/books.ts";
import { duck } from "./pieces/play.ts";
import { cushion } from "./pieces/seats.ts";
import { blend, type Vec } from "./sculptor.ts";

const { cream, plaster, navy, ink, amber, orange, oak, walnut, teal, mint, red, slate, white, warm, pink } = PAINT;
const UP = Math.PI / 2;
const SIDES = [-1, 1] as const;
const SPINES = [red, teal, amber, navy, cream, orange, 0x7d6bc4, mint, pink] as const;

function books(a: Carver, x0: number, x1: number, y: number, z: number, height: number, depth: number): void {
  let x = x0;
  while (x < x1 - 0.05) {
    const t = 0.045 + a.random() * 0.04;
    if (a.random() < 0.09) {
      x += 0.1;
      continue;
    }
    const k = (0.68 + a.random() * 0.32) * height;
    standing(a, [t - 0.006, depth, k], [x + t / 2, y, z + k / 2], SPINES[Math.floor(a.random() * SPINES.length)]!);
    x += t;
  }
}

function bookcase(): Carver {
  const a = new Carver(20, 0.6);
  const [w, h] = [1.3, 1.95];
  a.box([w, 0.4, 0.1], [0, 0.02, 0.05], ink);
  a.box([w, 0.03, h], [0, 0.2, h / 2], blend(navy, ink, 0.3));
  for (const s of SIDES) a.box([0.06, 0.4, h], [(s * w) / 2, 0.02, h / 2], navy);
  for (let k = 0; k < 5; k += 1) {
    const z = 0.13 + k * 0.46;
    a.box([w, 0.4, 0.05], [0, 0.02, z - 0.03], k === 0 || k === 4 ? navy : oak);
    if (k === 4) continue;
    if (k % 2) {
      books(a, -w / 2 + 0.05, 0.1, 0, z, 0.36, 0.26);
      a.good("box", () => a.box([0.34, 0.3, 0.26], [0.36, 0, z + 0.13], k === 1 ? orange : teal, 0.02));
    } else {
      books(a, -0.1, w / 2 - 0.05, 0, z, 0.36, 0.26);
      a.good("toy_ball", () => a.ball(0.14, [-0.36, 0, z + 0.14], k === 0 ? amber : 0x7cf0c5, 2));
    }
  }
  a.good("box", () => a.box([0.42, 0.3, 0.2], [-0.3, 0, h + 0.12], oak, 0.02));
  a.good("plant_ball", () => a.ball(0.16, [0.35, 0, h + 0.14], PAINT.leaf, 2, { rough: 0.2 }));
  return a;
}

function serverRack(): Carver {
  const a = new Carver(21, 0.5);
  a.box([0.86, 0.8, 1.9], [0, 0.1, 0.95], ink, 0.03);
  a.box([0.72, 0.04, 1.72], [0, -0.31, 0.97], 0x33466f);
  const lights = [0x7cf0c5, 0x7cf0c5, 0xffb347, 0x6fc8ff] as const;
  for (let row = 0; row < 11; row += 1) {
    const z = 0.2 + row * 0.15;
    a.box([0.68, 0.04, 0.12], [0, -0.33, z], row % 2 ? navy : slate);
    for (let i = 0; i < 6; i += 1) a.box([0.026, 0.02, 0.026], [-0.29 + i * 0.05, -0.36, z], lights[Math.floor(a.random() * 4)]!, 0, { glow: true });
    for (let i = 0; i < 5; i += 1) a.box([0.04, 0.01, 0.06], [0.06 + i * 0.055, -0.355, z], ink);
  }
  a.tube([[0.2, 0.3, 1.9], [0.3, 0.4, 2.1], [0.5, 0.45, 1.6], [0.5, 0.42, 0.1]], 0.028, orange, 5);
  a.tube([[0.1, 0.3, 1.9], [0.35, 0.36, 2.2], [0.56, 0.4, 1.5], [0.58, 0.4, 0.1]], 0.028, teal, 5);
  return a;
}

function waterCooler(): Carver {
  const a = new Carver(22, 0.5);
  a.box([0.46, 0.44, 0.95], [0, 0, 0.48], cream, 0.05);
  a.box([0.34, 0.03, 0.3], [0, -0.22, 0.62], slate);
  a.box([0.06, 0.07, 0.05], [-0.08, -0.25, 0.7], 0x5bb6f0);
  a.box([0.06, 0.07, 0.05], [0.08, -0.25, 0.7], red);
  a.lathe([[0.08, 0], [0.1, 0.08], [0.19, 0.14], [0.19, 0.5], [0.15, 0.56], [0, 0.56]], [0, 0, 0.94], 0xa8ddf5, 14, { smooth: 50, foot: 0x6cb9ea });
  a.good("paper_cups", () => a.cylinder(0.05, 0.3, [0.3, -0.05, 0.5], white, 0, 8));
  return a;
}

function coatRack(): Carver {
  const a = new Carver(23, 0.5);
  a.cylinder(0.26, 0.05, [0, 0, 0], walnut, 0.01, 12);
  a.cylinder(0.03, 1.8, [0, 0, 0.04], walnut, 0, 7);
  for (let k = 0; k < 4; k += 1) {
    const t = k * UP + 0.4;
    a.tube([[0, 0, 1.62], [Math.cos(t) * 0.2, Math.sin(t) * 0.2, 1.6], [Math.cos(t) * 0.26, Math.sin(t) * 0.26, 1.72]], 0.018, walnut, 5);
  }
  for (const [t, color, h] of [[0.4, amber, 0.95], [0.4 + UP, teal, 0.8], [0.4 + Math.PI, red, 0.6]] as const) {
    a.good("coat", () => a.lathe([[0.05, 0], [0.17, -0.12], [0.15, -h * 0.55], [0.2, -h], [0, -h]], [Math.cos(t) * 0.2, Math.sin(t) * 0.2, 1.68], color, 8, { stretch: [1, 0.75, 1], foot: blend(color, ink, 0.25), smooth: 60 }));
  }
  a.good("hat", () => {
    a.lathe([[0.142, 0.008], [0.19, 0], [0.205, 0.022], [0.2, 0.026], [0.15, 0.014], [0.139, 0.024], [0.128, 0.09], [0.108, 0.128], [0.075, 0.138], [0, 0.112]], [0, 0, 1.845], navy, 14, { stretch: [1, 1.12, 1], foot: blend(navy, ink, 0.2), smooth: 65 });
    a.lathe([[0.139, 0], [0.142, 0.002], [0.1385, 0.03], [0.134, 0.032]], [0, 0, 1.866], amber, 14, { stretch: [1, 1.12, 1], isOpen: true, smooth: 65 });
  });
  return a;
}

function mirror(): Carver {
  const a = new Carver(24, 0.5);
  const lean: Vec = [-0.06, 0, 0];
  a.box([0.82, 0.05, 1.86], [0, 0.03, 1.02], walnut, 0.02, { turn: lean });
  a.box([0.74, 0.03, 1.78], [0, 0, 1.02], oak, 0.02, { turn: lean });
  a.box([0.64, 0.02, 1.68], [0, -0.016, 1.02], 0xb9d3dd, 0.005, { turn: lean });
  for (const [x, z, w] of [[-0.12, 1.3, 0.09], [0.02, 1.16, 0.035], [0.15, 0.72, 0.06]] as const) {
    a.box([w, 0.006, 0.62], [x, -0.03, z], 0xe9f5f8, 0, { turn: [-0.06, 0.5, 0] });
  }
  for (const s of SIDES) {
    a.tube([[s * 0.39, -0.2, 0.03], [s * 0.39, 0.02, 0.1], [s * 0.39, 0.26, 0.03]], 0.028, walnut, 6);
    a.box([0.05, 0.05, 1.05], [s * 0.42, 0.03, 0.56], walnut, 0.012);
    a.ball(0.034, [s * 0.42, 0.03, 1.1], amber, 2);
  }
  return a;
}

function benchSeat(): Carver {
  const a = new Carver(27, 0.5);
  a.box([1.5, 0.5, 0.34], [0, 0, 0.18], oak, 0.02);
  for (let i = 0; i < 3; i += 1) {
    a.box([0.46, 0.03, 0.24], [-0.49 + i * 0.49, -0.25, 0.17], blend(oak, walnut, 0.35));
    a.box([0.1, 0.03, 0.03], [-0.49 + i * 0.49, -0.27, 0.23], ink);
  }
  a.box([1.46, 0.48, 0.13], [0, 0, 0.41], navy, 0.05);
  cushion(a, [0.4, 0.15, 0.36], [-0.5, 0.12, 0.62], amber, [-0.3, 0.1, 0.1], 0.06);
  cushion(a, [0.36, 0.15, 0.32], [0.45, 0.12, 0.6], cream, [-0.3, -0.1, -0.1], 0.06);
  return a;
}

function rubberDuck(): Carver {
  const a = new Carver(31, 0.5);
  a.closeUp(() => duck(a), () => {
    const yellow = 0xffcb3d;
    a.ball(0.42, [0, 0.06, 0.36], yellow, 3, { stretch: [1, 1.2, 0.8] });
    a.ball(0.29, [0, -0.24, 0.86], yellow, 3);
    a.ball(0.17, [0, 0.54, 0.56], yellow, 2, { stretch: [0.8, 1, 0.8], turn: [0.6, 0, 0] });
    for (const s of SIDES) {
      a.ball(0.22, [s * 0.38, 0.14, 0.42], blend(yellow, orange, 0.3), 2, { stretch: [0.35, 1.2, 0.7], turn: [-0.3, 0, 0] });
      a.ball(0.045, [s * 0.13, -0.49, 0.94], ink, 1);
    }
    a.ball(0.12, [0, -0.52, 0.82], orange, 2, { stretch: [1.3, 1, 0.42] });
  });
  return a;
}

function printer(): Carver {
  const a = new Carver(32, 0.5);
  a.box([0.95, 0.55, 0.62], [0, 0, 0.32], cream, 0.02);
  for (let k = 0; k < 3; k += 1) {
    a.box([0.86, 0.02, 0.16], [0, -0.28, 0.13 + k * 0.19], plaster);
    a.box([0.2, 0.03, 0.025], [0, -0.3, 0.15 + k * 0.19], navy);
  }
  a.box([0.7, 0.48, 0.28], [0, 0, 0.78], slate, 0.04);
  a.box([0.5, 0.3, 0.03], [0, -0.3, 0.7], white, 0, { turn: [0.15, 0, 0] });
  a.box([0.46, 0.05, 0.36], [0, 0.18, 1.02], white, 0, { turn: [-0.25, 0, 0] });
  a.box([0.1, 0.02, 0.04], [0.24, -0.245, 0.86], 0x7cf0c5, 0, { glow: true });
  return a;
}

function floorLamp(): Carver {
  const a = new Carver(45, 0.4);
  a.cylinder(0.2, 0.05, [0, 0, 0], ink, 0.01, 12);
  a.tube([[0, 0, 0.04], [0, 0, 1.4], [0, -0.1, 1.65], [0, -0.3, 1.72]], 0.022, amber, 6);
  a.lathe([[0.05, 0.12], [0.2, 0], [0.19, 0], [0, 0.05]], [0, -0.36, 1.58], orange, 12, { smooth: 40 });
  a.ball(0.075, [0, -0.36, 1.6], warm, 1, { glow: true });
  return a;
}

function smallPlant(): Carver {
  const a = new Carver(46, 0.5);
  a.good("pot_plant", () => {
    a.lathe([[0.16, 0], [0.22, 0.28], [0.24, 0.3], [0.2, 0.31], [0, 0.27]], [0, 0, 0], cream, 12, { smooth: 40, foot: 0xd9cdbb });
    for (let i = 0; i < 9; i += 1) a.leaf(0.55, 0.15, [0, 0, 0.27], [1.05 - 0.07 * (i % 5), 0, i * 2.4], 0x8fcf63, 0x2f8f66, 0.08);
  });
  return a;
}

export const OFFICE_PROPS = {
  bookcase,
  server_rack: serverRack,
  water_cooler: waterCooler,
  coat_rack: coatRack,
  mirror,
  bench_seat: benchSeat,
  rubber_duck: rubberDuck,
  printer,
  floor_lamp: floorLamp,
  small_plant: smallPlant,
} satisfies Record<string, () => Carver>;
