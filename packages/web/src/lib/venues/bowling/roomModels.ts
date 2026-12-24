import { BALL_RADIUS } from "@t3-office/protocol/bowling";
import { Carver } from "../../world/carver.ts";
import { blend, LAMP_CODES, type Vec } from "../../world/sculptor.ts";
import { HALL } from "./hall.ts";
import { TIMBER, TONE } from "./palette.ts";

const UP = Math.PI / 2;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const WHITE = 0xffffff;
const PAINTED = { paint: true } as const;
const LIT = { glow: true } as const;
export const RETURN = { length: 1.9, width: 0.62, deck: 0.62, lane: 0.125 } as const;
export const SOFA = { width: 2.4, depth: 0.78 } as const;
export const RIB = { reach: HALL.halfWidth, foot: 1.9, crown: HALL.height - 0.1 } as const;
const BOARD_UP = 2.84;
export const BOARD = { width: 2.04, height: 1.1, up: BOARD_UP, rod: HALL.height - BOARD_UP - 0.55 } as const;

function along(count: number, width: number, place: (x: number, i: number) => void): void {
  for (let i = 0; i < count; i += 1) place(((i + 0.5) / count - 0.5) * width, i);
}

function ball(): Carver {
  const a = new Carver(1320, 0.05);
  a.ball(BALL_RADIUS, [0, 0, 0], WHITE, 3, { paint: true, smooth: 80 });
  for (const [x, y] of [[-0.016, 0.028], [0.016, 0.028], [0, -0.034]] as const) {
    const z = Math.sqrt(BALL_RADIUS ** 2 - x * x - y * y);
    a.cylinder(0.0115, 0.002, [x, y, z - 0.0012], 0x15171c, 0, 10, { turn: [-Math.atan2(y, z), Math.atan2(x, z), 0] });
  }
  return a;
}

function ribSpots(): Vec[] {
  const { reach, foot, crown } = RIB;
  return Array.from({ length: 25 }, (_, i): Vec => {
    const angle = Math.PI * (i / 24);
    return [-Math.cos(angle) * (reach - 0.1), 0, foot + Math.sin(angle) ** 0.8 * (crown - foot)];
  });
}

function rib(): Carver {
  const a = new Carver(1321, 0.5);
  const spots = ribSpots();
  const deep = 0.24;
  const slab = (from: Vec, to: Vec, width: number, depth: number, drop: number, color: number, code?: number, aside = 0) => {
    const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
    const length = Math.hypot(dx, dz);
    const lean = Math.atan2(dz, dx);
    a.box([length + 0.02, width, depth], [(from[0] + to[0]) / 2 + Math.sin(lean) * drop, aside, (from[2] + to[2]) / 2 - Math.cos(lean) * drop], color, 0, code === undefined ? { turn: [0, -lean, 0] } : { turn: [0, -lean, 0], code });
  };
  for (let i = 1; i < spots.length; i += 1) {
    slab(spots[i - 1]!, spots[i]!, 0.15, deep, 0, i % 2 ? TIMBER.honey : blend(TIMBER.honey, TIMBER.walnut, 0.12));
    slab(spots[i - 1]!, spots[i]!, 0.05, 0.02, deep / 2 + 0.008, 0xffc06a, LAMP_CODES.parked);
    for (const side of SIDES) slab(spots[i - 1]!, spots[i]!, 0.02, 0.02, deep / 2 + 0.006, 0xffd9a0, LAMP_CODES.brake, side * 0.045);
  }
  for (const side of SIDES) {
    a.box([0.2, 0.17, RIB.foot + 0.06], [side * (RIB.reach - 0.1), 0, RIB.foot / 2 + 0.03], TIMBER.honey, 0.015);
    a.box([0.23, 0.2, 0.16], [side * (RIB.reach - 0.115), 0, 0.08], TONE.ink, 0.01);
    a.box([0.22, 0.19, 0.05], [side * (RIB.reach - 0.11), 0, RIB.foot], TONE.brass, 0.008);
  }
  return a;
}

function ballReturn(): Carver {
  const a = new Carver(1322, 0.35);
  const { length, width, deck, lane } = RETURN;
  a.box([width - 0.1, length - 0.25, deck - 0.14], [0, 0, (deck - 0.14) / 2 + 0.05], TONE.navy, 0.05);
  a.box([width - 0.16, length - 0.32, 0.06], [0, 0, 0.03], TONE.ink);
  a.box([width, length, 0.06], [0, 0, deck - 0.06], TIMBER.honey, 0.028);
  for (const side of SIDES) {
    a.tube([[side * width * 0.46, -length / 2 + 0.05, deck + 0.05], [side * width * 0.46, length / 2 - 0.5, deck + 0.05]], 0.016, TONE.steel, 7);
    a.tube([[side * 0.02, -length / 2 + 0.1, deck + 0.01], [side * 0.02, length / 2 - 0.55, deck + 0.01]], 0.012, TONE.steel, 6);
    a.tube([[side * (lane + 0.09), -length / 2 + 0.1, deck + 0.01], [side * (lane + 0.09), length / 2 - 0.55, deck + 0.01]], 0.012, TONE.steel, 6);
  }
  a.at([0, length / 2 - 0.27, deck - 0.03], [0, 0, 0], () => {
    a.box([width * 0.94, 0.5, 0.3], [0, 0, 0.15], TONE.coral, 0.09);
    a.box([width * 0.72, 0.02, 0.2], [0, -0.247, 0.13], TONE.ink, 0.008);
    a.box([width * 0.5, 0.012, 0.022], [0, -0.252, 0.262], 0xffe2ad, 0, LIT);
  });
  a.at([0, -length / 2 + 0.04, deck - 0.03], [0, 0, 0], () => a.box([width * 0.9, 0.05, 0.1], [0, 0, 0.05], TIMBER.walnut, 0.015));
  a.at([0, -length / 2 - 0.004, 0.3], [UP, 0, 0], () => {
    a.cylinder(0.12, 0.01, [0, 0, 0], TONE.cream, 0, 20);
    a.cylinder(0.085, 0.014, [0, 0, 0], TONE.coral, 0, 20);
  });
  return a;
}

function sofa(): Carver {
  const a = new Carver(1323, 0.5);
  const { width, depth } = SOFA;
  a.box([width, depth - 0.1, 0.16], [0, 0.03, 0.08], TIMBER.walnut, 0.012);
  along(3, width, (x) => {
    a.box([width / 3 - 0.012, depth, 0.24], [x, 0, 0.29], WHITE, 0.05, PAINTED);
    a.box([width / 3 - 0.012, 0.2, 0.46], [x, depth / 2 - 0.1, 0.62], WHITE, 0.06, { ...PAINTED, turn: [-0.12, 0, 0] });
    for (const u of [-0.22, 0, 0.22]) a.ball(0.014, [x + u, depth / 2 - 0.2, 0.66], TONE.brass, 1);
  });
  a.box([width, 0.07, 0.05], [0, depth / 2 - 0.01, 0.87], TIMBER.honey, 0.015);
  return a;
}

function scoreTable(): Carver {
  const a = new Carver(1324, 0.35);
  a.lathe([[0.2, 0], [0.2, 0.025], [0.04, 0.05], [0.035, 0.66], [0.12, 0.7]], [0, 0, 0], TONE.steel, 16, { smooth: 40 });
  a.cylinder(0.42, 0.04, [0, 0, 0.7], TONE.cream, 0.012, 28);
  a.lathe([[0.421, 0.008], [0.424, 0.02], [0.421, 0.032]], [0, 0, 0.7], TONE.brass, 28, { isOpen: true });
  return a;
}

function soda(): Carver {
  const a = new Carver(1325, 0.05);
  a.lathe([[0.026, 0], [0.038, 0.13]], [0, 0, 0], WHITE, 12, { paint: true, isOpen: true });
  a.cylinder(0.034, 0.004, [0, 0, 0.115], 0x5a2f26, 0, 12);
  a.tube([[0.012, 0, 0.02], [0.02, 0, 0.14], [0.05, 0, 0.19]], 0.0045, 0xf6f0e4, 6);
  return a;
}

function scoreboard(): Carver {
  const a = new Carver(1326, 0.1);
  a.box([BOARD.width + 0.12, 0.09, BOARD.height + 0.12], [0, 0.05, 0], TIMBER.walnut, 0.02);
  a.box([BOARD.width + 0.03, 0.02, BOARD.height + 0.03], [0, 0.002, 0], TONE.ink);
  for (const side of SIDES) a.box([0.025, 0.025, BOARD.rod], [side * BOARD.width * 0.36, 0.07, (BOARD.height + BOARD.rod) / 2], TONE.ink);
  return a;
}

function shoeCounter(): Carver {
  const a = new Carver(1327, 0.5);
  const w = 2.3;
  a.box([w, 0.5, 0.9], [0, 0, 0.45], TONE.navy, 0.015);
  along(9, w - 0.06, (x, i) => a.box([(w - 0.06) / 9 - 0.03, 0.03, 0.66], [x, -0.255, 0.48], i % 2 ? TONE.coral : TONE.cream, 0.02));
  a.box([w + 0.1, 0.62, 0.05], [0, -0.02, 0.925], TIMBER.honey, 0.02);
  a.box([w + 0.02, 0.54, 0.08], [0, 0, 0.04], TONE.ink);
  a.box([0.3, 0.26, 0.12], [0.8, 0.04, 1.01], TONE.ink, 0.02);
  a.box([0.24, 0.03, 0.16], [0.8, 0.09, 1.16], TONE.ink, 0.012, { turn: [-0.25, 0, 0] });
  a.box([0.2, 0.008, 0.12], [0.8, 0.071, 1.16], 0xbfe0d8, 0, { turn: [-0.25, 0, 0], glow: true });
  return a;
}

function shoeWall(): Carver {
  const a = new Carver(1328, 0.4);
  const [columns, rows, cell] = [8, 6, 0.3] as const;
  const [w, h] = [columns * cell, rows * 0.235];
  a.box([w + 0.08, 0.02, h + 0.08], [0, 0.16, 0.7 + h / 2], TIMBER.walnut);
  for (let i = 0; i <= columns; i += 1) a.box([0.018, 0.32, h], [(i - columns / 2) * cell, 0, 0.7 + h / 2], TIMBER.honey);
  for (let i = 0; i <= rows; i += 1) a.box([w + 0.05, 0.34, 0.02], [0, 0, 0.7 + i * 0.235], TIMBER.honey, 0.004);
  return a;
}

function shoes(): Carver {
  const a = new Carver(1329, 0.15);
  for (const side of SIDES) {
    a.at([side * 0.052, 0, 0], [0, 0, side * -0.05], () => {
      a.box([0.082, 0.26, 0.018], [0, 0, 0.009], TIMBER.pine, 0.007);
      a.ball(0.05, [0, -0.07, 0.045], WHITE, 2, { paint: true, stretch: [0.78, 1.25, 0.72] });
      a.ball(0.05, [0, 0.055, 0.055], TONE.cream, 2, { stretch: [0.76, 1.3, 0.95] });
      a.box([0.05, 0.075, 0.012], [0, -0.012, 0.09], TONE.coral, 0.004, { turn: [0.5, 0, 0] });
      for (const y of [-0.04, -0.015, 0.01]) a.box([0.056, 0.009, 0.006], [0, y, 0.082 + (y + 0.04) * 0.35], TONE.cream);
    });
  }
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

function neon(seed: number, draw: (tube: (path: readonly (readonly [number, number])[], color: number, isClosed?: boolean) => void) => void): () => Carver {
  return () => {
    const a = new Carver(seed, 0.1);
    const disc = Array.from({ length: 60 }, (_, i) => [Math.cos((i / 60) * TAU) * 0.44, Math.sin((i / 60) * TAU) * 0.44] as const);
    a.cylinder(0.5, 0.035, [0, 0, 0], TONE.night, 0.01, 60, { turn: [UP, 0, 0] });
    const tube = (path: readonly (readonly [number, number])[], color: number, isClosed = false) => a.tube(path.map(([x, z]): Vec => [x, -0.06, z]), 0.011, color, 6, { glow: true, isClosed });
    tube(disc, 0x58d0d8, true);
    draw(tube);
    return a;
  };
}

const neonPin = neon(1339, (tube) => {
  const side = [[0.05, -0.3], [0.1, -0.16], [0.11, -0.05], [0.07, 0.07], [0.042, 0.15], [0.055, 0.22], [0.045, 0.27], [0, 0.295]] as const;
  tube([...side, ...side.slice(0, -1).toReversed().map(([x, z]) => [-x, z] as const)], 0xffe9c8, true);
  for (const z of [0.12, 0.16]) tube([[-0.045, z], [0.045, z]], 0xff6a4d);
});

const neonStar = neon(1340, (tube) => {
  tube(Array.from({ length: 10 }, (_, i) => {
    const [angle, radius] = [(i / 10) * TAU + UP, i % 2 ? 0.13 : 0.31];
    return [Math.cos(angle) * radius, Math.sin(angle) * radius] as const;
  }), 0xffb83d, true);
  tube(Array.from({ length: 24 }, (_, i) => [Math.cos((i / 24) * TAU) * 0.055, Math.sin((i / 24) * TAU) * 0.055] as const), 0xff6a4d, true);
});

function pennants(): Carver {
  const a = new Carver(1341, 0);
  const sag = (x: number) => 0.16 * (x / 0.9) ** 2 - 0.16;
  a.tube(Array.from({ length: 13 }, (_, i): Vec => [(i / 6 - 1) * 0.9, -0.012, sag((i / 6 - 1) * 0.9)]), 0.005, TONE.cream, 5);
  along(6, 1.74, (x, i) => {
    const color = [TONE.coral, TONE.mustard, TONE.cream, TONE.navy][i % 4]!;
    a.at([x, -0.008, sag(x)], [UP, 0, 0], () => a.plate([[-0.115, 0], [0, -0.32], [0.115, 0]], 0.006, [0, 0, 0], color));
    a.box([0.16, 0.004, 0.022], [x, -0.017, sag(x) - 0.05], i % 4 === 2 ? TONE.coral : TONE.cream);
  });
  return a;
}

function photo(seed: number, year: string, draw: (a: Carver) => void): () => Carver {
  return () => {
    const a = new Carver(seed, 0.1);
    a.box([0.5, 0.03, 0.4], [0, -0.015, 0], TIMBER.dark, 0.008);
    a.box([0.44, 0.006, 0.34], [0, -0.031, 0], TONE.cream);
    a.box([0.38, 0.006, 0.23], [0, -0.034, 0.03], 0xb99a70);
    a.box([0.38, 0.006, 0.06], [0, -0.0355, -0.055], 0x8b6d49);
    draw(a);
    a.write(year, 0.036, [0, -0.036, -0.122], TIMBER.dark, [0, 0, 0], 0.0028);
    return a;
  };
}

function bowler(a: Carver, x: number, z: number, shirt: number, size = 1): void {
  a.box([0.05 * size, 0.006, 0.075 * size], [x, -0.039, z], shirt, 0.002);
  a.ball(0.019 * size, [x, -0.04, z + 0.057 * size], 0x4d3a28, 1, { stretch: [1, 0.3, 1] });
  a.ball(0.0165 * size, [x, -0.043, z + 0.053 * size], 0xe6c79c, 1, { stretch: [1, 0.3, 1] });
}

const leaguePhoto = photo(1342, "LEAGUE 1962", (a) => {
  along(5, 0.33, (x, i) => bowler(a, x, 0.03, i % 2 ? 0x6d5339 : 0xf0dfbd));
  along(4, 0.27, (x, i) => bowler(a, x, -0.035, i % 2 ? 0xf0dfbd : 0x6d5339));
});

const championPhoto = photo(1343, "300", (a) => {
  bowler(a, -0.06, 0, 0xf0dfbd, 1.7);
  a.lathe([[0.012, 0], [0.006, 0.02], [0.03, 0.05], [0.034, 0.085]], [0.07, -0.042, -0.03], TONE.brass, 10, { smooth: 60, stretch: [1, 0.3, 1] });
  for (const x of [0.13, 0.155]) a.lathe([[0.007, 0], [0.012, 0.018], [0.006, 0.05], [0.008, 0.066], [0.001, 0.075]], [x, -0.042, -0.03], TONE.pin, 8, { smooth: 60, stretch: [1, 0.3, 1] });
});

function pennants(): Carver {
  const a = new Carver(1341, 0);
  const sag = (x: number) => 0.16 * (x / 0.9) ** 2 - 0.16;
  a.tube(Array.from({ length: 13 }, (_, i): Vec => [(i / 6 - 1) * 0.9, -0.012, sag((i / 6 - 1) * 0.9)]), 0.005, TONE.cream, 5);
  along(6, 1.74, (x, i) => {
    const color = [TONE.coral, TONE.mustard, TONE.cream, TONE.navy][i % 4]!;
    a.at([x, -0.008, sag(x)], [UP, 0, 0], () => a.plate([[-0.115, 0], [0, -0.32], [0.115, 0]], 0.006, [0, 0, 0], color));
    a.box([0.16, 0.004, 0.022], [x, -0.017, sag(x) - 0.05], i % 4 === 2 ? TONE.coral : TONE.cream);
  });
  return a;
}

function photo(seed: number, year: string, draw: (a: Carver) => void): () => Carver {
  return () => {
    const a = new Carver(seed, 0.1);
    a.box([0.5, 0.03, 0.4], [0, -0.015, 0], TIMBER.dark, 0.008);
    a.box([0.44, 0.006, 0.34], [0, -0.031, 0], TONE.cream);
    a.box([0.38, 0.006, 0.23], [0, -0.034, 0.03], 0xb99a70);
    a.box([0.38, 0.006, 0.06], [0, -0.0355, -0.055], 0x8b6d49);
    draw(a);
    a.write(year, 0.036, [0, -0.036, -0.122], TIMBER.dark, [0, 0, 0], 0.0028);
    return a;
  };
}

function bowler(a: Carver, x: number, z: number, shirt: number, size = 1): void {
  a.box([0.05 * size, 0.006, 0.075 * size], [x, -0.039, z], shirt, 0.002);
  a.ball(0.019 * size, [x, -0.04, z + 0.057 * size], 0x4d3a28, 1, { stretch: [1, 0.3, 1] });
  a.ball(0.0165 * size, [x, -0.043, z + 0.053 * size], 0xe6c79c, 1, { stretch: [1, 0.3, 1] });
}

const leaguePhoto = photo(1342, "LEAGUE 1962", (a) => {
  along(5, 0.33, (x, i) => bowler(a, x, 0.03, i % 2 ? 0x6d5339 : 0xf0dfbd));
  along(4, 0.27, (x, i) => bowler(a, x, -0.035, i % 2 ? 0xf0dfbd : 0x6d5339));
});

const championPhoto = photo(1343, "300", (a) => {
  bowler(a, -0.06, 0, 0xf0dfbd, 1.7);
  a.lathe([[0.012, 0], [0.006, 0.02], [0.03, 0.05], [0.034, 0.085]], [0.07, -0.042, -0.03], TONE.brass, 10, { smooth: 60, stretch: [1, 0.3, 1] });
  for (const x of [0.13, 0.155]) a.lathe([[0.007, 0], [0.012, 0.018], [0.006, 0.05], [0.008, 0.066], [0.001, 0.075]], [x, -0.042, -0.03], TONE.pin, 8, { smooth: 60, stretch: [1, 0.3, 1] });
});

function clock(): Carver {
  const a = new Carver(1338, 0.1);
  const facing = { turn: [UP, 0, 0] } as const;
  a.cylinder(0.26, 0.05, [0, 0, 0], TIMBER.walnut, 0.012, 28, facing);
  a.cylinder(0.225, 0.008, [0, -0.05, 0], TONE.cream, 0, 28, facing);
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * TAU;
    a.box([0.012, 0.006, i % 3 ? 0.02 : 0.045], [Math.sin(angle) * 0.19, -0.061, Math.cos(angle) * 0.19], TONE.ink, 0, { turn: [0, angle, 0] });
  }
  a.box([0.012, 0.006, 0.13], [0.03, -0.066, 0.05], TONE.ink, 0, { turn: [0, 0.6, 0] });
  a.box([0.009, 0.006, 0.17], [-0.06, -0.07, 0.04], TONE.coral, 0, { turn: [0, -0.95, 0] });
  return a;
}

export const ROOM_MODELS = { ball, rib, ball_return: ballReturn, sofa, score_table: scoreTable, soda, scoreboard, shoe_counter: shoeCounter, shoe_wall: shoeWall, shoes, railing, soda_bar: sodaBar, pendant, pin_sweep: pinSweep, pin_table: pinTable, trophies, stairs, clock, pennants, league_photo: leaguePhoto, champion_photo: championPhoto, neon_pin: neonPin, neon_star: neonStar } as const;
