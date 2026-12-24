import { Carver } from "../world/carver.ts";
import type { Vec } from "../world/sculptor.ts";

const LEG = 0xe77f4f;
const BAR = 0x4a5263;
const SHEEN = 0x4fa58a;
const VIOLET = 0x8d6fb0;
const INK = 0x20242c;
const CERE = 0xfdf7ee;
const BEAK = 0x4c4a52;

export const PIGEON = {
  neck: [0, 0.205, 0.088] as Vec,
  shoulder: [0.05, 0.185, 0.035] as Vec,
  hip: [0.03, 0.1, 0.005] as Vec,
} as const;

function drawFeathers(a: Carver, side: -1 | 1, blades: readonly (readonly [x: number, y: number, length: number, turn: number, isBarred: boolean])[]): void {
  for (const [i, [x, y, length, turn, isBarred]] of blades.entries()) {
    a.ball(length / 2, [side * x, y, -0.002 * i], isBarred ? BAR : 0xffffff, 1, { stretch: [1, 0.36, 0.09], turn: [0, 0, side * turn], paint: !isBarred });
  }
}

const openWing = (side: -1 | 1) => () => {
  const a = new Carver(1032, 0.05);
  a.ball(0.075, [side * 0.06, 0.005, 0], 0xffffff, 2, { stretch: [1.05, 0.62, 0.16], paint: true });
  drawFeathers(a, side, [
    [0.12, 0.045, 0.13, -0.95, false],
    [0.155, 0.04, 0.15, -0.72, true],
    [0.19, 0.025, 0.16, -0.45, false],
    [0.21, 0.002, 0.16, -0.2, false],
    [0.215, -0.02, 0.15, 0.02, true],
  ]);
  return a;
};

export const carvePigeon = () => ({
  pigeon: () => {
    const a = new Carver(1031, 0.12);
    a.ball(0.08, [0, 0.012, 0.15], 0xffffff, 3, { stretch: [0.92, 1.42, 0.95], turn: [-0.22, 0, 0], paint: true });
    a.ball(0.062, [0, -0.052, 0.168], VIOLET, 2, { stretch: [0.98, 0.9, 1] });
    a.ball(0.047, [0, -0.082, 0.196], SHEEN, 2, { stretch: [0.95, 0.85, 1.05] });
    for (const [x, turn] of [[-0.02, -0.12], [0.02, 0.12], [0, 0]] as const) a.ball(0.06, [x, 0.145, 0.123], 0xffffff, 1, { stretch: [0.42, 1.15, 0.12], turn: [0.12, 0, -turn], paint: true });
    a.ball(0.03, [0, 0.2, 0.129], BAR, 1, { stretch: [1.25, 0.42, 0.24] });
    return a;
  },
  "pigeon#head": () => {
    const a = new Carver(1033, 0.05);
    a.tube([[0, 0.012, -0.012], [0, 0.002, 0.03], [0, -0.004, 0.06]], 0.031, SHEEN, 10, { smooth: 80 });
    a.ball(0.037, [0, -0.012, 0.075], 0xffffff, 2, { stretch: [0.95, 1.08, 0.98], paint: true });
    a.lathe([[0.0115, 0], [0.009, 0.014], [0.0035, 0.03], [0, 0.032]], [0, -0.046, 0.072], BEAK, 8, { smooth: 60, turn: [Math.PI / 2 + 0.22, 0, 0] });
    a.ball(0.0085, [0, -0.051, 0.0805], CERE, 1, { stretch: [1.15, 0.9, 0.7] });
    for (const side of [-1, 1]) {
      a.ball(0.0125, [side * 0.0285, -0.0255, 0.081], 0xf08a3c, 2, { stretch: [0.55, 1, 1] });
      a.ball(0.0078, [side * 0.0335, -0.0275, 0.0815], INK, 1, { stretch: [0.5, 1, 1] });
      a.ball(0.0026, [side * 0.0365, -0.0305, 0.0845], 0xffffff, 1);
    }
    return a;
  },
  "pigeon#folded": () => {
    const a = new Carver(1034, 0.08);
    for (const side of [-1, 1] as const) {
      a.ball(0.074, [side * 0.06, 0.03, 0.158], 0xffffff, 2, { stretch: [0.34, 1.45, 0.72], turn: [-0.2, 0, side * 0.1], paint: true });
      for (const [y, z, tall] of [[0.052, 0.156, 0.045], [0.088, 0.146, 0.034]] as const) a.ball(tall, [side * 0.077, y, z], BAR, 1, { stretch: [0.2, 0.24, 1], turn: [-0.35, 0, side * 0.1] });
      a.ball(0.045, [side * 0.034, 0.145, 0.14], BAR, 1, { stretch: [0.3, 1.25, 0.22], turn: [-0.05, 0, side * -0.22] });
    }
    return a;
  },
  "pigeon#right": openWing(-1),
  "pigeon#left": openWing(1),
  "pigeon#leg": () => {
    const a = new Carver(1035, 0.03);
    a.tube([[0, 0, 0.004], [0, 0.004, -0.045], [0, 0, -0.092]], 0.0065, LEG, 6);
    for (const turn of [-0.5, 0, 0.5]) a.tube([[0, 0, -0.092], [Math.sin(turn) * 0.036, -Math.cos(turn) * 0.036, -0.0955]], 0.0048, LEG, 5);
    a.tube([[0, 0, -0.092], [0, 0.02, -0.0955]], 0.0044, LEG, 5);
    return a;
  },
  crumb: () => {
    const a = new Carver(1036, 0.02);
    a.ball(0.018, [0, 0, 0.009], 0xf6e3b4, 1, { stretch: [1, 1.25, 0.75], rough: 0.25 });
    a.ball(0.007, [0.008, 0.009, 0.006], 0xe3b36a, 1);
    return a;
  },
});
