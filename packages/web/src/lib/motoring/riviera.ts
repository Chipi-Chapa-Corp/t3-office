import { Carver } from "../world/carver.ts";
import { mix, type Vec } from "../world/sculptor.ts";
import { type BodyPlan, CHROME, CREAM, DARK, PAINTED, spot } from "../world/vehicles/bodyPlan.ts";
import { Coachwork } from "../world/vehicles/coachwork.ts";
import { RAILS } from "../world/vehicles/design.ts";
import { windscreen } from "../world/vehicles/openTop.ts";
import { carveFarWheels, headlamps, indicators, mirrors, plate, SIDES, tailLamps } from "../world/vehicles/trim.ts";
import type { CarvedMotor } from "./carving.ts";
import { bench, bucketSeat, carveDial, carveHelm, column, fascia, footwell, gearLever, pedals, sideWall, type Trim, WALL } from "./interior.ts";
import { MODELS } from "./models.ts";

const { wheels, handling, helm, dials, places } = MODELS.riviera;
const TRIM: Trim = { floor: 0.21, hide: 0xd9b27a, seam: 0x9d7040 };
const MATTING = 0xc9b48a;
const DOORWAY = { at: 0.09, half: 0.31 } as const;
const CANOPY = { front: 0.74, rear: -1.24, half: 0.66, up: 1.72, crown: 0.075, stripes: 9, drop: 0.1 } as const;
const STRIPE = 0xf08a7c;
const CLOTH = 0xf8f1e0;

const PLAN: Omit<BodyPlan, "arches"> = {
  length: handling.halfLength * 2,
  half: handling.halfWidth,
  nose: { depth: 0.46, square: 2.5 },
  tail: { depth: 0.44, square: 2.8 },
  waist: [[-1.5, 0.94], [-0.6, 1], [0.5, 1], [1.5, 0.9]],
  deck: [[-1.5, 0.64], [-1.25, 0.74], [-0.9, 0.78], [-0.3, 0.74], [0.45, 0.78], [0.95, 0.77], [1.25, 0.69], [1.5, 0.56]],
  sill: [[-1.5, 0.28], [-1.1, 0.21], [1, 0.19], [1.5, 0.25]],
  rails: RAILS,
  crown: 0.055,
  skinAt: () => PAINTED,
  cabin: {
    foot: { front: 0.94, rear: -1.24, half: 0.6, halfRear: 0.58, bow: { depth: 0.15, square: 3.2 }, stern: { depth: 0.12, square: 2.8 } },
    top: { front: 0.72, rear: -1.1, half: 0.54, halfRear: 0.5, bow: { depth: 0.12, square: 3 }, stern: { depth: 0.1, square: 2.7 } },
    cant: [[-1.1, 1.44], [0.8, 1.44]],
    windscreen: 0.7,
  },
  doorways: { at: [DOORWAY.at], half: DOORWAY.half },
};
const COWL = PLAN.cabin.foot.front - PLAN.cabin.foot.bow.depth;
const BULKHEAD = PLAN.cabin.foot.rear + PLAN.cabin.foot.stern.depth;

function canopy(a: Carver, isFar: boolean): void {
  const { front, rear, half, up, crown, stripes, drop } = CANOPY;
  const columns = stripes * 2;
  const arc = (ahead: number, column: number, lift = 0): Vec => {
    const across = column / columns - 0.5;
    const along = (ahead - (front + rear) / 2) / ((front - rear) / 2);
    return spot(ahead, across * half * 2, up + crown * (1 - 4 * across * across) - 0.03 * along * along + lift);
  };
  const aheads = [front, mix(front, rear, 0.33), mix(front, rear, 0.67), rear];
  const striped = (column: number) => ({ color: Math.floor(column / 2) % 2 === 0 ? STRIPE : CLOTH });
  a.sheet(aheads.map((ahead) => Array.from({ length: columns + 1 }, (_, i) => arc(ahead, i))), spot(-0.25, 0, 1), (_, column) => striped(column), 60);
  if (!isFar) {
    const scallop = (i: number, per: number) => drop * (0.55 + 0.45 * Math.abs(Math.sin((i / per) * Math.PI)));
    for (const ahead of [front, rear]) {
      const edge = Array.from({ length: columns * 2 + 1 }, (_, i) => arc(ahead, i / 2));
      a.sheet([edge, edge.map(([x, y, z], i): Vec => [x, y, z - scallop(i, 4)])], spot(-0.25, 0, up), (_, column) => striped(column / 2), 20);
    }
    a.mirrored(() => {
      const steps = 48;
      const edge = Array.from({ length: steps + 1 }, (_, i) => arc(mix(front, rear, i / steps), columns));
      a.sheet([edge, edge.map(([x, y, z], i): Vec => [x, y, z - scallop(i, 4)])], spot(-0.25, 0, up), (_, column) => ({ color: Math.floor(column / 4) % 2 === 0 ? STRIPE : CLOTH }), 20);
    });
  }
  a.mirrored(() => {
    a.tube([spot(0.76, 0.57, 0.8), spot(0.7, 0.58, 1.1), spot(front - 0.06, half - 0.03, up)], 0.016, CHROME.color, 6, { code: CHROME.code });
    a.tube([spot(-1.2, 0.55, 0.74), spot(-1.21, half - 0.05, 1.2), spot(rear + 0.05, half - 0.03, up)], 0.016, CHROME.color, 6, { code: CHROME.code });
    a.tube([spot(front - 0.06, half - 0.02, up - 0.005), spot(rear + 0.05, half - 0.02, up - 0.005)], 0.014, CHROME.color, 5, { code: CHROME.code });
  });
}

function cockpit(a: Carver, body: Coachwork): void {
  const half = PLAN.cabin.foot.half - WALL + 0.02;
  footwell(a, half, COWL, BULKHEAD, TRIM, 0.7, MATTING);
  a.mirrored(() => {
    sideWall(a, body, TRIM, COWL, DOORWAY.at + DOORWAY.half);
    sideWall(a, body, TRIM, DOORWAY.at - DOORWAY.half, BULKHEAD);
    a.box([0.1, DOORWAY.half * 2, 0.04], spot(DOORWAY.at, handling.halfWidth - 0.08, TRIM.floor + 0.012), CHROME.color, 0.01, { code: CHROME.code });
  });
  bucketSeat(a, places[0]!, TRIM);
  bucketSeat(a, places[1]!, TRIM);
  bench(a, places[2]!, TRIM);
  a.box([half * 2, 0.4, 0.2], spot(-0.86, 0, 0.31), TRIM.hide, 0.03);
  fascia(a, dials[0], half + 0.02, 0.17, PAINTED, TRIM.hide);
  carveDial(a, dials[0], 10);
  carveDial(a, dials[1], 4);
  a.box([0.26, 0.04, 0.02], spot(dials[0].ahead + 0.02, -0.28, dials[0].up - 0.01), CHROME.color, 0.008, { code: CHROME.code });
  gearLever(a, 0.34, TRIM.floor, 0.32);
  pedals(a, helm, 0.72, TRIM.floor);
  column(a, helm, [0.72, 0.62]);
  a.box([0.15, 0.02, 0.05], spot(0.7, 0, 1.36), DARK.color, 0.012);
  a.box([0.42, 0.26, 0.2], spot(-1.2, 0.18, 0.86), TRIM.hide, 0.04);
  a.box([0.43, 0.27, 0.03], spot(-1.2, 0.18, 0.95), TRIM.seam, 0.01);
  a.cylinder(0.1, 0.44, spot(-1.18, -0.48, 0.86), 0x57a39a, 0.03, 12, { turn: [0, Math.PI / 2, 0] });
}

function dress(body: Coachwork, a: Carver): void {
  headlamps(body, a, 0.45, 0.58, 0.096, 0.02);
  indicators(body, a, "nose", 0.45, 0.43, 0.034);
  tailLamps(body, a, 0.47, 0.54, 0.045);
  indicators(body, a, "tail", 0.47, 0.42, 0.034);
  body.band("nose", 0.29, 0.355, 0.055, 0, CHROME, 0.78);
  body.band("tail", 0.31, 0.375, 0.055, 0, CHROME, 0.8);
  plate(body, a, "tail", 0.46, 0.03, 0.34);
  if (body.isFar) return;
  for (const s of SIDES) a.box([0.2, 0.014, 0.016], body.face("nose", s * 0.14, 0.52, 0.012), CHROME.color, 0.004, { code: CHROME.code, turn: [0, s * 0.16, s * 0.12] });
  a.ball(0.045, body.face("nose", 0, 0.525, 0.008), 0xb8402f, 1, { stretch: [1, 0.4, 1], code: CREAM.code });
  body.bonnetSeam([[0.96, 0.74], [1.2, 0.66], [1.27, 0.4], [1.28, 0]]);
  body.strip(-1.1, 1.12, () => 0.235, 0.014, CHROME);
  mirrors(body, a, spot(0.78, 0.62, 0.8), [0.14, 0, 0.12], true);
}

export function carveRiviera(isFar: boolean): CarvedMotor {
  const [body, glass] = [new Carver(71, isFar ? 0 : 0.5), new Carver(72, 0)];
  const arches = [wheels.front, wheels.rear].map(({ at }) => ({ at, radius: wheels.radius + 0.045, up: wheels.radius, skirt: Infinity }));
  const shell = new Coachwork(body, { ...PLAN, arches }, isFar);
  shell.build();
  windscreen(shell, body, glass);
  dress(shell, body);
  canopy(body, isFar);
  if (isFar) {
    body.box([1.1, 1.8, 0.03], spot(-0.2, 0, 0.55), MATTING);
    for (const { ahead, side } of places) body.box([0.46, 0.15, 0.6], spot(ahead - 0.235, side, 0.68), TRIM.hide);
    carveFarWheels(body, wheels, wheels.width);
  } else cockpit(body, shell);
  return { body, glass, doors: [], helm: carveHelm(helm.radius) };
}
