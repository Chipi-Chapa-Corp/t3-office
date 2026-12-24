import { Carver } from "../world/carver.ts";
import { mix } from "../world/sculptor.ts";
import { type BodyPlan, CHROME, DARK, follow, PAINTED, spot } from "../world/vehicles/bodyPlan.ts";
import { Coachwork } from "../world/vehicles/coachwork.ts";
import { RAILS } from "../world/vehicles/design.ts";
import { windscreen } from "../world/vehicles/openTop.ts";
import { carveFarWheels, headlamps, indicators, plate, roundLamp, slats, tailLamps } from "../world/vehicles/trim.ts";
import type { CarvedMotor } from "./carving.ts";
import { bucketSeat, carveDial, carveDoor, carveHelm, column, footwell, gearLever, pedals, rearMirror, sideWall, type Trim, WALL, WALNUT } from "./interior.ts";
import { DIAL_TILT, MODELS } from "./models.ts";

const { wheels, handling, doors, helm, dials, places } = MODELS.spider;
const { front, rear } = doors[0]!;
const LEATHER = 0xa8653a;
const FLOOR = 0.2;
const TRIM: Trim = { floor: FLOOR, hide: LEATHER, seam: 0x7c4526 };
const CARPET = 0x57382a;
const [DOOR_MIDDLE, DOOR_HALF] = [(front + rear) / 2, (front - rear) / 2];
const UP = Math.PI / 2;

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

function cockpit(a: Carver, body: Coachwork): void {
  const half = PLAN.cabin.foot.half - WALL;
  footwell(a, half, COWL, BULKHEAD, TRIM, 0.65, CARPET);
  a.box([half * 2, 0.06, 0.62], spot(BULKHEAD, 0, 0.5), LEATHER, 0.02);
  a.box([0.2, 1.05, 0.2], spot(-0.06, 0, 0.28), LEATHER, 0.06);
  a.mirrored(() => {
    sideWall(a, body, TRIM, COWL, front);
    sideWall(a, body, TRIM, rear, BULKHEAD);
    a.box([0.09, DOOR_HALF * 2, 0.05], spot(DOOR_MIDDLE, handling.halfWidth - 0.075, FLOOR + 0.01), CHROME.color, 0.01, { code: CHROME.code });
  });
  for (const place of places) bucketSeat(a, place, TRIM);
  a.box([half * 2 - 0.02, 0.075, 0.19], spot(0.4, 0, 0.8), WALNUT.color, 0.028, { code: WALNUT.code, turn: [-0.3, 0, 0] });
  a.tube([spot(0.43, -half + 0.03, 0.905), spot(0.455, 0, 0.925), spot(0.43, half - 0.03, 0.905)], 0.035, LEATHER, 7);
  carveDial(a, dials[0], 12);
  carveDial(a, dials[1], 8);
  for (const [i, side] of [-0.02, 0.06].entries()) carveDial(a, { ahead: 0.36, side, up: 0.86 - i * 0.002, tilt: DIAL_TILT, radius: 0.028 }, 4);
  a.box([0.3, 0.02, 0.1], spot(0.362, -0.36, 0.79), WALNUT.color, 0.012, { code: WALNUT.code, turn: [-0.3, 0, 0] });
  a.ball(0.013, spot(0.345, -0.36, 0.815), CHROME.color, 1, { code: CHROME.code });
  gearLever(a, 0.02, 0.37, 0.19);
  a.tube([spot(-0.2, 0.05, 0.38), spot(-0.4, 0.05, 0.47)], 0.014, CHROME.color, 6, { code: CHROME.code });
  a.tube([spot(-0.4, 0.05, 0.47), spot(-0.5, 0.05, 0.51)], 0.02, DARK.color, 6);
  pedals(a, helm, 0.44, FLOOR);
  column(a, helm, [0.42, 0.6]);
  rearMirror(a, spot(0.47, 0, 1.2), [0.17, 0.055]);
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
  body.bonnetSeam([[0.7, 0.8], [0.9, 0.78], [1.1, 0.74], [1.33, 0.68], [1.55, 0.6], [1.63, 0.46], [1.66, 0.3], [1.68, 0]]);
  body.bonnetSeam([[-1, 0.72], [-1.16, 0.71], [-1.31, 0.69], [-1.45, 0.66], [-1.56, 0.56], [-1.62, 0.4], [-1.64, 0.2], [-1.65, 0]]);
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
    return { body, glass, doors: [], helm: carveHelm(helm.radius) };
  }
  cockpit(body, shell);
  return { body, glass, doors: doors.map((door) => carveDoor(shell, door, TRIM, null)), helm: carveHelm(helm.radius) };
}
