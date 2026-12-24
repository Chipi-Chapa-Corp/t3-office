import { BALL_RADIUS } from "@t3-office/protocol/bowling";
import { Carver } from "../../world/carver.ts";
import { blend, LAMP_CODES, type Vec } from "../../world/sculptor.ts";
import { along, LIT, SIDES, type Spot, UP, WHITE } from "./forms.ts";
import { HALL } from "./hall.ts";
import { TIMBER, TONE } from "./palette.ts";

export const RIB = { reach: HALL.halfWidth, foot: 1.9, crown: HALL.height - 0.1 } as const;
const BOARD_UP = 2.84;
export const BOARD = { width: 2.04, height: 1.1, up: BOARD_UP, rod: HALL.height - BOARD_UP - 0.55 } as const;

function ball(): Carver {
  const a = new Carver(1320, 0.05);
  a.ball(BALL_RADIUS, [0, 0, 0], WHITE, 3, { paint: true, smooth: 80 });
  const onTop = (x: number, y: number, draw: () => void) => {
    const z = Math.sqrt(BALL_RADIUS ** 2 - x * x - y * y);
    a.at([x, y, z], [-Math.atan2(y, z), Math.atan2(x, z), 0], draw);
  };
  for (const [x, y] of [[-0.016, 0.028], [0.016, 0.028], [0, -0.034]] as const) {
    onTop(x, y, () => {
      a.lathe([[0.0138, -0.0012], [0.0132, 0.0005], [0.0114, 0.0004]], [0, 0, 0], TONE.brass, 20, { isOpen: true, smooth: 60 });
      a.cylinder(0.0116, 0.002, [0, 0, -0.0018], 0x101216, 0, 20);
    });
  }
  onTop(0, -0.066, () => a.write("COMET", 0.0105, [0, 0, -0.0004], TONE.cream, [-UP, 0, 0], 0.0009));
  onTop(0.058, 0.004, () => a.write("12", 0.013, [0, 0, -0.0002], TONE.cream, [-UP, 0, 0], 0.0009));
  return a;
}

function rib(): Carver {
  const a = new Carver(1321, 0.5);
  const { reach, foot, crown } = RIB;
  const steps = 38;
  const [centre, half, edge] = [reach - 0.1, 0.12, 0.108];
  const arc = Array.from({ length: steps + 1 }, (_, i): Spot => {
    const angle = Math.PI * (i / steps);
    return [-Math.cos(angle) * centre, foot + Math.sin(angle) ** 0.8 * (crown - foot)];
  });
  const line: readonly Spot[] = [[-centre, 0], ...arc, [centre, 0]];
  const inward = line.map((_, i): Spot => {
    const [[x0, z0], [x1, z1]] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
    const length = Math.hypot(x1 - x0, z1 - z0);
    return [(z1 - z0) / length, (x0 - x1) / length];
  });
  const at = (i: number, aside: number, deep: number): Vec => [line[i]![0] + inward[i]![0] * deep, aside, line[i]![1] + inward[i]![1] * deep];
  const layers = [edge, edge / 2, 0, -edge / 2, -edge] as const;
  const groove = [[0.034, 0.098], [0.034, half], [0.063, half]] as const;
  const right: readonly Spot[] = [...groove, ...layers.map((deep): Spot => [0.075, deep]), [0.063, -half]];
  const section = [...right, ...right.toReversed().map(([aside, deep]): Spot => [-aside, deep]), right[0]!];
  const [light, dark, worn] = [TIMBER.honey, blend(TIMBER.honey, TIMBER.walnut, 0.16), blend(TIMBER.honey, TONE.cream, 0.2)];
  const side = [TIMBER.dark, light, worn, dark, light, dark, light, worn] as const;
  const tones = [...side, light, ...side.toReversed(), TIMBER.dark];
  a.sheet(line.map((_, i) => section.map(([aside, deep]) => at(i, aside, deep))), [0, 0, 0], (_, column) => ({ color: tones[column]! }), 28);
  const lamp = (aside: number, deep: number, radius: number, color: number, code: number) => a.tube(arc.map((_, i) => at(i + 1, aside, deep)), radius, color, 6, { code });
  lamp(0, 0.106, 0.021, 0xffc06a, LAMP_CODES.parked);
  for (const aside of SIDES) lamp(aside * 0.047, half + 0.001, 0.0065, 0xffd9a0, LAMP_CODES.brake);
  const bolt = (x: number, z: number) => a.cylinder(0.013, 0.188, [x, 0.094, z], TONE.steel, 0.004, 8, { turn: [UP, 0, 0] });
  a.box([0.36, 0.164, 0.1], [0, 0, crown + 0.02], TONE.ink, 0.006);
  for (const x of [-0.13, -0.05, 0.05, 0.13]) bolt(x, crown + 0.02);
  for (const end of SIDES) {
    const x = end * centre;
    a.box([0.28, 0.27, 0.022], [x - end * 0.06, 0, 0.011], TONE.ink, 0.006);
    a.box([0.25, 0.166, 0.24], [x, 0, 0.13], TONE.ink, 0.008);
    for (const z of [0.09, 0.19]) bolt(x, z);
    for (const aside of SIDES) a.cylinder(0.014, 0.016, [x - end * 0.16, aside * 0.1, 0.02], TONE.steel, 0.004, 6);
    a.box([0.25, 0.166, 0.045], [x, 0, foot], TONE.brass, 0.008);
  }
  return a;
}

function scoreboard(): Carver {
  const a = new Carver(1326, 0.1);
  a.box([BOARD.width + 0.12, 0.09, BOARD.height + 0.12], [0, 0.05, 0], TIMBER.walnut, 0.02);
  a.box([BOARD.width + 0.03, 0.02, BOARD.height + 0.03], [0, 0.002, 0], TONE.ink);
  for (const side of SIDES) a.box([0.025, 0.025, BOARD.rod], [side * BOARD.width * 0.36, 0.07, (BOARD.height + BOARD.rod) / 2], TONE.ink);
  return a;
}

function railing(): Carver {
  const a = new Carver(1330, 0.3);
  const w = HALL.halfWidth * 2 - 1.5;
  a.box([w, 0.22, 0.045], [0, 0, 1.03], TIMBER.honey, 0.018);
  a.box([w, 0.05, 0.05], [0, 0, 0.06], TIMBER.walnut, 0.01);
  along(Math.round(w / 0.115), w - 0.04, (x) => a.cylinder(0.009, 0.95, [x, 0, 0.07], TONE.brass, 0, 6));
  for (const x of [-w / 2 + 0.03, 0, w / 2 - 0.03]) a.box([0.06, 0.06, 1.01], [x, 0, 0.505], TIMBER.walnut, 0.012);
  return a;
}

function sodaBar(): Carver {
  const a = new Carver(1331, 0.5);
  const w = 1.9;
  a.box([w, 0.5, 0.94], [0, 0, 0.47], TONE.teal, 0.02);
  along(16, w, (x) => a.cylinder(0.05, 0.8, [x, -0.25, 0.09], blend(TONE.teal, TONE.cream, 0.14), 0, 10));
  a.box([w + 0.12, 0.64, 0.05], [0, -0.02, 0.965], TONE.cream, 0.022);
  a.box([w + 0.04, 0.54, 0.09], [0, 0, 0.045], TONE.ink);
  a.at([-0.55, 0.06, 0.99], [0, 0, 0], () => {
    a.lathe([[0.09, 0], [0.09, 0.02], [0.03, 0.05], [0.026, 0.3], [0.05, 0.34]], [0, 0, 0], TONE.steel, 14, { smooth: 50 });
    a.box([0.42, 0.09, 0.09], [0, 0, 0.36], TONE.steel, 0.04);
    along(4, 0.36, (x, i) => {
      a.cylinder(0.008, 0.06, [x, -0.06, 0.29], TONE.ink, 0, 6);
      a.ball(0.02, [x, -0.02, 0.44], [TONE.coral, TONE.mustard, TONE.teal, TONE.cream][i]!, 2);
    });
  });
  a.at([0.45, 0.04, 0.99], [0, 0, 0], () => {
    a.box([0.36, 0.3, 0.36], [0, 0, 0.18], TONE.coral, 0.03);
    a.box([0.26, 0.01, 0.2], [0, -0.15, 0.2], 0xffcf7a, 0, LIT);
    for (let i = 0; i < 5; i += 1) a.cylinder(0.016, 0.22, [-0.1 + i * 0.05, -0.165, 0.11 + (i % 2) * 0.05], 0xb4643c, 0.007, 8, { turn: [0, UP, 0] });
  });
  return a;
}

function pendant(): Carver {
  const a = new Carver(1332, 0);
  a.cylinder(0.006, 0.9, [0, 0, -0.9], TONE.ink, 0, 5);
  a.lathe([[0.03, 0.18], [0.07, 0.15], [0.2, 0]], [0, 0, -1.08], TONE.coral, 20, { isOpen: true, smooth: 60 });
  a.ball(0.055, [0, 0, -1.06], 0xffe3b0, 2, LIT);
  return a;
}

function pinSweep(): Carver {
  const a = new Carver(1333, 0.2);
  const w = 1.48;
  a.box([w, 0.05, 0.2], [0, 0, 0.1], TONE.coral, 0.02);
  a.box([w - 0.2, 0.004, 0.07], [0, -0.027, 0.11], TONE.cream);
  a.box([w, 0.03, 0.03], [0, 0, 0.004], TONE.ink, 0.008);
  for (const side of SIDES) a.box([0.03, 0.03, 0.62], [side * (w / 2 - 0.05), 0.02, 0.48], TONE.steel);
  return a;
}

function pinTable(): Carver {
  const a = new Carver(1334, 0.3);
  a.box([1.42, 1.05, 0.08], [0, 0, 0.12], TONE.steel, 0.02);
  a.box([1.3, 0.9, 0.05], [0, 0, 0.19], TONE.navy, 0.015);
  for (let row = 0; row < 4; row += 1) {
    for (let i = 0; i <= row; i += 1) a.lathe([[0.075, 0], [0.055, 0.09]], [(row / 2 - i) * 0.3048, -0.396 + row * 0.264, 0], TONE.ink, 12, { isOpen: true });
  }
  for (const x of SIDES) a.cylinder(0.03, 0.9, [x * 0.5, 0, 0.2], TONE.steel, 0, 10);
  return a;
}

function trophies(): Carver {
  const a = new Carver(1336, 0.35);
  a.box([1.3, 0.24, 0.035], [0, 0, 0], TIMBER.honey, 0.012);
  for (const x of SIDES) a.box([0.03, 0.2, 0.16], [x * 0.5, 0.02, -0.09], TONE.brass, 0.008);
  along(5, 1.2, (x, i) => {
    const size = [1, 0.72, 1.2, 0.8, 0.95][i]!;
    a.box([0.11 * size, 0.11 * size, 0.05], [x, 0, 0.043], TIMBER.dark, 0.008);
    if (i % 2) a.lathe([[0.028, 0], [0.012, 0.03], [0.012, 0.07], [0.06, 0.12], [0.068, 0.2]].map(([r, z]) => [r! * size, z! * size] as const), [x, 0, 0.068], TONE.brass, 14, { smooth: 60 });
    else a.lathe([[0.02, 0], [0.034, 0.05], [0.036, 0.075], [0.016, 0.15], [0.021, 0.195], [0.012, 0.22], [0.001, 0.225]].map(([r, z]) => [r! * size, z! * size] as const), [x, 0, 0.068], i === 2 ? TONE.brass : TONE.pin, 14, { smooth: 60 });
  });
  return a;
}

function stairs(): Carver {
  const a = new Carver(1337, 0.3);
  for (let i = 0; i < 3; i += 1) {
    const height = HALL.drop * (1 - (i + 1) / 4);
    a.box([1.5, 0.3, height - 0.03], [0, 0.15 + i * 0.3, (height - 0.03) / 2], TIMBER.walnut);
    a.box([1.5, 0.33, 0.03], [0, 0.135 + i * 0.3 + 0.015, height - 0.015], TIMBER.honey, 0.008);
  }
  return a;
}

export const ROOM_MODELS = { ball, rib, scoreboard, railing, soda_bar: sodaBar, pendant, pin_sweep: pinSweep, pin_table: pinTable, trophies, stairs } as const;
