import type { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { along, any, BRASS, CREAM, IRON, LEAVES, LIT, OAK, PAINTED, SIDES, STEEL, turned, UP, WALNUT, WHITE } from "../../world/shopJoinery.ts";
import { legs, made, type Recipes } from "./common.ts";
import { SYNTH_CLUTTER } from "./synthClutter.ts";
import { SYNTH_TAPES } from "./synthTapes.ts";

const PANELS = [0xd9d6cc, 0x2a2d35, 0xc7cbd0, 0x37506b, 0xe3dccb, 0x24272e] as const;
const LEDS = [0xff4f6d, 0x40e0c8, 0xffb13c, 0x7f8cff] as const;
const CORDS = [0xe8483f, 0x3fa7d6, 0xf4c430, 0x59b36a, 0xe07ac0, 0xf08a3c] as const;

function facing(a: Carver, w: number, h: number, at: Vec, color: number, lit = false): void {
  a.quad(w, h, at, color, lit ? LIT : {});
}

function knob(a: Carver, x: number, y: number, z: number, r: number, color: number): void {
  turned(a, [[r, 0], [r * 0.85, 0.018], [0, 0.018]], [x, y, z], color, 6, { turn: [UP, 0, 0], smooth: 120 });
}

function modules(a: Carver, x0: number, w: number, z: number, h: number, y: number): void {
  for (let x = x0; x < x0 + w - 0.02; ) {
    const wide = Math.min(x0 + w - x, 0.07 + Math.floor(a.random() * 4) * 0.035);
    const middle = x + wide / 2;
    const panel = any(a, PANELS);
    const isDark = panel < 0x505060;
    a.quad(wide - 0.004, h - 0.006, [middle, y - 0.005, z + h / 2], panel);
    const columns = Math.max(1, Math.round(wide / 0.06));
    const kind = a.random();
    along(columns, wide, (dx, column) => {
      for (let row = 0; row < 4; row += 1) {
        const at = z + h * (0.86 - row * 0.2);
        if (row === 3 || (row === 2 && kind < 0.5)) facing(a, 0.018, 0.018, [middle + dx, y - 0.0065, at], 0x0c0d10);
        else if (row === 0 && kind > 0.72 && column === 0) facing(a, Math.min(0.11, wide * 0.8), 0.045, [x + Math.min(0.11, wide * 0.8) / 2 + 0.006, y - 0.0065, at], 0x2fb8a4, true);
        else knob(a, middle + dx, y - 0.005, at, 0.012 + 0.008 * kind, isDark ? CREAM : 0x1c1e24);
      }
      if (a.random() < 0.75) facing(a, 0.01, 0.01, [middle + dx + 0.016, y - 0.007, z + h * 0.3], any(a, LEDS), true);
    });
    x += wide;
  }
}

function synthWall(a: Carver): void {
  const [w, rows, tall] = [1.2, 5, 0.292];
  a.box([w, 0.24, rows * tall + 0.12], [0, -0.13, 0.86 + (rows * tall) / 2], WALNUT, 0.012);
  a.box([w - 0.04, 0.01, rows * tall + 0.05], [0, -0.252, 0.86 + (rows * tall) / 2], 0x111318);
  for (let row = 0; row < rows; row += 1) modules(a, -w / 2 + 0.03, w - 0.06, 0.86 + row * tall, tall, -0.262);
  for (let i = 0; i < 11; i += 1) {
    const [x, z, reach] = [(a.random() - 0.5) * 0.95, 1.0 + a.random() * 1.1, (a.random() - 0.5) * 0.7];
    const [to, down] = [Math.max(-0.56, Math.min(0.56, x + reach)), Math.max(0.92, z - 0.1 - a.random() * 0.5)];
    const sag = Math.min(z, down) - 0.08 - a.random() * 0.14;
    const hang = Array.from({ length: 9 }, (_, k): Vec => {
      const t = k / 8;
      return [x + (to - x) * t, -0.27 - Math.sin(t * Math.PI) ** 0.5 * 0.08, z + (down - z) * t - Math.sin(t * Math.PI) * (Math.min(z, down) - sag)];
    });
    a.tube(hang, 0.0065, any(a, CORDS), 4, { smooth: 100 });
  }
}

function gap(a: Carver): void {
  a.box([1.16, 0.006, 1.5], [0, -0.003, 1.6], 0x07090d);
  for (const [w, x, z] of [[1.1, 0, 0.89], [1.1, 0, 2.31]] as const) a.box([w, 0.008, 0.012], [x, -0.008, z], 0x40e0c8, 0, LIT);
  for (const x of SIDES) a.box([0.012, 0.008, 1.42], [x * 0.55, -0.008, 1.6], 0x40e0c8, 0, LIT);
  for (let i = 0; i < 5; i += 1) a.box([0.9 - i * 0.16, 0.008, 0.007], [0, -0.008, 1.6 + (i % 2 ? 0.1 : -0.1) * (i + 1)], 0x1d6f68, 0, LIT);
  for (let i = 0; i < 4; i += 1) a.tube([[-0.42 + i * 0.27, -0.01, 2.3], [-0.38 + i * 0.27, -0.05, 1.9], [-0.44 + i * 0.27, -0.01, 1.3 - i * 0.1]], 0.012, CORDS[i]!, 5);
}

function sequencer(a: Carver): void {
  a.box([1.2, 0.42, 0.68], [0, -0.23, 0.36], WALNUT, 0.012);
  a.box([1.22, 0.46, 0.05], [0, -0.23, 0.72], OAK, 0.01);
  a.box([1.16, 0.36, 0.03], [0, -0.25, 0.77], 0x1b1d23, 0.008, { turn: [0.16, 0, 0] });
  along(6, 1.1, (x) => a.box([0.17, 0.012, 0.5], [x, -0.445, 0.36], 0x5e3f2c, 0.006));
}

function pad(a: Carver, color: number, glow: boolean): void {
  a.box([0.115, 0.115, 0.024], [0, 0, 0.012], color, 0.012, { glow });
}

function keyboardStand(a: Carver): void {
  for (const s of SIDES) a.tube([[s * 0.36, -0.03, 0.02], [s * -0.36, -0.27, 0.72]], 0.016, IRON, 6);
  for (const x of SIDES) a.tube([[x * 0.36, -0.05, 0.02], [x * 0.36, -0.3, 0.02]], 0.016, IRON, 6);
  const level = (z: number, y: number, body: number) => {
    a.box([1.04, 0.3, 0.075], [0, y, z], body, 0.012);
    for (const s of SIDES) a.box([0.03, 0.32, 0.1], [s * 0.53, y, z + 0.004], WALNUT, 0.01);
    a.box([0.94, 0.13, 0.012], [0, y - 0.08, z + 0.042], CREAM, 0.003);
    for (let i = 0; i < 28; i += 1) {
      const x = -0.455 + i * 0.0337;
      if (i % 7 !== 2 && i % 7 !== 6) a.box([0.016, 0.078, 0.014], [x + 0.017, y - 0.052, z + 0.053], 0x14151a);
      if (i % 2) facing(a, 0.0016, 0.05, [x, y - 0.1465, z + 0.04], 0x8a8578);
    }
    along(11, 0.86, (x, i) => (i === 5 ? a.box([0.13, 0.05, 0.004], [x, y + 0.085, z + 0.04], 0x2fb8a4, 0, LIT) : a.cylinder(0.013, 0.016, [x, y + 0.085, z + 0.038], i % 3 ? CREAM : 0xf08a3c, 0, 7)));
  };
  level(0.76, -0.17, 0x2a2d35);
  level(0.96, -0.1, 0xb8c0c4);
  for (const s of SIDES) a.box([0.03, 0.26, 0.17], [s * 0.4, -0.12, 0.86], IRON);
}

function solderDesk(a: Carver): void {
  a.box([1.5, 0.72, 0.04], [0, 0, 0.8], OAK, 0.012);
  legs(a, 1.42, 0.66, 0.78, 0, IRON, 0.05);
  a.box([0.6, 0.42, 0.006], [-0.1, -0.08, 0.823], 0x2f6b8a);
  a.box([0.34, 0.24, 0.05], [-0.1, -0.08, 0.85], 0x2a2d35, 0.006);
  a.box([0.3, 0.2, 0.004], [-0.1, -0.08, 0.877], 0x2f7a4a);
  for (let i = 0; i < 16; i += 1) a.box([0.014 + (i % 3) * 0.008, 0.012, 0.012 + (i % 4) * 0.007], [-0.22 + (i % 6) * 0.047, -0.15 + Math.floor(i / 6) * 0.06, 0.885], [0x17181c, 0x3f86b8, 0xd9a35a, 0xb0322c][i % 4]!);
  a.box([0.4, 0.3, 0.26], [0.47, 0.17, 0.955], 0xc9c6b8, 0.014);
  a.box([0.2, 0.004, 0.17], [0.4, 0.018, 0.97], 0x0d2a22);
  a.tube(Array.from({ length: 13 }, (_, i): Vec => [0.31 + i * 0.015, 0.014, 0.97 + Math.sin(i * 1.05) * 0.05]), 0.004, 0x62ffb0, 4, LIT);
  for (const z of [0.9, 0.96, 1.02]) for (const x of [0.55, 0.61]) knob(a, x, 0.02, z, 0.016, IRON);
  a.box([0.15, 0.13, 0.1], [-0.5, 0.2, 0.87], 0x37506b, 0.01);
  a.box([0.06, 0.004, 0.03], [-0.5, 0.133, 0.88], 0xff6a3c, 0, LIT);
  a.tube([[-0.5, 0.14, 0.86], [-0.42, 0, 0.83], [-0.36, -0.1, 0.84]], 0.006, 0x17181c, 5);
  a.tube([[-0.7, 0.3, 0.82], [-0.7, 0.3, 1.32], [-0.24, 0.06, 1.4]], 0.012, IRON, 6);
  a.ring(0.1, 0.012, [-0.18, 0.02, 1.38], CREAM, 18, 6, [0.25, 0, 0]);
  a.cylinder(0.092, 0.006, [-0.18, 0.02, 1.377], 0xdff3ff, 0, 18, { turn: [0.25, 0, 0], glow: true });
  for (let i = 0; i < 3; i += 1) a.ring(0.045, 0.012, [0.12 + i * 0.012, 0.26, 0.835 + i * 0.026], CORDS[i]!, 12, 5);
}

function iron(a: Carver): void {
  a.tube([[0, 0, 0], [0.03, 0.012, 0.014]], 0.004, STEEL, 5);
  a.tube([[0.03, 0.012, 0.014], [0.14, 0.052, 0.069]], 0.011, 0xf08a3c, 6);
}

function speaker(a: Carver): void {
  a.box([0.36, 0.34, 0.96], [0, -0.18, 0.48], 0x17181c, 0.02);
  a.box([0.33, 0.006, 0.92], [0, -0.353, 0.48], 0x23252c);
  for (const [z, r, color] of [[0.3, 0.13, 0xe3b23c], [0.62, 0.08, 0xe3b23c], [0.82, 0.035, STEEL]] as const) {
    a.ring(r, 0.012, [0, -0.36, z], 0x3a3d45, 18, 5, [UP, 0, 0]);
    turned(a, [[r * 0.92, 0.0], [r * 0.4, 0.03], [r * 0.3, 0.012], [0, 0.004]], [0, -0.345, z], color, 18, { turn: [UP, 0, 0] });
  }
}

function foam(a: Carver): void {
  const [size, cells] = [0.5, 4];
  a.box([size - 0.01, 0.02, size - 0.01], [0, -0.01, 0], WHITE, 0, PAINTED);
  const cell = size / cells;
  for (let i = 0; i < cells; i += 1) {
    for (let j = 0; j < cells; j += 1) {
      const isUpright = (i + j) % 2 === 0;
      a.at([(i + 0.5) * cell - size / 2, -0.018, (j + 0.5) * cell - size / 2], [0, isUpright ? 0 : UP, 0], () => {
        for (const x of [-cell / 4, cell / 4]) a.box([cell * 0.5, cell - 0.004, 0.05], [x, 0, 0], WHITE, 0, { turn: [UP, 0, 0], taper: 0.12, paint: true });
      });
    }
  }
}

function cordRack(a: Carver): void {
  for (const s of SIDES) a.tube([[-0.46 * s, -0.42, 0.02], [0.46 * s, -0.02, 0.92]], 0.012, STEEL, 6);
  for (const s of SIDES) a.tube([[0.46 * s, -0.42, 0.02], [0.46 * s, -0.42, 0.9], [0.46 * s, -0.02, 0.9], [0.46 * s, -0.02, 0.02]], 0.012, STEEL, 6);
  for (let i = 0; i < 5; i += 1) a.tube([[-0.46, -0.04 - i * 0.092, 0.9], [0.46, -0.04 - i * 0.092, 0.9]], 0.006, STEEL, 4);
  for (let i = 0; i < 26; i += 1) {
    const [x, y, drop] = [-0.42 + (i % 13) * 0.07, -0.13 - Math.floor(i / 13) * 0.184, 0.25 + a.random() * 0.32];
    const color = CORDS[Math.floor((i % 13) / 2.2)]!;
    a.tube([[x, y - 0.018, 0.9 - drop], [x, y - 0.012, 0.9], [x, y + 0.012, 0.9], [x + 0.006, y + 0.018, 0.9 - drop * (0.7 + a.random() * 0.4)]], 0.006, color, 4);
  }
}

function wiredPlant(a: Carver): void {
  turned(a, [[0.15, 0], [0.2, 0.34], [0.21, 0.36], [0, 0.33]], [0, 0, 0], WHITE, 16, PAINTED);
  for (let i = 0; i < 13; i += 1) {
    const [turn, up, reach] = [i * 2.4, 0.7 + (i % 6) * 0.17, 0.18 + (i % 4) * 0.08];
    const tip: Vec = [Math.cos(turn) * reach, Math.sin(turn) * reach, up];
    a.tube([[0, 0, 0.33], [tip[0] * 0.4, tip[1] * 0.4, up * 0.85], tip], 0.01, 0x55703f, 4);
    a.leaf(0.36, 0.26, tip, [0.35, 0, turn - UP], 0x7cab58, any(a, LEAVES), 0.14);
    if (i % 3) continue;
    a.ball(0.016, [tip[0], tip[1], up + 0.012], 0x40e0c8, 1, LIT);
    a.tube([[tip[0], tip[1], up + 0.01], [tip[0] * 1.5, tip[1] * 1.5, up * 0.55], [0.3, -0.08 * (i / 3 - 2), 0.22]], 0.005, CORDS[i % 6]!, 4);
  }
  a.box([0.2, 0.26, 0.16], [0.36, 0, 0.12], 0x2a2d35, 0.012);
  for (let i = 0; i < 4; i += 1) a.cylinder(0.014, 0.012, [0.31 + (i % 2) * 0.1, -0.05 + Math.floor(i / 2) * 0.1, 0.2], LEDS[i]!, 0, 8, LIT);
}

function loftBed(a: Carver): void {
  a.box([1.84, 1.36, 0.22], [0, -0.7, 0.16], 0xa87848, 0.012);
  for (let i = 0; i < 9; i += 1) a.box([1.86, 0.1, 0.02], [0, -0.08 - i * 0.155, 0.28], i % 2 ? 0xb98a5a : 0xa87848);
  a.box([1.78, 1.28, 0.18], [0, -0.7, 0.38], CREAM, 0.06);
  a.box([1.2, 1.32, 0.1], [0.28, -0.72, 0.48], WHITE, 0.045, PAINTED);
  for (const y of [-0.42, -1.0]) a.ball(0.5, [-0.66, y, 0.53], 0xe3dccb, 2, { stretch: [0.4, 0.52, 0.18] });
  a.box([0.36, 0.26, 0.03], [0.3, -0.62, 0.55], 0x23252c, 0.008, { turn: [0, 0, 0.4] });
  a.ring(0.1, 0.014, [0.62, -1.0, 0.55], 0x23252c, 16, 5, UPRIGHT, Math.PI);
}

const UPRIGHT: Vec = [0.5, 0, 0.3];

function lavaLamp(a: Carver): void {
  turned(a, [[0.07, 0], [0.045, 0.07], [0.06, 0.1]], [0, 0, 0], STEEL, 12);
  turned(a, [[0.055, 0], [0.065, 0.08], [0.035, 0.26]], [0, 0, 0.1], 0xff5a7a, 12, LIT);
  turned(a, [[0.037, 0], [0.026, 0.05], [0, 0.055]], [0, 0, 0.35], STEEL, 12);
  for (const [z, r] of [[0.16, 0.034], [0.24, 0.024], [0.31, 0.018]] as const) a.ball(r, [0.018, -0.045, z], 0xffd23c, 1, LIT);
}

function neonNote(a: Carver): void {
  a.ring(0.13, 0.014, [-0.12, -0.05, -0.2], 0xff4fa0, 18, 6, [UP, 0, 0]);
  const wave = Array.from({ length: 33 }, (_, i): Vec => {
    const t = i / 32;
    return [-0.62 + t * 1.24, -0.05, 0.02 + (t < 0.33 ? Math.sin(t * 19) * 0.13 : t < 0.66 ? (Math.floor((t - 0.33) * 12) % 2 ? 0.12 : -0.12) : (((t - 0.66) * 6) % 1) * 0.26 - 0.13)];
  });
  a.tube(wave, 0.014, 0x40e0c8, 6, LIT);
  for (const x of SIDES) a.box([0.02, 0.05, 0.02], [x * 0.6, -0.025, 0.02], IRON);
}

function partsDrawer(a: Carver): void {
  a.box([0.088, 0.012, 0.1], [0, 0, 0], 0xf4c430, 0.003);
  a.box([0.08, 0.13, 0.03], [0, 0.066, -0.03], 0xe9e2d2);
  a.box([0.034, 0.014, 0.014], [0, -0.012, -0.025], BRASS);
  for (let i = 0; i < 5; i += 1) a.ball(0.01, [-0.024 + i * 0.012, 0.03 + (i % 3) * 0.03, -0.008], any(a, CORDS), 1);
}

function drawers(a: Carver): void {
  a.box([0.62, 0.22, 1.2], [0, -0.12, 0.6], 0x37506b, 0.01);
  for (let row = 0; row < 10; row += 1) along(6, 0.58, (x) => {
    facing(a, 0.088, 0.1, [x, -0.232, 0.07 + row * 0.115], any(a, [0xe9e2d2, 0xd8ccb4, 0xf3f1ea, 0x9db7c4]));
    facing(a, 0.034, 0.014, [x, -0.234, 0.045 + row * 0.115], BRASS);
  });
}

export const SYNTH_BUILDER_PROPS: Recipes = {
  ...Object.fromEntries([61, 62].map((seed, i) => [`synth_wall_${i}`, made(seed, synthWall, 0.2)])),
  synth_sequencer: made(64, sequencer, 0.3),
  synth_pad: made(65, (a) => pad(a, 0x3a4660, false), 0),
  synth_pad_on: made(65, (a) => pad(a, 0x40e0c8, true), 0),
  synth_answer: made(78, (a) => a.ball(0.022, [0, 0, 0], 0x40e0c8, 2, LIT), 0),
  synth_clash: made(78, (a) => a.ball(0.022, [0, 0, 0], 0xff4f3c, 2, LIT), 0),
  synth_gap: made(79, gap, 0),
  synth_pad_now: made(65, (a) => pad(a, WHITE, true), 0),
  synth_iron: made(76, iron, 0),
  synth_keys: made(66, keyboardStand, 0.3),
  synth_desk: made(67, solderDesk, 0.4),
  synth_speaker: made(68, speaker, 0.3),
  synth_foam: made(69, foam, 0.1),
  synth_cords: made(70, cordRack, 0.2),
  synth_plant: made(71, wiredPlant, 0.3),
  synth_bed: made(72, loftBed, 0.4),
  synth_lava: made(73, lavaLamp, 0),
  synth_neon: made(74, (a) => a.at([0, 0, 0], [0, 0, 0], () => neonNote(a)), 0),
  synth_drawers: made(75, drawers, 0.2),
  synth_drawer: made(77, partsDrawer, 0),
  ...SYNTH_CLUTTER,
  ...SYNTH_TAPES,
};
