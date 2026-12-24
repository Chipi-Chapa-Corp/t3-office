import { Carver } from "../world/carver.ts";
import type { Skin } from "../world/mesh.ts";
import { mix, type Vec } from "../world/sculptor.ts";
import { type BodyPlan, CHROME, DARK, follow, lacquer, PAINTED, RUBBER, spot } from "../world/vehicles/bodyPlan.ts";
import { between, Coachwork } from "../world/vehicles/coachwork.ts";
import { RAILS } from "../world/vehicles/design.ts";
import { windscreen } from "../world/vehicles/openTop.ts";
import { carveFarWheels, headlamps, indicators, plate, roundLamp, SIDES, slats, tailLamps } from "../world/vehicles/trim.ts";
import type { CarvedMotor } from "./carving.ts";
import { DIAL_FROM, DIAL_SWEEP, DIAL_TILT, MODELS } from "./models.ts";

const { wheels, handling, doors, helm, dials, places } = MODELS.spider;
const FLOOR = 0.2;
const LEATHER = 0xa8653a;
const SEAM = 0x7c4526;
const CARPET = 0x57382a;
const WOOD: Skin = lacquer(0x7a4a2b);
const IVORY = 0xf6f0df;
const [DOOR_MIDDLE, DOOR_HALF] = [(doors.front + doors.rear) / 2, (doors.front - doors.rear) / 2];
const UP = Math.PI / 2;
const WALL = 0.055;

const PLAN: Omit<BodyPlan, "arches"> = {
  length: handling.halfLength * 2,
  half: handling.halfWidth,
  nose: { depth: 0.62, square: 2.5 },
  tail: { depth: 0.6, square: 2.5 },
  waist: [[-1.92, 0.86], [-1.1, 1], [-0.1, 0.965], [1.1, 1], [1.92, 0.84]],
  deck: [[-1.92, 0.6], [-1.6, 0.745], [-1.14, 0.83], [-0.8, 0.815], [-0.45, 0.735], [0.05, 0.72], [0.4, 0.8], [0.62, 0.845], [1.2, 0.8], [1.6, 0.69], [1.92, 0.52]],
  sill: [[-1.92, 0.33], [-1.5, 0.23], [1.4, 0.19], [1.92, 0.27]],
  rails: RAILS,
  crown: 0.065,
  skinAt: () => PAINTED,
  cabin: {
    foot: { front: 0.72, rear: -0.98, half: 0.7, halfRear: 0.7, bow: { depth: 0.2, square: 3 }, stern: { depth: 0.12, square: 3 } },
    top: { front: 0.4, rear: -0.9, half: 0.6, halfRear: 0.6, bow: { depth: 0.16, square: 3 }, stern: { depth: 0.1, square: 3 } },
    cant: [[-1, 1.3], [1, 1.3]],
    windscreen: 0.8,
  },
  doorways: { at: [DOOR_MIDDLE], half: DOOR_HALF },
};
const COWL = PLAN.cabin.foot.front - PLAN.cabin.foot.bow.depth;
const BULKHEAD = PLAN.cabin.foot.rear + 0.12;

function sideWall(a: Carver, body: Coachwork, from: number, to: number): void {
  const steps = 5;
  const rim = Array.from({ length: steps + 1 }, (_, i) => body.rimAt(mix(from, to, i / steps)));
  a.sheet([rim, rim.map(([side, y, z]): Vec => [side - WALL, y, z - 0.05]), rim.map(([side, y]): Vec => [side - WALL, y, FLOOR])], [0, rim[2]![1], FLOOR], () => ({ color: LEATHER }), 50);
  a.tube(rim, 0.021, SEAM, 5);
}

function bucketSeat(a: Carver, ahead: number, side: number, hip: number): void {
  const at = (forward: number, up: number) => spot(ahead + forward, side, up);
  a.box([0.5, 0.54, 0.16], at(0.1, hip - 0.1), LEATHER, 0.07, { turn: [0.12, 0, 0] });
  a.box([0.5, 0.15, 0.6], at(-0.235, hip + 0.2), LEATHER, 0.07, { turn: [-0.3, 0, 0] });
  for (const s of SIDES) {
    a.box([0.07, 0.46, 0.13], [side + s * 0.235, -ahead - 0.1, hip - 0.02], LEATHER, 0.032, { turn: [0.12, 0, 0] });
    a.box([0.07, 0.17, 0.46], [side + s * 0.235, -ahead + 0.17, hip + 0.18], LEATHER, 0.032, { turn: [-0.3, 0, 0] });
  }
  for (const k of [-2, -1, 0, 1, 2]) {
    a.tube([at(0.32, hip - 0.012), at(0.1, hip - 0.014), at(-0.09, hip + 0.015)].map(([x, y, z]): Vec => [x + k * 0.068, y, z]), 0.005, SEAM, 3);
    a.tube([0.08, 0.26, 0.44].map((up): Vec => [side + k * 0.068, -ahead + 0.148 + up * 0.31, hip + up]), 0.005, SEAM, 3);
  }
}

function dial(a: Carver, { ahead, side, up, tilt, radius }: (typeof dials)[number], marks: number): void {
  a.at(spot(ahead, side, up), [tilt, 0, 0], () => {
    a.cylinder(radius * 1.14, 0.03, [0, 0, -0.022], CHROME.color, 0.006, 20, { code: CHROME.code });
    a.cylinder(radius, 0.012, [0, 0, 0], IVORY, 0, 20);
    for (let i = 0; i <= marks; i += 1) {
      const angle = DIAL_FROM + (DIAL_SWEEP * i) / marks;
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      const isLong = i % 2 === 0;
      a.box([isLong ? 0.005 : 0.003, isLong ? 0.016 : 0.01, 0.002], [-sin * radius * 0.82, -cos * radius * 0.82, 0.0065], i >= marks - 1 ? 0xc0392b : 0x2a2f3c, 0, { turn: [0, 0, -angle] });
    }
  });
}

function cockpit(a: Carver, body: Coachwork): void {
  const half = PLAN.cabin.foot.half - WALL;
  a.box([half * 2, COWL - BULKHEAD, 0.03], spot((COWL + BULKHEAD) / 2, 0, FLOOR), CARPET);
  a.box([half * 2, 0.05, 0.46], spot(COWL - 0.02, 0, 0.42), CARPET);
  a.box([half * 2, 0.06, 0.62], spot(BULKHEAD, 0, 0.5), LEATHER, 0.02);
  a.box([0.2, 1.05, 0.2], spot(-0.06, 0, 0.28), LEATHER, 0.06);
  a.mirrored(() => {
    sideWall(a, body, COWL, doors.front);
    sideWall(a, body, doors.rear, BULKHEAD);
    a.box([0.09, DOOR_HALF * 2, 0.05], spot(DOOR_MIDDLE, handling.halfWidth - 0.075, FLOOR + 0.01), CHROME.color, 0.01, { code: CHROME.code });
  });
  for (const { ahead, side, hip } of places) bucketSeat(a, ahead, side, hip);
  a.box([half * 2 - 0.02, 0.075, 0.19], spot(0.4, 0, 0.8), WOOD.color, 0.028, { code: WOOD.code, turn: [-0.3, 0, 0] });
  a.tube([spot(0.43, -half + 0.03, 0.905), spot(0.455, 0, 0.925), spot(0.43, half - 0.03, 0.905)], 0.035, LEATHER, 7);
  dial(a, dials[0], 12);
  dial(a, dials[1], 8);
  for (const [i, side] of [-0.02, 0.06].entries()) dial(a, { ahead: 0.36, side, up: 0.86 - i * 0.002, tilt: DIAL_TILT, radius: 0.028 }, 4);
  a.box([0.3, 0.02, 0.1], spot(0.362, -0.36, 0.79), WOOD.color, 0.012, { code: WOOD.code, turn: [-0.3, 0, 0] });
  a.ball(0.013, spot(0.345, -0.36, 0.815), CHROME.color, 1, { code: CHROME.code });
  a.tube([spot(0.02, 0, 0.37), spot(0.05, 0, 0.5), spot(0.02, 0, 0.56)], 0.011, CHROME.color, 6, { code: CHROME.code });
  a.ball(0.03, spot(0.02, 0, 0.575), WOOD.color, 2, { code: WOOD.code });
  a.tube([spot(-0.2, 0.05, 0.38), spot(-0.4, 0.05, 0.47)], 0.014, CHROME.color, 6, { code: CHROME.code });
  a.tube([spot(-0.4, 0.05, 0.47), spot(-0.5, 0.05, 0.51)], 0.02, DARK.color, 6);
  for (const [side, up] of [[0.24, 0.32], [0.35, 0.32], [0.47, 0.29]] as const) {
    a.box([0.07, 0.02, 0.1], spot(0.44, side, up), RUBBER.color, 0.008, { turn: [0.5, 0, 0] });
    a.tube([spot(0.45, side, up), spot(0.52, side, up + 0.06)], 0.009, CHROME.color, 4, { code: CHROME.code });
  }
  a.tube([spot(helm.ahead + 0.02, helm.side, helm.up - 0.008), spot(0.42, helm.side, 0.6)], 0.022, DARK.color, 8);
  a.box([0.17, 0.02, 0.055], spot(0.47, 0, 1.2), DARK.color, 0.012);
  a.tube([spot(0.5, 0, 0.93), spot(0.475, 0, 1.18)], 0.007, CHROME.color, 5, { code: CHROME.code });
}

function dress(body: Coachwork, a: Carver): void {
  headlamps(body, a, 0.52, 0.6, 0.112, 0.03);
  indicators(body, a, "nose", 0.54, 0.41, 0.036);
  tailLamps(body, a, 0.5, 0.58, 0.056);
  indicators(body, a, "tail", 0.5, 0.45, 0.04);
  body.patch("nose", [-0.34, 0.34], [0.33, 0.49], 0.014, DARK, 8);
  slats(body, "nose", 0.32, 0.34, 0.48, 5, CHROME, DARK);
  body.band("nose", 0.27, 0.325, 0.06, 0, CHROME, 0.62);
  body.band("tail", 0.34, 0.4, 0.05, 0.04, CHROME, 0.9);
  plate(body, a, "tail", 0.47, 0.03, 0.36);
  a.mirrored(() => roundLamp(a, body.isFar, "nose", body.face("nose", 0.27, 0.37, 0.075), 0.05, { color: 0xffe9a8 }, CHROME, 0.04));
  body.bonnetSeam([[0.7, 0.8], [1.1, 0.74], [1.55, 0.6], [1.66, 0.3], [1.68, 0]]);
  body.bonnetSeam([[-1, 0.72], [-1.45, 0.66], [-1.62, 0.4], [-1.65, 0]]);
  if (body.isFar) return;
  for (const share of [-0.16, -0.05, 0.05, 0.16]) a.box([0.05, 0.22, 0.014], spot(1.02, share * 1.3, body.deckAt(1.02, share) + 0.004), DARK.color, 0.005);
  body.strip(-1.35, 1.35, (ahead) => mix(follow(PLAN.sill, ahead), follow(PLAN.deck, ahead), 0.09), 0.014, CHROME);
  for (const side of [0.24, 0.31]) a.tube([spot(-1.5, side, 0.24), spot(-1.95, side, 0.25)], 0.026, CHROME.color, 9, { code: CHROME.code });
  a.cylinder(0.05, 0.02, spot(-1.36, -0.34, body.deckAt(-1.36, 0.45) + 0.008), CHROME.color, 0.008, 14, { code: CHROME.code });
  a.mirrored(() => {
    a.tube([spot(0.44, 0.7, 0.84), spot(0.42, 0.78, 0.94)], 0.01, CHROME.color, 5, { code: CHROME.code });
    a.lathe([[0.03, -0.035], [0.06, -0.012], [0.064, 0.01], [0.054, 0.012]], spot(0.415, 0.8, 0.96), CHROME.color, 12, { turn: [-UP, 0, 0], code: CHROME.code, smooth: 60 });
    a.box([0.16, 0.02, 0.05], spot(-0.93, 0.34, 0.97), LEATHER, 0.02);
  });
}

function carveDoor(body: Coachwork, side: 1 | -1): Carver {
  const a = new Carver(61, 0.3);
  const steps = 5;
  const aheads = Array.from({ length: steps + 1 }, (_, i) => mix(doors.front - 0.006, doors.rear + 0.006, i / steps));
  const rails = [0, 0.14, 0.4, 0.64, 0.82, 0.93, 1];
  const flip = ([x, y, z]: Vec): Vec => [x * side, y, z];
  const outer = rails.map((share) => aheads.map((ahead) => flip(body.flank(ahead, mix(follow(PLAN.sill, ahead), follow(PLAN.deck, ahead), share)))));
  const inner = aheads.map((ahead) => {
    const [x, y, z] = body.rimAt(ahead);
    return [flip([x, y, z]), flip([x - WALL, y, z - 0.05]), flip([x - WALL, y, FLOOR + 0.03])] as const;
  });
  const top = outer.at(-1)!;
  const middle: Vec = [side * (handling.halfWidth - 0.08), -DOOR_MIDDLE, 0.5];
  a.sheet(outer, middle, () => PAINTED, 50);
  a.sheet([top, inner.map(([rim]) => rim)], middle, () => PAINTED, 50);
  a.sheet([inner.map(([rim]) => rim), inner.map(([, fold]) => fold), inner.map(([, , foot]) => foot)], middle, () => ({ color: LEATHER }), 50);
  for (const end of [0, steps]) a.sheet([outer.map((row) => row[end]!), outer.map((_, i) => between(inner[end]![2], inner[end]![0], i / (outer.length - 1)))], [0, -DOOR_MIDDLE, 0.5], () => PAINTED);
  a.tube(inner.map(([rim]) => rim), 0.021, SEAM, 5);
  const [x, y, z] = body.flank(doors.rear + 0.13, 0.63, 0.016);
  a.box([0.018, 0.12, 0.02], flip([x, y, z]), CHROME.color, 0.007, { code: CHROME.code });
  const pocket = inner[3]![2];
  a.box([0.03, 0.42, 0.14], [pocket[0] - side * 0.012, -DOOR_MIDDLE, 0.36], SEAM, 0.014);
  a.box([0.03, 0.2, 0.026], [pocket[0] - side * 0.02, -DOOR_MIDDLE - 0.05, 0.6], CHROME.color, 0.01, { code: CHROME.code });
  return a;
}

export function carveSpider(isFar: boolean): CarvedMotor {
  const [body, glass] = [new Carver(59, isFar ? 0 : 0.5), new Carver(60, 0)];
  const arches = [wheels.front, wheels.rear].map(({ at }) => ({ at, radius: wheels.radius + 0.05, up: wheels.radius, skirt: Infinity }));
  const shell = new Coachwork(body, { ...PLAN, arches }, isFar);
  shell.build();
  windscreen(shell, body, glass);
  dress(shell, body);
  if (isFar) {
    body.box([1.2, 1.4, 0.03], spot(-0.2, 0, 0.5), CARPET);
    for (const { ahead, side } of places) body.box([0.5, 0.15, 0.6], spot(ahead - 0.235, side, 0.6), LEATHER);
    carveFarWheels(body, wheels, wheels.width);
    return { body, glass, doors: null };
  }
  cockpit(body, shell);
  return { body, glass, doors: [carveDoor(shell, 1), carveDoor(shell, -1)] };
}
