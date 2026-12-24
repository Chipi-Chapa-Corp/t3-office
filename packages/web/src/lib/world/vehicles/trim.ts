import type { Carver } from "../carver.ts";
import type { Skin } from "../mesh.ts";
import { LAMP_CODES, mix, type Vec } from "../sculptor.ts";
import { WHEEL_RADIUS, WHEEL_WIDTH, type WHEEL_STYLES } from "./catalog.ts";
import { CHROME, DARK, type End, mirror, PAINTED, RUBBER, spot } from "./bodyPlan.ts";
import type { Coachwork } from "./coachwork.ts";

const UP = Math.PI / 2;
const TAU = Math.PI * 2;
export const LENS: Skin = { color: 0xfff3c4, code: LAMP_CODES.parked };
export const STOP: Skin = { color: 0xd3281f, code: LAMP_CODES.brake };
export const TURN = { left: { color: 0xf08a1c, code: LAMP_CODES.left }, right: { color: 0xf08a1c, code: LAMP_CODES.right } } as const satisfies Record<string, Skin>;
const SEAT_PIPING = 0xf3e6cf;
export const SIDES = [1, -1] as const;

const facing = (end: End): Vec => [end === "nose" ? UP : -UP, 0, 0];

export function roundLamp(a: Carver, isFar: boolean, end: End, at: Vec, radius: number, lens: Skin, bezel: Skin = CHROME, depth = 0.05): void {
  if (isFar) {
    a.cylinder(radius * 1.1, 0.05, at, lens.color, 0, 6, { turn: facing(end), code: lens.code });
    return;
  }
  const sides = 14;
  a.lathe([[radius * 1.02, -depth], [radius * 1.16, 0], [radius * 1.14, radius * 0.16], [radius, radius * 0.2]], at, bezel.color, sides, { turn: facing(end), code: bezel.code, smooth: 60 });
  a.lathe([[radius, radius * 0.18], [radius * 0.8, radius * 0.34], [radius * 0.42, radius * 0.46], [0, radius * 0.5]], at, lens.color, sides, { turn: facing(end), code: lens.code, smooth: 70 });
}

export function headlamps(body: Coachwork, a: Carver, side: number, up: number, radius: number, out = 0.02): void {
  for (const s of SIDES) roundLamp(a, body.isFar, "nose", body.face("nose", s * side, up, out), radius, LENS);
}

export function indicators(body: Coachwork, a: Carver, end: End, side: number, up: number, radius: number): void {
  for (const s of SIDES) roundLamp(a, body.isFar, end, body.face(end, s * side, up, 0.006), radius, s > 0 ? TURN.left : TURN.right, CHROME, 0.03);
}

export function tailLamps(body: Coachwork, a: Carver, side: number, up: number, radius: number): void {
  for (const s of SIDES) roundLamp(a, body.isFar, "tail", body.face("tail", s * side, up, 0.008), radius, STOP, CHROME, 0.03);
}

export function tailPanels(body: Coachwork, from: number, to: number, low: number, high: number): void {
  for (const s of SIDES) {
    const ups = (share: number) => mix(low, high, share);
    const sides = [s * from, s * to] as const;
    body.patch("tail", sides, [ups(0), ups(1)], 0.012, DARK, 3);
    body.patch("tail", sides, [ups(0.04), ups(0.62)], 0.02, STOP, 3);
    body.patch("tail", sides, [ups(0.66), ups(0.96)], 0.02, s > 0 ? TURN.left : TURN.right, 3);
  }
}

export function plate(body: Coachwork, a: Carver, end: End, up: number, out: number, width = 0.42): void {
  const at = body.face(end, 0, up, out);
  const turn: Vec = [0, 0, end === "nose" ? 0 : Math.PI];
  a.at(at, turn, () => {
    a.box([width, 0.02, 0.115], [0, 0, 0], 0xf6f3ea, body.isFar ? 0 : 0.008);
    if (body.isFar) return;
    for (const [i, wide] of [0.045, 0.06, 0.03, 0.055, 0.04, 0.05].entries()) a.box([wide, 0.012, 0.06], [-width * 0.36 + i * width * 0.144, -0.012, 0], 0x2a3350);
  });
}

export function mirrors(body: Coachwork, a: Carver, foot: Vec, reach: Vec, isRound: boolean): void {
  const head: Vec = [foot[0] + reach[0], foot[1] + reach[1], foot[2] + reach[2]];
  for (const flip of [(p: Vec) => p, mirror]) {
    if (!body.isFar) a.tube([flip(foot), flip([mix(foot[0], head[0], 0.6), mix(foot[1], head[1], 0.5), mix(foot[2], head[2], 0.75)]), flip(head)], 0.011, CHROME.color, 5, { code: CHROME.code });
    if (isRound && !body.isFar) a.lathe([[0.03, -0.035], [0.062, -0.012], [0.066, 0.01], [0.055, 0.012]], flip(head), CHROME.color, 10, { turn: [-UP, 0, 0], code: CHROME.code, smooth: 60 });
    else a.box([0.15, 0.05, 0.1], flip(head), DARK.color, body.isFar ? 0 : 0.02);
  }
}

export function handles(body: Coachwork, a: Carver, at: number, up: number, skin: Skin = CHROME): void {
  if (body.isFar) return;
  const [side, y, z] = body.flank(at, up, 0.02);
  for (const s of SIDES) {
    a.box([0.018, 0.13, 0.022], [side * s, y, z], skin.color, 0.007, { code: skin.code });
    a.cylinder(0.014, 0.02, [side * s - s * 0.012, y - 0.055, z - 0.01], skin.color, 0, 6, { code: skin.code });
  }
}

export function wipers(body: Coachwork, a: Carver): void {
  for (const [foot, tip] of [[0.3, 0.56], [-0.12, 0.13]] as const) {
    const path = [body.screenPoint(foot, 0.02), body.screenPoint((foot + tip) / 2, 0.09), body.screenPoint(tip, 0.17)];
    a.tube(path, 0.009, DARK.color, 4);
  }
}

export function exhaust(body: Coachwork, a: Carver, tail: number, side: number, up: number): void {
  if (!body.isFar) a.tube([spot(tail + 0.35, side, up), spot(tail - 0.03, side, up)], 0.024, 0x6d7480, 7);
}

export function slats(body: Coachwork, end: End, half: number, low: number, high: number, count: number, skin: Skin = CHROME, backing: Skin = DARK): void {
  body.patch(end, [-half, half], [low, high], 0.014, backing, 6);
  if (body.isFar) return;
  const pitch = (high - low) / count;
  for (let i = 0; i < count; i += 1) {
    const up = low + (i + 0.5) * pitch;
    body.patch(end, [-half * 0.97, half * 0.97], [up - pitch * 0.24, up + pitch * 0.24], 0.026, skin, 6);
  }
}

export interface Seating {
  readonly rows: readonly number[];
  readonly hip: number;
  readonly side: number;
  readonly width: number;
  readonly back: number;
  readonly color: number;
}

export function seats(a: Carver, { rows, hip, side, width, back, color }: Seating): void {
  rows.forEach((ahead, i) => {
    const isBench = i > 0;
    for (const s of isBench ? [0] : SIDES) {
      const wide = isBench ? side * 2 + width : width;
      const x = isBench ? 0 : s * side;
      a.box([wide, 0.46, 0.16], spot(ahead + 0.06, x, hip - 0.09), color, 0.06);
      a.box([wide, 0.13, back], spot(ahead - 0.2, x, hip + back / 2 - 0.03), color, 0.055, { turn: [-0.2, 0, 0] });
      a.box([wide * 0.8, 0.02, 0.025], spot(ahead - 0.125, x, hip + back * 0.62), SEAT_PIPING, 0, { turn: [-0.2, 0, 0] });
    }
  });
}

export function dashboard(a: Carver, ahead: number, up: number, half: number, color: number): void {
  a.box([half * 2, 0.2, 0.15], spot(ahead, 0, up - 0.07), color, 0.05);
  a.cylinder(0.07, 0.03, spot(ahead - 0.1, half * 0.5, up - 0.045), 0xf6f3ea, 0.008, 12, { turn: [-UP, 0, 0] });
}

export function steeringWheel(a: Carver, ahead: number, side: number, up: number, tilt: number, radius = 0.19): void {
  a.at(spot(ahead, side, up), [tilt, 0, 0], () => {
    a.ring(radius, 0.014, [0, 0, 0], 0xf0e6d2, 16, 5);
    for (const turn of [0, TAU / 3, (TAU * 2) / 3]) a.tube([[0, 0, -0.02], [Math.cos(turn + UP) * radius, Math.sin(turn + UP) * radius, 0]], 0.008, CHROME.color, 4, { code: CHROME.code });
    a.cylinder(0.035, 0.03, [0, 0, -0.02], DARK.color, 0.008, 8);
    a.tube([[0, 0, -0.02], [0, 0, -0.32]], 0.016, DARK.color, 5);
  });
}

const STEEL: Skin = { color: 0xc3cad2, code: CHROME.code };
const WHITEWALL: Skin = { color: 0xf0eadb };

interface WheelLook {
  readonly rim: number;
  readonly wall: Skin;
  readonly dish: Skin;
  readonly cap: number;
  readonly slots: number;
}

type CarvedWheel = (typeof WHEEL_STYLES)[number];

const WHEEL_LOOKS: Readonly<Record<CarvedWheel, WheelLook>> = {
  dish: { rim: 0.62, wall: WHITEWALL, dish: PAINTED, cap: 0.62, slots: 0 },
  steel: { rim: 0.64, wall: RUBBER, dish: STEEL, cap: 0.4, slots: 10 },
  van: { rim: 0.6, wall: RUBBER, dish: PAINTED, cap: 0.5, slots: 6 },
};

export function carveWheel(a: Carver, style: CarvedWheel): void {
  const { wall, dish, cap, slots, ...look } = WHEEL_LOOKS[style];
  const half = WHEEL_WIDTH / 2;
  const rim = WHEEL_RADIUS * look.rim;
  const hub = rim * cap;
  const rings: readonly (readonly [radius: number, out: number, skin: Skin])[] = [
    [0, -half * 0.5, DARK],
    [rim, -half * 0.6, RUBBER],
    [WHEEL_RADIUS * 0.88, -half, RUBBER],
    [WHEEL_RADIUS * 0.985, -half * 0.7, RUBBER],
    [WHEEL_RADIUS, 0, RUBBER],
    [WHEEL_RADIUS * 0.985, half * 0.7, RUBBER],
    [WHEEL_RADIUS * 0.89, half, wall],
    [WHEEL_RADIUS * 0.76, half * 1.03, RUBBER],
    [rim * 1.04, half * 0.94, CHROME],
    [rim, half * 1.04, CHROME],
    [rim * 0.93, half * 0.98, dish],
    [rim * 0.86, half * 0.5, dish],
    [hub * 1.12, half * 0.62, dish],
    [hub, half * 0.66, CHROME],
    [hub * 0.94, half * 0.98, CHROME],
    [hub * 0.6, half * 1.2, CHROME],
    [0, half * 1.28, CHROME],
  ];
  const sides = 22;
  const rows = rings.map(([radius, out]) => Array.from({ length: sides + 1 }, (_, i): Vec => [out, Math.cos((i / sides) * TAU) * radius, Math.sin((i / sides) * TAU) * radius]));
  a.sheet(rows, [0, 0, 0], (row) => rings[row]![2], 48);
  for (let i = 0; i < slots; i += 1) {
    const angle = (i / slots) * TAU;
    a.at([half * 0.6, 0, 0], [angle, 0, 0], () => a.box([0.02, 0.034, 0.03], [0, 0, (rim * 0.86 + hub * 1.12) / 2], DARK.color));
  }
}

export function carveFarWheel(a: Carver, at: Vec, radius: number, width: number): void {
  a.cylinder(radius, width, [at[0] - width / 2, at[1], at[2]], RUBBER.color, 0, 8, { turn: [0, UP, 0] });
  const out = at[0] > 0 ? 1 : -1;
  a.cylinder(radius * 0.58, 0.02, [at[0] + (out * width) / 2 - (out < 0 ? 0.02 : 0), at[1], at[2]], 0xd8dce0, 0, 6, { turn: [0, UP, 0] });
}
