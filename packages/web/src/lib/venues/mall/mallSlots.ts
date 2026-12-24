import { Carver } from "../../world/carver.ts";
import { ACROSS_SUFFIX } from "../../world/kitFormat.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { BRASS, LIT, SIDES, STEEL, UP, WHITE } from "../../world/shopJoinery.ts";
import { flatAt, print } from "../pharmacy/handwork.ts";

export const SHEET = 0.16;
export const SLOT = { up: 1.42, w: 0.24, h: 0.062, face: SHEET - 0.042 } as const;
export const GRIP = { up: 0.98 } as const;

const FRAME = 0.032;
const DARK = 0x17161a;
const RUBBED = blend(BRASS, WHITE, 0.35);
const ENGRAVED = blend(BRASS, 0, 0.62);
const LID = 0x2b2a30;

function screw(a: Carver, [x, y, z]: Vec, color: number, tilt: number): void {
  a.cylinder(0.0075, 0.004, [x, y, z], color, 0.0015, 12, { turn: [UP, 0, 0] });
  a.box([0.0115, 0.002, 0.002], [x, y - 0.0042, z], blend(color, 0, 0.6), 0, { turn: [0, tilt, 0] });
}

function slot(): Carver {
  const a = new Carver(3641, 0.06);
  const { up, w, h, face } = SLOT;
  const middle = (face + SHEET) / 2;
  a.box([w, 0.004, h], [0, SHEET - 0.012, up], DARK);
  for (const side of SIDES) {
    a.box([w + FRAME * 2, SHEET - face, FRAME], [0, middle, up + (side * (h + FRAME)) / 2], BRASS, 0.007);
    a.box([FRAME, SHEET - face, h + 0.004], [(side * (w + FRAME)) / 2, middle, up], BRASS, 0.005);
    screw(a, [side * (w / 2 + FRAME / 2), face, up], RUBBED, 0.5 + side * 0.35);
    a.cylinder(0.0055, 0.03, [side * (w / 2 - 0.014), face - 0.004, up + h / 2 + 0.002], RUBBED, 0.001, 10, { turn: [0, UP, 0] });
  }
  print(a, "LETTERS", 0.017, flatAt([0, face - 0.002, up - (h + FRAME) / 2]), 0, ENGRAVED);
  return a;
}

function flap(): Carver {
  const a = new Carver(3642, 0.04);
  const [w, h] = [SLOT.w - 0.008, SLOT.h + 0.004];
  a.box([w, 0.006, h], [0, 0, -h / 2], BRASS, 0.0025);
  a.box([w - 0.03, 0.003, 0.013], [0, -0.0035, -h + 0.018], RUBBED, 0.0012);
  a.tube([[-w / 2, 0, 0], [w / 2, 0, 0]], 0.0052, BRASS, 10);
  return a;
}

function grip(): Carver {
  const a = new Carver(3643, 0.08);
  const { up } = GRIP;
  a.box([0.3, 0.012, 0.075], [0, SHEET - 0.008, up], blend(STEEL, 0, 0.25), 0.004);
  for (const side of SIDES) {
    a.tube([[side * 0.1, SHEET - 0.01, up], [side * 0.1, SHEET - 0.052, up], [side * 0.092, SHEET - 0.062, up], [side * 0.06, SHEET - 0.066, up]], 0.0085, STEEL, 10);
    screw(a, [side * 0.132, SHEET - 0.016, up + side * 0.016], STEEL, side);
  }
  a.tube([[-0.066, SHEET - 0.066, up], [0.066, SHEET - 0.066, up]], 0.0125, 0x2b3038, 12);
  for (const x of [-0.045, -0.015, 0.015, 0.045]) a.lathe([[0.0125, 0], [0.0142, 0.0015], [0.0125, 0.003]], [x, SHEET - 0.066, up], 0x3a4048, 12, { turn: [0, UP, 0] });
  const lock = [0.07, SHEET - 0.036, up - 0.105] as const;
  a.box([0.05, 0.02, 0.03], [lock[0], SHEET - 0.012, up - 0.05], blend(STEEL, 0, 0.25), 0.003);
  a.tube([-1, -0.92, -0.62, 0, 0.62, 0.92, 1].map((side, i): Vec => [lock[0] + side * 0.016, lock[1], lock[2] + 0.02 + [0, 0.024, 0.036, 0.041, 0.036, 0.024, 0][i]!]), 0.0042, STEEL, 8);
  a.box([0.052, 0.021, 0.045], lock, BRASS, 0.006);
  a.lathe([[0, 0], [0.0068, 0], [0.0068, 0.002]], [lock[0], lock[1] - 0.0125, lock[2] - 0.003], ENGRAVED, 14, { turn: [UP, 0, 0] });
  a.box([0.0022, 0.002, 0.0085], [lock[0], lock[1] - 0.013, lock[2] - 0.006], DARK);
  print(a, "7", 0.01, flatAt([lock[0] + 0.0165, lock[1] - 0.0112, lock[2] + 0.013]), 0, ENGRAVED);
  return a;
}

interface Gaze {
  readonly white: number;
  readonly iris: number;
  readonly pupil: readonly [wide: number, high: number];
  readonly apart: number;
}

const GAZES = {
  shutter_eyes_person: { white: 0xf6f1e6, iris: 0x6b4326, pupil: [0.0052, 0.0052], apart: 0.033 },
  shutter_eyes_cat: { white: 0xd8d25a, iris: 0x9fb23c, pupil: [0.0024, 0.011], apart: 0.028 },
} as const satisfies Readonly<Record<string, Gaze>>;

function eyes({ white, iris, pupil: [wide, high], apart }: Gaze): Carver {
  const a = new Carver(3644, 0);
  for (const side of SIDES) {
    const x = side * apart;
    a.lathe([[0.0195, 0], [0.0185, 0.003], [0.0135, 0.0075], [0.007, 0.0098], [0, 0.0105]], [x, 0, 0], white, 22, { turn: [UP, 0, 0] });
    a.lathe([[0.0105, 0], [0.0092, 0.0018], [0, 0.0026]], [x, -0.0086, 0], iris, 18, { turn: [UP, 0, 0] });
    a.box([wide * 2, 0.0014, high * 2], [x, -0.0116, 0], DARK, 0.0006);
    a.ball(0.0021, [x + 0.0035, -0.0122, 0.0045], WHITE, 1, LIT);
    a.sheet([0, 1].map((row) => Array.from({ length: 9 }, (_, i): Vec => {
      const turn = (0.06 + (i / 8) * 0.88) * Math.PI;
      const reach = row ? 0.0245 : 0.0185;
      return [x - Math.cos(turn) * reach, -0.006 + row * 0.005, Math.sin(turn) * reach * (row ? 1 : 0.72)];
    })), [x, 1, 0], () => ({ color: LID }));
  }
  return a;
}

function screenEyes(): Carver {
  const a = new Carver(3645, 0);
  for (const side of SIDES) for (const [row, width] of [[-1, 3], [0, 5], [1, 5], [2, 3]] as const) {
    for (let i = 0; i < width; i += 1) a.box([0.0058, 0.003, 0.0058], [side * 0.036 + (i - (width - 1) / 2) * 0.0072, 0, (row - 0.5) * 0.0072], 0x7fe3f2, 0, LIT);
  }
  return a;
}

function slotFromAfar(): Carver {
  const a = new Carver(3646, 0);
  const { up, w, h, face } = SLOT;
  a.quad(w + FRAME * 2, h + FRAME * 2, [0, face, up], BRASS);
  return a;
}

function flapFromAfar(): Carver {
  const a = new Carver(3647, 0);
  a.quad(SLOT.w, SLOT.h, [0, 0, -SLOT.h / 2], RUBBED);
  return a;
}

function gripFromAfar(): Carver {
  const a = new Carver(3648, 0);
  const { up } = GRIP;
  a.quad(0.3, 0.075, [0, SHEET - 0.014, up], blend(STEEL, 0, 0.25));
  a.quad(0.2, 0.02, [0, SHEET - 0.065, up], 0x2b3038);
  a.quad(0.052, 0.08, [0.07, SHEET - 0.046, up - 0.09], BRASS);
  return a;
}

export const SLOT_PROPS = {
  shutter_slot: slot,
  shutter_flap: flap,
  shutter_grip: grip,
  shutter_eyes_person: () => eyes(GAZES.shutter_eyes_person),
  shutter_eyes_cat: () => eyes(GAZES.shutter_eyes_cat),
  shutter_eyes_screen: screenEyes,
  [`shutter_slot${ACROSS_SUFFIX}`]: slotFromAfar,
  [`shutter_flap${ACROSS_SUFFIX}`]: flapFromAfar,
  [`shutter_grip${ACROSS_SUFFIX}`]: gripFromAfar,
} as const satisfies Readonly<Record<string, () => Carver>>;
