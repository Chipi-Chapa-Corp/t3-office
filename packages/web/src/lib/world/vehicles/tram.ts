import { Carver } from "../carver.ts";
import type { Vec } from "../sculptor.ts";
import { Greenhouse } from "./cabin.ts";
import { TRAM_CREWS, TRAM_SECTION } from "./catalog.ts";
import { type BodyPlan, type Cabin, CHROME, CREAM, DARK, lacquer, spot } from "./bodyPlan.ts";
import { Coachwork, PASSAGE } from "./coachwork.ts";
import { carveDriver, carveHead, TOWNSPEOPLE } from "./people.ts";
import { BENCH_HEIGHT, BENCH_SIDE, BENCHES, PASSENGERS, POLES, TRAM_FLOOR } from "./tramPlaces.ts";
import { carveFarWheels, LENS, roundLamp, SIDES, STOP, TURN } from "./trim.ts";
import type { CarvedCar } from "./cars.ts";

const LIVERY = lacquer(0xe0703a);
const BELT = 1.42;
const HALF = TRAM_SECTION.length / 2;
const OAK = 0xc98f55;
const BELLOWS = { half: 0.84, low: 0.64, high: 2.56 } as const;

const DOORS = { at: TRAM_SECTION.doors, half: 0.41 } as const;

const PLAN: BodyPlan & { readonly cabin: Cabin } = {
  length: TRAM_SECTION.length,
  half: TRAM_SECTION.halfWidth,
  nose: { depth: 0.75, square: 2.7 },
  tail: { depth: 0.05, square: 8 },
  waist: [[-HALF, 1], [1.4, 1], [HALF, 0.93]],
  deck: [[-HALF, BELT], [HALF, BELT]],
  sill: [[-HALF, 0.36], [HALF, 0.36]],
  rails: [
    { at: 0, side: 0.05, front: 0.14, rear: 0 },
    { at: 0.1, side: 0.01, front: 0.05, rear: 0 },
    { at: 0.3, side: 0, front: 0.01, rear: 0 },
    { at: 0.72, side: 0, front: 0.01, rear: 0 },
    { at: 0.86, side: 0.004, front: 0.02, rear: 0 },
    { at: 1, side: 0.012, front: 0.035, rear: 0 },
  ],
  crown: 0,
  arches: [],
  skinAt: (rail) => (rail < 0.7 ? LIVERY : CREAM),
  cabin: {
    foot: { front: HALF - 0.035, rear: -HALF, half: 1.09, halfRear: 1.09, bow: { depth: 0.72, square: 2.7 }, stern: { depth: 0.05, square: 8 } },
    top: { front: HALF - 0.42, rear: -HALF, half: 1.02, halfRear: 1.02, bow: { depth: 0.55, square: 2.7 }, stern: { depth: 0.05, square: 8 } },
    cant: [[-HALF, 2.6], [HALF, 2.58]],
    crown: 0.3,
    bulge: 0.015,
    sash: [0.06, 0.78],
    windscreen: 0.62,
    backlight: PASSAGE,
    windows: [[0.02, 0.115], [0.145, 0.275], [0.32, 0.455], [0.49, 0.625], [0.66, 0.79], [0.825, 0.975]],
    roof: LIVERY,
    pillars: CREAM,
    isLit: true,
  },
};

const SEAT_UP = TRAM_FLOOR + BENCH_HEIGHT;

function furnish(a: Carver): void {
  a.box([2.06, TRAM_SECTION.length - 0.5, 0.05], spot(-0.15, 0, TRAM_FLOOR), 0x7d6a58);
  a.mirrored(() => {
    for (const { ahead, faces } of BENCHES) {
      a.box([0.56, 0.44, 0.06], spot(ahead, BENCH_SIDE, SEAT_UP), OAK, 0.02);
      a.box([0.56, 0.05, 0.5], spot(ahead - 0.26 * faces, BENCH_SIDE, SEAT_UP + 0.3), OAK, 0.02, { turn: [-0.14 * faces, 0, 0] });
      a.box([0.06, 0.3, 0.4], spot(ahead, BENCH_SIDE, TRAM_FLOOR + 0.22), 0x39435e);
    }
    for (const ahead of DOORS.at) {
      a.box([0.34, DOORS.half * 2 - 0.02, 0.05], spot(ahead, 0.9, 0.48), 0x8d98a8);
      a.box([0.02, DOORS.half * 2 - 0.02, 0.2], spot(ahead, 0.74, 0.55), 0x39435e);
    }
    a.tube([spot(1.2, 0.42, 2.5), spot(-2.9, 0.42, 2.5)], 0.018, CHROME.color, 4, { code: CHROME.code });
    for (const ahead of POLES.ahead) a.tube([spot(ahead, POLES.side, TRAM_FLOOR), spot(ahead, POLES.side, 2.5)], 0.018, CREAM.color, 4, { code: CREAM.code });
  });
  for (const ahead of [0.6, -0.8, -2.2]) a.box([0.16, 0.9, 0.03], spot(ahead, 0, 2.66), 0xffe9c0, 0.01, { glow: true });
  a.box([1.7, 0.05, 1.5], spot(1.68, 0, TRAM_FLOOR + 0.75), OAK, 0.01);
  a.box([1.3, 0.36, 0.62], spot(HALF - 0.62, 0, TRAM_FLOOR + 0.4), 0x4d5a78, 0.05);
  a.cylinder(0.05, 0.05, spot(HALF - 0.66, 0.3, TRAM_FLOOR + 0.71), CHROME.color, 0.01, 10, { code: CHROME.code });
  a.box([0.24, 0.035, 0.03], spot(HALF - 0.66, 0.3, TRAM_FLOOR + 0.78), DARK.color, 0.01);
  a.box([0.42, 0.4, 0.08], spot(2.02, 0, TRAM_FLOOR + 0.42), DARK.color, 0.03);
}

export function carveTramCrews(): (readonly [string, Carver])[] {
  return TRAM_CREWS.map((name) => {
    const a = new Carver(38, 0);
    for (const { bench, side, who } of PASSENGERS[name]) {
      const { ahead, faces } = BENCHES[bench]!;
      const person = TOWNSPEOPLE[who];
      a.at(spot(ahead - 0.06 * faces, side * BENCH_SIDE, SEAT_UP), [0, 0, faces > 0 ? 0 : Math.PI], () => {
        a.lathe([[0.15, 0.02], [0.17, 0.14], [0.19, 0.42], [0.15, 0.52], [0.05, 0.57]], [0, 0, 0], person.top, 9, { stretch: [1.05, 0.72, 1], smooth: 70 });
        carveHead(a, [0, 0, 0.73], person);
      });
    }
    if (name === "tram#front") carveDriver(a, TOWNSPEOPLE.cabbie, [2, 0, TRAM_FLOOR + 0.52], [2.45, TRAM_FLOOR + 0.82]);
    return [name, a];
  });
}

function dressFace(body: Coachwork, a: Carver): void {
  roundLamp(a, body.isFar, "nose", body.face("nose", 0, 1, 0.03), 0.13, LENS, CHROME, 0.08);
  a.mirrored(() => {
    roundLamp(a, body.isFar, "nose", body.face("nose", 0.72, 0.8, 0.02), 0.065, STOP, CHROME, 0.05);
    roundLamp(a, body.isFar, "nose", body.face("nose", 0.72, 0.98, 0.02), 0.05, TURN, CHROME, 0.05);
  });
  body.band("nose", 0.4, 0.5, 0.07, 0.12, DARK);
  if (!body.isFar) for (const up of [0.58, 0.65, 0.72]) body.band("nose", up - 0.014, up + 0.014, 0.014, 0, CREAM);
  a.at(spot(HALF - 0.36, 0, 2.52), [0.32, 0, 0], () => {
    a.box([1.24, 0.12, 0.3], [0, 0, 0], DARK.color, 0.04);
    a.box([1.1, 0.02, 0.2], [0, -0.062, 0], 0x2a2f3a);
    if (!body.isFar) a.write("SEASIDE", 0.14, [0, -0.08, 0], 0xffc860, [0, 0, 0], 0.012, { glow: true });
  });
  a.box([0.05, 0.05, 0.94], spot(HALF - 0.21, 0, 1.94), CREAM.color, 0.02, { turn: [-0.35, 0, 0], code: CREAM.code });
}

function dressRoof(a: Carver, isFar: boolean): void {
  a.box([1.1, 1.5, 0.16], spot(-1.7, 0, 2.93), 0x4d5a78, 0.05);
  a.box([0.8, 0.9, 0.12], spot(1.3, 0, 2.93), 0x4d5a78, 0.05);
  const joint: Vec = spot(-0.15, 0, 3.5);
  for (const s of SIDES) {
    a.tube([spot(-0.95, s * 0.4, 2.98), spot(-0.15, s * 0.3, 3.5), spot(-0.8, s * 0.42, 4.05)], 0.022, DARK.color, isFar ? 3 : 5);
    if (!isFar) a.cylinder(0.045, 0.1, spot(-0.95, s * 0.4, 2.88), 0x9b5d3c, 0.01, 8);
  }
  a.tube([[-0.3, joint[1], joint[2]], [0.3, joint[1], joint[2]]], 0.02, DARK.color, 4);
  a.tube([spot(-0.8, -0.75, 3.98), spot(-0.8, -0.5, 4.06), spot(-0.8, 0.5, 4.06), spot(-0.8, 0.75, 3.98)], 0.026, DARK.color, 5);
}

function carveBellows(a: Carver): void {
  const middle = -HALF - 0.1;
  a.mirrored(() => a.box([0.04, 0.36, 1.9], spot(middle, BELLOWS.half, 1.6), 0x39435e));
  a.box([BELLOWS.half * 2, 0.36, 0.04], spot(middle, 0, BELLOWS.high), 0x39435e);
  a.box([BELLOWS.half * 2, 0.4, 0.05], spot(middle, 0, TRAM_FLOOR), 0x7d6a58);
  for (let i = 0; i < 4; i += 1) {
    const ahead = -HALF - 0.02 - i * 0.075;
    const ring = [[1, BELLOWS.low], [1, BELLOWS.high], [-1, BELLOWS.high], [-1, BELLOWS.low]].map(([side, up]) => spot(ahead, side! * (BELLOWS.half + 0.02), up!));
    a.tube(ring, 0.03, 0x2b344c, 4, { isClosed: true });
  }
}

export function carveTramSection(isFar: boolean): CarvedCar {
  const [body, glass] = [new Carver(35, isFar ? 0 : 0.7), new Carver(36, 0)];
  const shell = new Coachwork(body, { ...PLAN, doorways: DOORS, isCoupled: true }, isFar);
  shell.build();
  new Greenhouse(body, glass, shell, PLAN.cabin).build();
  dressFace(shell, body);
  dressRoof(body, isFar);
  body.box([1.5, 1.9, 0.3], spot(-0.9, 0, 0.42), DARK.color, 0.04);
  if (isFar) {
    body.box([1.7, 0.36, 1.9], spot(-HALF - 0.1, 0, 1.6), 0x39435e, 0.02);
    carveFarWheels(body, TRAM_SECTION.wheels, 0.1);
    return { body, glass };
  }
  carveBellows(body);
  const [fore, aft] = DOORS.at;
  for (const [from, to] of [[-HALF + 0.02, aft - DOORS.half], [aft + DOORS.half, fore - DOORS.half], [fore + DOORS.half, HALF - 0.75]] as const) shell.strip(from, to, () => 1.11, 0.016, CHROME);
  furnish(body);
  body.mirrored(() => {
    body.tube([spot(2.5, 1.02, 2.2), spot(2.62, 1.26, 2.24), spot(2.62, 1.26, 1.9)], 0.016, DARK.color, 5);
    body.box([0.13, 0.05, 0.34], spot(2.62, 1.27, 1.9), DARK.color, 0.02);
  });
  return { body, glass };
}

export function carveTramDoor(): Carver {
  const leaf = new Carver(37, 0.1);
  new Greenhouse(leaf, leaf, new Coachwork(leaf, PLAN, false), PLAN.cabin).leaf(DOORS.half / 2, 0.4, 0.03);
  leaf.box([0.018, 0.03, 0.5], spot(DOORS.half / 2 - 0.06, -TRAM_SECTION.halfWidth - 0.045, 1.3), CHROME.color, 0.006, { code: CHROME.code });
  return leaf;
}
