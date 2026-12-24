import { Carver } from "./carver.ts";

const BACK = 0x9a6238;
const CAP = 0x6f7684;
const BELLY = 0xeadfca;
const WING = 0x74462a;
const BAR = 0xf6ecd8;
const INK = 0x2b2624;
const LEG = 0xc98a5c;

function sparrow(): Carver {
  const a = new Carver(1061, 0.08);
  a.ball(0.05, [0, 0.006, 0.09], BACK, 2, { stretch: [0.96, 1.5, 0.92], turn: [-0.28, 0, 0] });
  a.ball(0.047, [0, -0.012, 0.077], BELLY, 2, { stretch: [0.94, 1.35, 0.86], turn: [-0.28, 0, 0] });
  a.ball(0.037, [0, -0.062, 0.141], CAP, 2, { stretch: [0.98, 1.05, 0.95] });
  a.ball(0.019, [0, -0.085, 0.117], INK, 1);
  a.ball(0.013, [0, -0.101, 0.137], INK, 1, { stretch: [0.6, 1.3, 0.6] });
  a.ball(0.04, [0, 0.108, 0.098], WING, 1, { stretch: [0.5, 1.7, 0.14], turn: [0.12, 0, 0] });
  for (const side of [-1, 1]) {
    a.ball(0.021, [side * 0.02, -0.07, 0.132], BELLY, 1);
    a.ball(0.0062, [side * 0.031, -0.082, 0.149], INK, 1);
    a.ball(0.037, [side * 0.042, 0.022, 0.1], WING, 1, { stretch: [0.3, 1.65, 0.72], turn: [-0.18, 0, 0] });
    a.tube([[side * 0.018, 0, 0], [side * 0.018, 0.004, 0.05]], 0.005, LEG, 4);
  }
  return a;
}

function wing(): Carver {
  const a = new Carver(1062, 0.04);
  a.ball(0.055, [0.05, 0, 0], BACK, 2, { stretch: [1.05, 0.62, 0.13] });
  for (const [x, y, length, turn, color] of [[0.085, 0.036, 0.1, -0.85, BAR], [0.12, 0.03, 0.12, -0.55, WING], [0.15, 0.014, 0.13, -0.25, BAR], [0.16, -0.006, 0.13, 0, WING]] as const) {
    a.ball(length / 2, [x, y, 0], color, 1, { stretch: [1, 0.34, 0.08], turn: [0, 0, turn] });
  }
  return a;
}

export const BIRD_PROPS = { sparrow, sparrow_wing: wing } as const;
