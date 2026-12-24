import { Carver } from "../../../world/carver.ts";
import { blend, LAMP_CODES, type Vec } from "../../../world/sculptor.ts";
import { candle, embers, flames, mantelClock } from "../fire.ts";
import { DOOR, ROOM, WINDOW } from "./plan.ts";

export const PAIR = [-1, 1] as const;
export const UPRIGHT = Math.PI / 2;
export const TAU = Math.PI * 2;
export const OAK = { pale: 0x8d6846, plain: 0x6b4a31, dark: 0x3f2b1f, black: 0x261b16 } as const;
export const BRASS = 0xc39a4e;
export const RUBBED = 0xe2bf74;
export const IRON = 0x34363c;
export const PAPER = 0xf0e4c8;
export const INK = 0x261f1c;
export const LINEN = 0xeee7d8;
const PLASTER = 0x7f8a72;
const SOOT = 0x4a4d40;
const FLAT = { turn: [-UPRIGHT, 0, 0] } as const;
const DADO = 1.02;
const { half, back, front, tall } = ROOM;

function dado(a: Carver, from: number, to: number): void {
  const wide = to - from;
  if (wide < 0.05) return;
  const middle = (from + to) / 2;
  a.box([wide, 0.04, DADO], [middle, 0.02, DADO / 2], OAK.plain);
  a.box([wide, 0.06, 0.05], [middle, -0.012, DADO + 0.01], OAK.dark, 0.014);
  a.box([wide, 0.05, 0.15], [middle, -0.008, 0.075], OAK.dark, 0.012);
  const panels = Math.max(1, Math.round(wide / 0.55));
  for (let i = 0; i < panels; i += 1) {
    const [x, broad] = [from + ((i + 0.5) * wide) / panels, wide / panels];
    a.box([broad - 0.13, 0.03, 0.62], [x, -0.002, 0.56], blend(OAK.plain, OAK.dark, 0.25 + a.random() * 0.3), 0.022);
  }
}

function wall(a: Carver, wide: number, openings: readonly { readonly x: number; readonly half: number; readonly sill: number; readonly head: number }[]): void {
  const edges = [-wide / 2, ...openings.flatMap(({ x, half: reach }) => [x - reach, x + reach]), wide / 2];
  const plaster = (x0: number, x1: number, up0: number, up1: number) => a.quad(x1 - x0, up1 - up0, [(x0 + x1) / 2, 0, (up0 + up1) / 2], PLASTER, { foot: blend(PLASTER, SOOT, up0 > DADO + 0.2 ? 0.15 : 0.6) });
  for (let i = 0; i < edges.length; i += 2) {
    plaster(edges[i]!, edges[i + 1]!, DADO, tall);
    dado(a, edges[i]!, edges[i + 1]!);
  }
  for (const { x, half: reach, sill, head } of openings) {
    plaster(x - reach, x + reach, head, tall);
    if (sill > 0) a.box([reach * 2, 0.04, sill], [x, 0.02, sill / 2], OAK.plain);
  }
  a.box([wide, 0.07, 0.09], [0, -0.03, tall - 0.045], blend(PLASTER, LINEN, 0.4), 0.03);
}

function casing(a: Carver, x: number, reach: number, sill: number, head: number, deep: number): void {
  for (const s of PAIR) {
    a.box([0.11, 0.06, head - sill + 0.06], [x + s * (reach + 0.045), -0.02, (head + sill) / 2 + 0.03], OAK.dark, 0.014);
    a.box([0.03, deep, head - sill], [x + s * (reach + 0.012), deep / 2, (head + sill) / 2], OAK.plain);
  }
  a.box([reach * 2 + 0.26, 0.085, 0.1], [x, -0.028, head + 0.05], OAK.dark, 0.018);
  a.box([reach * 2 + 0.05, deep, 0.03], [x, deep / 2, head + 0.012], OAK.plain);
}

function room(): Carver {
  const a = new Carver(1901, 0.5);
  const deep = front - back;
  const boards = 17;
  for (let i = 0; i < boards; i += 1) {
    const [wide, x] = [(half * 2) / boards, -half + ((i + 0.5) * half * 2) / boards];
    const joint = (a.random() - 0.5) * deep * 0.6;
    for (const [from, to] of [[-deep / 2, joint - 0.002], [joint + 0.002, deep / 2]] as const) {
      const tone = blend(OAK.pale, OAK.dark, 0.25 + a.random() * 0.35);
      a.quad(wide - 0.007, to - from, [x, (from + to) / 2, 0], tone, { ...FLAT, foot: blend(tone, OAK.dark, 0.18) });
      for (const y of [from + 0.05, to - 0.05]) for (const s of PAIR) a.quad(0.009, 0.009, [x + s * wide * 0.3, y, 0.0015], OAK.black, FLAT);
    }
  }
  a.quad(half * 2, deep, [0, 0, -0.012], OAK.black, FLAT);
  a.quad(half * 2, deep, [0, 0, tall], blend(PLASTER, LINEN, 0.5), { turn: [UPRIGHT, 0, 0] });
  for (const y of [-1.7, 0, 1.7]) a.box([half * 2, 0.2, 0.2], [0, y, tall - 0.1], OAK.dark, 0.025);
  a.at([0, -back, 0], [0, 0, 0], () => {
    wall(a, half * 2, [{ x: DOOR.x, half: DOOR.half, sill: 0, head: DOOR.head }, { ...WINDOW }]);
    casing(a, DOOR.x, DOOR.half, 0, DOOR.head, 0.2);
    casing(a, WINDOW.x, WINDOW.half, WINDOW.sill, WINDOW.head, 0.24);
    a.box([WINDOW.half * 2 + 0.3, 0.34, 0.045], [WINDOW.x, 0.08, WINDOW.sill], OAK.dark, 0.014);
  });
  a.at([0, -front, 0], [0, 0, Math.PI], () => wall(a, half * 2, []));
  for (const s of PAIR) a.at([s * half, 0, 0], [0, 0, -s * UPRIGHT], () => wall(a, deep, []));
  const rug = [[0.95, 0x5b2a2a], [0.88, 0xa77a42], [0.84, 0x6d3230], [0.6, 0x2f4148], [0.55, 0x7c3a34]] as const;
  for (const [i, [share, color]] of rug.entries()) a.quad(1.5 * share, 2.1 * share, [-0.55, 0.15, 0.004 + i * 0.001], color, FLAT);
  for (const s of PAIR) for (let i = 0; i < 28; i += 1) a.quad(0.012, 0.06, [-0.55 + ((i + 0.5) / 28 - 0.5) * 1.42, 0.15 + s * 1.02, 0.004], LINEN, FLAT);
  return a;
}

function door(): Carver {
  const a = new Carver(1902, 0.3);
  const [wide, high] = [DOOR.half * 2 - 0.02, DOOR.head - 0.02];
  a.at([wide / 2, 0, high / 2 + 0.01], [0, 0, 0], () => {
    a.box([wide, 0.034, high], [0, 0, 0], OAK.plain);
    for (const face of PAIR) {
      for (const x of [-wide / 2 + 0.055, 0, wide / 2 - 0.055]) a.box([0.11, 0.012, high], [x, face * 0.02, 0], OAK.dark, 0.004);
      for (const up of [-high / 2 + 0.1, -0.12, 0.42, high / 2 - 0.06]) a.box([wide, 0.012, up < -0.5 ? 0.2 : 0.12], [0, face * 0.0205, up], OAK.dark, 0.004);
      for (const x of PAIR) for (const [up, long] of [[-0.5, 0.52], [0.15, 0.36], [0.72, 0.42]] as const) a.box([wide / 2 - 0.19, 0.014, long - 0.05], [x * (wide / 4 - 0.004), face * 0.017, up], blend(OAK.plain, OAK.pale, 0.25), 0.02);
    }
    a.box([0.09, 0.03, 0.15], [wide / 2 - 0.065, -0.034, -0.02], IRON, 0.006);
    a.lathe([[0.008, 0], [0.009, 0.025], [0.024, 0.038], [0.028, 0.055], [0.018, 0.07], [0, 0.073]], [wide / 2 - 0.05, -0.05, 0.01], RUBBED, 16, { turn: [UPRIGHT, 0, 0], smooth: 60 });
    a.box([0.006, 0.004, 0.016], [wide / 2 - 0.085, -0.051, -0.045], OAK.black);
    for (const up of [-0.72, 0.74]) {
      a.box([0.3, 0.006, 0.05], [-wide / 2 + 0.15, -0.03, up], IRON, 0.002);
      a.cylinder(0.012, 0.1, [-wide / 2 - 0.006, -0.024, up - 0.05], IRON, 0.003, 10);
      for (const x of [0.07, 0.16, 0.25]) a.ball(0.008, [-wide / 2 + x, -0.034, up], blend(IRON, LINEN, 0.2), 1, { stretch: [1, 0.5, 1] });
    }
    a.box([0.26, 0.01, 0.07], [0, -0.03, 0.42], BRASS, 0.004);
    a.box([0.2, 0.006, 0.032], [0, -0.037, 0.42], RUBBED, 0.002);
  });
  return a;
}

function sash(): Carver {
  const a = new Carver(1903, 0);
  const { half: reach, sill, head } = WINDOW;
  const y = -back + 0.13;
  a.at([WINDOW.x, y, 0], [0, 0, 0], () => {
    for (const x of [-reach + 0.025, reach - 0.025]) a.box([0.05, 0.05, head - sill], [x, 0, (head + sill) / 2], LINEN, 0.008);
    for (const up of [sill + 0.05, (sill + head) / 2, head - 0.03]) a.box([reach * 2, 0.05, 0.055], [0, 0, up], LINEN, 0.008);
    for (const x of [-reach / 2, 0, reach / 2]) a.box([0.02, 0.03, head - sill], [x, 0, (head + sill) / 2], LINEN);
    for (const share of [0.27, 0.75]) a.box([reach * 2, 0.03, 0.02], [0, 0, sill + share * (head - sill)], LINEN);
    for (const x of [-0.6, -0.2, 0.2, 0.6]) {
      for (const share of [0.06, 0.29, 0.53, 0.77]) {
        const rise = 0.05 + a.random() * 0.05;
        a.sheet([[-0.19, 0, 0.19].map((along): Vec => [x + along, 0.012, sill + share * (head - sill)]), [-0.19, 0, 0.19].map((along): Vec => [x + along, 0.012, sill + share * (head - sill) + (along === 0 ? 0.012 : rise)])], [0, 40, 0], () => ({ color: 0xe9f3f8 }), 80);
      }
    }
  });
  return a;
}

function street(): Carver {
  const a = new Carver(1904, 0.8);
  const y = -back + 0.3;
  a.quad(46, 16, [0, y + 15, 7], 0x26344b, { glow: true, foot: 0x5b6a80 });
  a.quad(46, 15, [0, y + 7.4, -0.35], 0xcfdbe6, FLAT);
  a.box([46, 0.9, 0.12], [0, y + 0.75, -0.3], 0xdde6ee, 0.04);
  for (let i = 0; i < 7; i += 1) {
    const [x, wide, high] = [-10.5 + i * 3.4, 3.2, 5.2 + a.random() * 1.6];
    const brick = blend(0x5a4038, 0x3a3436, a.random());
    a.box([wide, 3, high], [x, y + 9, high / 2 - 0.3], brick);
    for (const s of PAIR) a.box([wide + 0.3, 2.1, 0.16], [x, y + 9 + s * 0.85, high + 0.32], 0xe6eef5, 0.05, { turn: [-s * 0.62, 0, 0] });
    a.box([0.5, 0.5, 1.3], [x + 0.8, y + 9, high + 0.9], brick, 0.02);
    a.box([0.6, 0.6, 0.12], [x + 0.8, y + 9, high + 1.6], 0xe6eef5, 0.05);
    for (let row = 0; row < 3; row += 1) {
      for (const s of PAIR) {
        const [across, up] = [x + s * 0.75, 0.9 + row * 1.55];
        const isLit = a.random() > 0.42;
        a.quad(0.72, 1, [across, y + 7.47, up], isLit ? 0xffc268 : 0x2c3442, { glow: isLit, foot: isLit ? 0xff9a42 : 0x1f2530 });
        a.box([0.84, 0.08, 0.08], [across, y + 7.44, up - 0.54], 0xe6eef5, 0.03);
        a.box([0.035, 0.03, 1], [across, y + 7.45, up], brick);
        a.box([0.72, 0.03, 0.035], [across, y + 7.45, up], brick);
      }
    }
  }
  for (const x of [-3.6, 2.9]) {
    a.lathe([[0.1, -0.3], [0.08, 0], [0.035, 0.15], [0.03, 2.3], [0.06, 2.36]], [x, y + 2.4, 0], IRON, 12, { smooth: 40 });
    a.lathe([[0.08, 2.4], [0.14, 2.75]], [x, y + 2.4, 0], 0xffd58a, 6, { glow: true });
    a.lathe([[0.17, 2.75], [0.05, 2.92], [0, 2.98]], [x, y + 2.4, 0], IRON, 6);
    a.ball(0.12, [x, y + 2.4, 2.92], 0xeef4f9, 2, { stretch: [1.1, 1.1, 0.5], smooth: 80 });
  }
  return a;
}

function dawn(): Carver {
  const a = new Carver(1911, 0);
  a.quad(45, 15.6, [0, -back + 15.1, 7], 0x8fc1e8, { glow: true, foot: 0xffd9a0 });
  a.ball(0.9, [4.6, -back + 14.8, 6.4], 0xfff1c4, 2, { glow: true });
  return a;
}

function snow(): Carver {
  const a = new Carver(1905, 0);
  const TILE = 2.4;
  const flakes = Array.from({ length: 90 }, () => [(a.random() - 0.5) * 7, -back + 0.5 + a.random() ** 1.5 * 6, a.random() * TILE, 0.012 + a.random() * 0.022] as const);
  for (const tile of [0, 1, 2]) for (const [x, y, up, size] of flakes) a.quad(size, size, [x, y, up + tile * TILE - 1], 0xf4f9ff, { glow: true, turn: [0, UPRIGHT / 2, 0] });
  return a;
}

export const TILES: readonly Vec[] = PAIR.flatMap((side) => [0.28, 0.46, 0.64, 0.82].map((up): Vec => [side * 0.47, -0.262, up]));

function hearth(): Carver {
  const a = new Carver(1906, 0.4);
  const stone = 0x8d877b;
  for (const s of PAIR) {
    a.box([0.26, 0.34, 1.12], [s * 0.72, -0.17, 0.56], stone, 0.02);
    a.box([0.2, 0.02, 0.86], [s * 0.72, -0.345, 0.56], blend(stone, LINEN, 0.2), 0.018);
    a.box([0.2, 0.24, 0.86], [s * 0.48, -0.135, 0.56], 0x5b564e);
    a.lathe([[0.015, 0], [0.028, 0.012], [0.014, 0.03], [0.014, 0.28], [0.03, 0.3], [0.036, 0.325], [0.028, 0.35], [0, 0.36]], [s * 0.3, -0.42, 0.06], RUBBED, 14, { smooth: 50 });
    a.tube([[s * 0.3, -0.42, 0.13], [s * 0.3, -0.18, 0.13]], 0.012, IRON, 7);
  }
  a.box([1.7, 0.4, 0.1], [0, -0.18, 1.17], stone, 0.024);
  a.box([1.86, 0.48, 0.05], [0, -0.21, 1.245], blend(stone, LINEN, 0.25), 0.018);
  a.box([0.76, 0.03, 1], [0, -0.03, 0.58], 0x191514);
  a.box([1.7, 0.72, 0.05], [0, -0.36, 0.025], blend(stone, SOOT, 0.3), 0.014);
  for (const [x, , up] of TILES) {
    a.box([0.166, 0.012, 0.166], [x, -0.258, up], 0xe8ebe6, 0.004);
    a.ring(0.055, 0.0022, [x, -0.2648, up], 0x3a5f94, 14, 4, [UPRIGHT, 0, 0]);
    for (const dx of PAIR) for (const dz of PAIR) a.quad(0.018, 0.018, [x + dx * 0.068, -0.2645, up + dz * 0.068], 0x3a5f94, { turn: [0, UPRIGHT / 2, 0] });
    a.tube([[x - 0.022, -0.265, up - 0.03], [x - 0.004, -0.265, up + 0.012], [x + 0.01, -0.265, up - 0.008], [x + 0.026, -0.265, up + 0.03]], 0.0024, 0x3a5f94, 4);
  }
  for (const up of [0.15, 0.22, 0.29]) a.tube([[-0.3, -0.33, up], [-0.27, -0.37, up], [0.27, -0.37, up], [0.3, -0.33, up]], 0.011, IRON, 6);
  for (let i = 0; i < 9; i += 1) a.tube([[-0.24 + i * 0.06, -0.36, 0.12], [-0.24 + i * 0.06, -0.12, 0.12]], 0.007, IRON, 5);
  mantelClock(a, [-0.42, -0.2, 1.27], OAK);
  for (const [x, high] of [[0.1, 0.17], [0.5, 0.1]] as const) candle(a, [x, -0.2, 1.27], high);
  return a;
}

function flame(): Carver {
  const a = new Carver(1907, 0);
  a.lathe([[0, 0], [0.0062, 0.008], [0.0055, 0.018], [0.0022, 0.034], [0, 0.042]], [0, 0, 0], 0xffe08a, 10, { smooth: 80, code: LAMP_CODES.brake });
  return a;
}

function fire(): Carver {
  const a = new Carver(1908, 0);
  flames(a, [[-0.17, -0.2, 0.2, 0.05], [-0.09, -0.27, 0.3, 0.06], [0, -0.21, 0.4, 0.075], [0.1, -0.26, 0.28, 0.06], [0.18, -0.2, 0.22, 0.05]]);
  return a;
}

function coals(): Carver {
  const a = new Carver(1909, 0.1);
  embers(a, Array.from({ length: 15 }, (_, i): Vec => [-0.2 + (i % 5) * 0.1 + a.random() * 0.03, -0.31 + Math.floor(i / 5) * 0.08, 0.17 + a.random() * 0.03]), 0.05);
  return a;
}

function faces(): Carver {
  const a = new Carver(1910, 0);
  const pale = 0x9fe0c4;
  for (const [x, , up] of TILES) {
    a.at([x, -0.267, up], [0, 0, 0], () => {
      a.quad(0.16, 0.16, [0, 0, 0], 0x27443f, { glow: true });
      const line = (path: readonly (readonly [number, number])[], thick = 0.0026) => a.tube(path.map(([across, high]): Vec => [across, -0.003, high]), thick, pale, 4, { glow: true });
      line([[-0.036, 0.03], [-0.042, 0], [-0.03, -0.04], [0, -0.058], [0.03, -0.04], [0.042, 0], [0.036, 0.03], [0.02, 0.058], [-0.02, 0.058], [-0.036, 0.03]]);
      for (const s of PAIR) {
        a.ring(0.0125, 0.002, [s * 0.017, -0.003, 0.012], pale, 12, 4, [UPRIGHT, 0, 0]);
        line([[s * 0.006, 0.03], [s * 0.026, 0.034]]);
        line([[s * 0.042, 0.004], [s * 0.05, 0.05], [0, 0.076]], 0.0032);
      }
      line([[0, 0.008], [0.005, -0.012], [-0.003, -0.014]]);
      line([[-0.016, -0.032], [0, -0.028], [0.016, -0.032]]);
    });
  }
  return a;
}

export const ROOM_MODELS = { carol_room: room, carol_door: door, carol_sash: sash, carol_street: street, carol_snow: snow, carol_dawn: dawn, carol_hearth: hearth, carol_flame: flame, carol_fire: fire, carol_coals: coals, carol_faces: faces };
