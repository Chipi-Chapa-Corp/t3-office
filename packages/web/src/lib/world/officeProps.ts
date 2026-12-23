import { Carver } from "./carver.ts";
import { PAINT } from "./paints.ts";
import { blend, type Vec } from "./sculptor.ts";

const { cream, plaster, navy, ink, amber, orange, oak, walnut, sky, teal, mint, red, slate, white, warm, pink } = PAINT;
const UP = Math.PI / 2;
const W = 1.6;
const SIDES = [-1, 1] as const;
const SPINES = [red, teal, amber, navy, cream, orange, 0x7d6bc4, mint, pink] as const;
const FACING: Vec = [UP, 0, 0];

function skirting(a: Carver): void {
  a.box([W, 0.2, 0.44], [0, 0, 0.22], cream);
  a.box([W, 0.25, 0.1], [0, 0, 0.05], navy);
  for (const s of SIDES) a.box([W - 0.24, 0.02, 0.2], [0, s * 0.105, 0.26], plaster);
  a.box([W, 0.24, 0.045], [0, 0, 0.455], amber);
}

function wallLow(): Carver {
  const a = new Carver(1);
  skirting(a);
  a.box([W, 0.3, 0.08], [0, 0, 0.515], navy, 0.015);
  return a;
}

function wallMid(): Carver {
  const a = new Carver(2);
  skirting(a);
  for (let i = 0; i < 8; i += 1) a.box([0.055, 0.1, 0.42], [-W / 2 + ((i + 0.5) * W) / 8, 0, 0.68], navy);
  a.box([W, 0.26, 0.09], [0, 0, 0.92], oak, 0.02);
  return a;
}

function tallShell(a: Carver): void {
  a.box([W, 0.2, 0.78], [0, 0, 0.39], 0xdce6ee);
  a.box([W, 0.26, 0.13], [0, 0, 0.065], navy);
  for (let i = 0; i < 4; i += 1) for (const s of SIDES) a.box([W / 4 - 0.09, 0.02, 0.46], [-W / 2 + ((i + 0.5) * W) / 4, s * 0.108, 0.43], 0xeef3f5);
  a.box([W, 0.27, 0.07], [0, 0, 0.81], amber);
  a.box([W, 0.26, 0.2], [0, 0, 2.42], navy);
  a.box([W, 0.34, 0.08], [0, 0, 2.54], cream, 0.02);
  a.box([W, 0.3, 0.035], [0, 0, 2.31], amber);
}

function wallTall(): Carver {
  const a = new Carver(3);
  tallShell(a);
  a.box([W, 0.17, 1.5], [0, 0, 1.58], cream, 0, { foot: 0xefddbf });
  return a;
}

function wallWindow(): Carver {
  const a = new Carver(4);
  tallShell(a);
  const [w, z0, z1] = [1.24, 0.98, 2.2];
  const middle = (z0 + z1) / 2;
  a.box([W, 0.17, z0 - 0.84], [0, 0, (z0 + 0.84) / 2], cream);
  a.box([W, 0.17, 2.32 - z1], [0, 0, (2.32 + z1) / 2], cream);
  for (const s of SIDES) {
    a.box([(W - w) / 2, 0.17, z1 - z0], [(s * (W + w)) / 4, 0, middle], cream);
    a.box([0.07, 0.24, z1 - z0 + 0.1], [(s * w) / 2, 0, middle], navy);
    a.quad(w, z1 - z0, [0, s * 0.012, middle], 0xbfe2f5, { turn: [0, 0, s > 0 ? Math.PI : 0], glass: true, foot: 0x8cc4ea });
  }
  for (const z of [z0, z1]) a.box([w + 0.12, 0.24, 0.07], [0, 0, z], navy);
  for (const x of [-w / 6, w / 6]) a.box([0.04, 0.08, z1 - z0], [x, 0, middle], navy);
  a.box([w, 0.08, 0.04], [0, 0, z0 + 0.8], navy);
  a.box([w + 0.2, 0.3, 0.06], [0, -0.12, z0 - 0.02], oak, 0.015);
  a.caster.box([W, 0.2, z0], [0, 0, z0 / 2], 0);
  a.caster.box([W, 0.2, 2.54 - z1], [0, 0, (2.54 + z1) / 2], 0);
  for (const [x, t] of [[-0.71, 0.18], [0.71, 0.18], [-w / 6, 0.06], [w / 6, 0.06]] as const) a.caster.box([t, 0.2, 1.3], [x, 0, 1.6], 0);
  return a;
}

function post(): Carver {
  const a = new Carver(5);
  a.box([0.3, 0.3, 1.02], [0, 0, 0.51], navy, 0.03);
  a.box([0.36, 0.36, 0.12], [0, 0, 0.06], ink);
  a.box([0.36, 0.36, 0.06], [0, 0, 1.03], amber, 0.01);
  a.box([0.2, 0.2, 0.2], [0, 0, 1.17], warm, 0.04, { glow: true });
  a.box([0.26, 0.26, 0.05], [0, 0, 1.29], navy, 0.01);
  return a;
}

function portal(): Carver {
  const a = new Carver(6);
  for (const s of SIDES) {
    a.box([0.26, 0.34, 2.5], [s * 1.28, 0, 1.25], navy, 0.02);
    a.box([0.32, 0.4, 0.16], [s * 1.28, 0, 0.08], ink);
    a.box([0.06, 0.36, 2.2], [s * 1.12, 0, 1.2], amber);
    for (const y of SIDES) {
      a.box([0.13, 0.12, 0.3], [s * 1.28, y * 0.23, 1.75], warm, 0.03, { glow: true });
      a.box([0.17, 0.14, 0.05], [s * 1.28, y * 0.23, 1.93], ink);
    }
  }
  a.box([2.9, 0.38, 0.36], [0, 0, 2.5], navy, 0.03);
  a.box([3.02, 0.46, 0.08], [0, 0, 2.72], cream, 0.02);
  a.box([2.9, 0.4, 0.04], [0, 0, 2.33], amber);
  return a;
}

function books(a: Carver, x0: number, x1: number, y: number, z: number, height: number, depth: number): void {
  let x = x0;
  while (x < x1 - 0.05) {
    const t = 0.045 + a.random() * 0.04;
    if (a.random() < 0.09) {
      x += 0.1;
      continue;
    }
    const k = (0.68 + a.random() * 0.32) * height;
    a.box([t - 0.006, depth, k], [x + t / 2, y, z + k / 2], SPINES[Math.floor(a.random() * SPINES.length)]!);
    x += t;
  }
}

function wallBooks(): Carver {
  const a = new Carver(7, 0.5);
  for (const k of [0, 1]) {
    const z = 1.2 + k * 0.52;
    a.box([1.5, 0.27, 0.05], [0, -0.1, z], oak, 0.01);
    for (const s of SIDES) a.box([0.04, 0.2, 0.16], [s * 0.55, -0.07, z - 0.1], navy);
    books(a, -0.7, k ? 0.25 : 0.7, -0.1, z + 0.025, 0.34, 0.2);
  }
  a.ball(0.12, [0.5, -0.1, 1.87], 0x7cf0c5, 2);
  a.box([0.22, 0.2, 0.05], [0.5, -0.1, 1.77], ink);
  return a;
}

function picture(a: Carver, x: number, z: number, w: number, h: number, color: number, art: (w: number, h: number) => void): void {
  a.box([w, 0.05, h], [x, -0.02, z], color);
  a.box([w - 0.08, 0.055, h - 0.08], [x, -0.025, z], white);
  a.at([x, -0.055, z], [0, 0, 0], () => art(w - 0.16, h - 0.16));
}

function wallGallery(): Carver {
  const a = new Carver(8, 0.4);
  picture(a, -0.42, 1.62, 0.62, 0.82, oak, (w, h) => {
    a.quad(w, h, [0, 0, 0], 0xffc46b, { foot: pink });
    a.cylinder(Math.min(w, h) * 0.24, 0.01, [0, 0, 0.02], cream, 0, 18, { turn: FACING });
    a.quad(w, h * 0.3, [0, -0.012, -h * 0.35], navy);
  });
  picture(a, 0.22, 1.84, 0.54, 0.42, ink, (w, h) => {
    a.quad(w, h, [0, 0, 0], sky);
    for (const [i, [share, color]] of ([[0.5, navy], [0.8, orange], [0.62, teal], [0.4, amber]] as const).entries()) {
      a.quad(w / 4 - 0.015, share * h, [-w * 0.375 + (i * w) / 4, -0.01, (share * h) / 2 - h / 2], color);
    }
  });
  picture(a, 0.2, 1.36, 0.44, 0.44, amber, (w, h) => {
    a.quad(w, h, [0, 0, 0], navy);
    for (const [i, color] of [orange, cream, teal].entries()) a.cylinder(Math.min(w, h) * (0.44 - i * 0.13), 0.008 + i * 0.004, [0, 0, 0], color, 0, 18, { turn: FACING });
  });
  return a;
}

function wallBoard(): Carver {
  const a = new Carver(10, 0.4);
  a.box([2, 0.05, 1.12], [0, -0.02, 1.62], slate, 0.01);
  a.box([1.9, 0.06, 1.02], [0, -0.025, 1.62], white);
  a.at([0, -0.06, 1.62], [0, 0, 0], () => {
    for (const [x, z, color] of [[-0.65, 0.28, navy], [0, 0.28, orange], [0.65, 0.28, teal], [-0.32, -0.12, teal], [0.34, -0.12, navy]] as const) {
      for (const s of SIDES) {
        a.box([0.42, 0.008, 0.018], [x, 0, z + s * 0.11], color);
        a.box([0.018, 0.008, 0.22], [x + s * 0.21, 0, z], color);
      }
      a.box([0.24, 0.008, 0.02], [x, 0, z], color);
    }
    for (const [x0, z0, x1, z1] of [[-0.65, 0.17, -0.34, -0.01], [0, 0.17, -0.3, -0.01], [0.02, 0.17, 0.32, -0.01], [0.65, 0.17, 0.36, -0.01]] as const) a.tube([[x0, 0, z0], [x1, 0, z1]], 0.009, ink, 3);
    a.box([0.4, 0.008, 0.02], [0.6, 0, -0.36], red);
  });
  a.box([1.2, 0.1, 0.04], [0, -0.07, 1.08], slate);
  for (const [i, color] of [red, navy, teal].entries()) a.cylinder(0.018, 0.13, [-0.3 + i * 0.2, -0.08, 1.11], color, 0, 6, { turn: [0, UP, 0] });
  return a;
}

function wallClocks(): Carver {
  const a = new Carver(11, 0.4);
  for (const [i, [hour, label, color]] of ([[0.9, "SF", navy], [3.4, "KYIV", orange], [5.2, "TOKYO", teal]] as const).entries()) {
    const x = -0.55 + i * 0.55;
    a.cylinder(0.23, 0.07, [x, 0, 1.72], color, 0.01, 20, { turn: FACING });
    a.cylinder(0.19, 0.075, [x, 0, 1.72], white, 0, 20, { turn: FACING });
    for (const [t, length, width] of [[hour, 0.1, 0.022], [2.4, 0.15, 0.014]] as const) {
      a.box([width, 0.008, length], [x + (Math.sin(t) * length) / 2, -0.082, 1.72 + (Math.cos(t) * length) / 2], ink, 0, { turn: [0, t, 0] });
    }
    a.write(label, 0.1, [x, -0.03, 1.36], navy, [0, 0, 0], 0.01);
  }
  return a;
}

function neonPlay(): Carver {
  const a = new Carver(13, 0);
  a.write("PLAY", 0.4, [0, -0.07, 1.62], 0x7cf0c5, [0, 0, 0], 0.02, { glow: true });
  const frame = { glow: true };
  for (const z of [1.24, 2]) a.box([1.52, 0.035, 0.035], [0, -0.06, z], 0xff7da6, 0, frame);
  for (const s of SIDES) a.box([0.035, 0.035, 0.76], [s * 0.76, -0.06, 1.62], 0xff7da6, 0, frame);
  return a;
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
      a.box([0.34, 0.3, 0.26], [0.36, 0, z + 0.13], k === 1 ? orange : teal, 0.02);
    } else {
      books(a, -0.1, w / 2 - 0.05, 0, z, 0.36, 0.26);
      a.ball(0.14, [-0.36, 0, z + 0.14], k === 0 ? amber : 0x7cf0c5, 2);
    }
  }
  a.box([0.42, 0.3, 0.2], [-0.3, 0, h + 0.12], oak, 0.02);
  a.ball(0.16, [0.35, 0, h + 0.14], PAINT.leaf, 2, { rough: 0.2 });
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
  a.cylinder(0.05, 0.3, [0.3, -0.05, 0.5], white, 0, 8);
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
    a.lathe([[0.05, 0], [0.17, -0.12], [0.15, -h * 0.55], [0.2, -h], [0, -h]], [Math.cos(t) * 0.2, Math.sin(t) * 0.2, 1.68], color, 8, { stretch: [1, 0.75, 1], foot: blend(color, ink, 0.25), smooth: 60 });
  }
  a.ball(0.15, [0, 0, 1.92], navy, 2, { stretch: [1, 1, 0.7] });
  a.cylinder(0.2, 0.02, [0.05, -0.02, 1.86], navy, 0, 12);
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
  a.box([0.4, 0.15, 0.36], [-0.5, 0.12, 0.62], amber, 0.06, { turn: [-0.3, 0.1, 0.1] });
  a.box([0.36, 0.15, 0.32], [0.45, 0.12, 0.6], cream, 0.06, { turn: [-0.3, -0.1, -0.1] });
  return a;
}

function rubberDuck(): Carver {
  const a = new Carver(31, 0.5);
  const yellow = 0xffcb3d;
  a.ball(0.42, [0, 0.06, 0.36], yellow, 3, { stretch: [1, 1.2, 0.8] });
  a.ball(0.29, [0, -0.24, 0.86], yellow, 3);
  a.ball(0.17, [0, 0.54, 0.56], yellow, 2, { stretch: [0.8, 1, 0.8], turn: [0.6, 0, 0] });
  for (const s of SIDES) {
    a.ball(0.22, [s * 0.38, 0.14, 0.42], blend(yellow, orange, 0.3), 2, { stretch: [0.35, 1.2, 0.7], turn: [-0.3, 0, 0] });
    a.ball(0.045, [s * 0.13, -0.49, 0.94], ink, 1);
  }
  a.ball(0.12, [0, -0.52, 0.82], orange, 2, { stretch: [1.3, 1, 0.42] });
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
  a.lathe([[0.16, 0], [0.22, 0.28], [0.24, 0.3], [0.2, 0.31], [0, 0.27]], [0, 0, 0], cream, 12, { smooth: 40, foot: 0xd9cdbb });
  for (let i = 0; i < 9; i += 1) a.leaf(0.55, 0.15, [0, 0, 0.27], [1.05 - 0.07 * (i % 5), 0, i * 2.4], 0x8fcf63, 0x2f8f66, 0.08);
  return a;
}

export const OFFICE_PROPS: Record<string, () => Carver> = {
  wall_low: wallLow,
  wall_mid: wallMid,
  wall_tall: wallTall,
  wall_window: wallWindow,
  post,
  portal,
  wall_books: wallBooks,
  wall_gallery: wallGallery,
  wall_board: wallBoard,
  wall_clocks: wallClocks,
  neon_play: neonPlay,
  bookcase,
  server_rack: serverRack,
  water_cooler: waterCooler,
  coat_rack: coatRack,
  bench_seat: benchSeat,
  rubber_duck: rubberDuck,
  printer,
  floor_lamp: floorLamp,
  small_plant: smallPlant,
};
