import { Carver } from "../world/carver.ts";
import type { Skin } from "../world/mesh.ts";
import type { Vec } from "../world/sculptor.ts";
import { type BodyPlan, type Cabin, CHROME, CREAM, DARK, lacquer, PAINTED, spot } from "../world/vehicles/bodyPlan.ts";
import { Greenhouse } from "../world/vehicles/cabin.ts";
import { Coachwork } from "../world/vehicles/coachwork.ts";
import { SLAB } from "../world/vehicles/design.ts";
import { carveFarWheels, headlamps, indicators, mirrors, plate, SIDES, slats, tailPanels, wipers } from "../world/vehicles/trim.ts";
import type { CarvedMotor } from "./carving.ts";
import { bench, carveDial, carveDoor, carveHelm, column, fascia, footwell, gearLever, pedals, sideWall, type Trim, WALL } from "./interior.ts";
import { MODELS } from "./models.ts";

const { wheels, handling, doors, helm, dials, places } = MODELS.pickup;
const [DOOR] = doors;
const TRIM: Trim = { floor: 0.5, hide: 0x6b7f6a, seam: 0x3f4d42 };
const CARPET = 0x39435e;
const PLANK: Skin = lacquer(0xb98a56);
const STRAW = 0xdcb85c;
const STUBBLE = 0xefd68c;
const TWINE = 0xb8402f;
const BELT = 1.2;
const BED = { floor: 0.76, front: 0.4, rear: -2.2, half: 0.83, side: 0.36 } as const;
const BALE = { long: 0.78, deep: 0.5, tall: 0.36 } as const;

const CABIN: Cabin = {
  foot: { front: 2.2, rear: 0.5, half: 0.835, halfRear: 0.835, bow: { depth: 0.3, square: 3.4 }, stern: { depth: 0.08, square: 6 } },
  top: { front: 1.88, rear: 0.54, half: 0.76, halfRear: 0.77, bow: { depth: 0.24, square: 3.4 }, stern: { depth: 0.08, square: 6 } },
  cant: [[0.5, 2.07], [1.2, 2.09], [1.9, 2.05]],
  crown: 0.07,
  bulge: 0.015,
  sash: [0.06, 0.9],
  windscreen: 0.72,
  backlight: 0.6,
  windows: [[0.03, 0.45], [0.5, 0.955]],
  roof: CREAM,
  pillars: CREAM,
  isLit: false,
};

const PLAN: Omit<BodyPlan, "arches"> = {
  length: handling.halfLength * 2,
  half: handling.halfWidth,
  nose: { depth: 0.34, square: 3.2 },
  tail: { depth: 0.1, square: 6 },
  waist: [[-2.25, 1], [1, 1], [2.25, 0.96]],
  deck: [[-2.25, BED.floor], [0.4, BED.floor], [0.56, BELT], [2.25, BELT]],
  sill: [[-2.25, 0.4], [-1.7, 0.36], [1.7, 0.33], [2.25, 0.36]],
  rails: SLAB.map((rail) => ({ ...rail, front: rail.at > 0.8 ? 0.02 : rail.front, rear: rail.rear * 0.5, side: rail.at > 0.8 ? 0.025 : rail.side })),
  crown: 0,
  skinAt: (rail, ahead) => (ahead > 0.5 && rail >= 0.7 ? CREAM : PAINTED),
  cabin: CABIN,
  doorways: { at: [(DOOR!.front + DOOR!.rear) / 2], half: (DOOR!.front - DOOR!.rear) / 2 },
};
const COWL = CABIN.foot.front - CABIN.foot.bow.depth;

function bed(a: Carver, isFar: boolean): void {
  const { floor, front, rear, half, side } = BED;
  const [middle, long] = [(front + rear) / 2, front - rear];
  const planks = isFar ? 1 : 3;
  const tall = side / planks;
  const plank = (dimensions: Vec, at: Vec) => a.box(dimensions, at, PLANK.color, isFar ? 0 : 0.008, { code: PLANK.code });
  for (let i = 0; i < planks; i += 1) {
    const up = floor + (i + 0.5) * tall + 0.02;
    for (const s of SIDES) plank([0.035, long, tall - 0.014], spot(middle, s * half, up));
    plank([half * 2, 0.035, tall - 0.014], spot(rear, 0, up));
    plank([half * 2, 0.035, tall - 0.014], spot(front, 0, up));
  }
  if (isFar) {
    for (const ahead of [places[2]!.ahead, places[4]!.ahead]) a.box([BALE.long * 2, BALE.deep, BALE.tall], spot(ahead, 0, floor + BALE.tall / 2), STRAW);
    return;
  }
  for (let i = 0; i < 9; i += 1) plank([0.17, long - 0.05, 0.02], spot(middle, (i - 4) * 0.182, floor + 0.012));
  for (const s of SIDES) for (const ahead of [front - 0.1, middle, rear + 0.1]) a.box([0.02, 0.06, side + 0.05], spot(ahead, s * (half + 0.026), floor + side / 2), DARK.color, 0.006);
  for (const s of SIDES) a.box([0.06, 0.02, side + 0.05], spot(rear - 0.026, s * 0.6, floor + side / 2), DARK.color, 0.006);
  for (const ahead of [places[2]!.ahead, places[4]!.ahead]) for (const s of SIDES) bale(a, ahead, s * (BALE.long / 2 + 0.01));
}

function bale(a: Carver, ahead: number, across: number): void {
  const { long, deep, tall } = BALE;
  const base = BED.floor + 0.022;
  a.box([long, deep, tall - 0.02], spot(ahead, across, base + tall / 2), STRAW, 0.045);
  for (const k of [-0.22, 0.22]) a.box([0.014, deep + 0.012, tall - 0.006], spot(ahead, across + k, base + tall / 2), TWINE, 0.004);
  for (let i = 0; i < 14; i += 1) {
    const [u, v, w] = [a.random(), a.random(), a.random()];
    const isOnTop = i % 2 === 0;
    const at = isOnTop ? spot(ahead + (u - 0.5) * deep * 0.9, across + (v - 0.5) * long * 0.9, base + tall - 0.008) : spot(ahead + (i % 4 === 1 ? 1 : -1) * deep * 0.5, across + (v - 0.5) * long * 0.9, base + 0.05 + u * (tall - 0.1));
    a.box([0.1 + w * 0.08, 0.007, 0.007], at, w > 0.5 ? STUBBLE : 0xc99f45, 0, { turn: [0, isOnTop ? 0 : (w - 0.5) * 2, isOnTop ? w * 6 : (u - 0.5) * 0.5] });
  }
}

function cockpit(a: Carver, body: Coachwork): void {
  const half = CABIN.foot.half - WALL;
  footwell(a, half, COWL, CABIN.foot.rear + 0.06, TRIM, BELT - 0.04, CARPET);
  a.box([half * 2, 0.62, 0.26], spot(0.92, 0, TRIM.floor + 0.14), CARPET, 0.03);
  a.mirrored(() => {
    sideWall(a, body, TRIM, COWL, DOOR!.front);
    a.box([0.1, DOOR!.front - DOOR!.rear, 0.05], spot((DOOR!.front + DOOR!.rear) / 2, handling.halfWidth - 0.08, TRIM.floor), CHROME.color, 0.01, { code: CHROME.code });
  });
  a.box([half * 2, 0.03, BELT - TRIM.floor], spot(CABIN.foot.rear + 0.1, 0, (BELT + TRIM.floor) / 2), TRIM.hide);
  bench(a, places[0]!, TRIM);
  fascia(a, dials[0], half - 0.03, 0.17, PAINTED, TRIM.seam);
  carveDial(a, dials[0], 10);
  carveDial(a, dials[1], 4);
  a.box([0.3, 0.03, 0.1], spot(dials[0].ahead + 0.03, -0.36, dials[0].up - 0.03), CREAM.color, 0.012, { code: CREAM.code, turn: [-0.3, 0, 0] });
  gearLever(a, 1.42, TRIM.floor, 0.46);
  pedals(a, helm, 1.66, TRIM.floor);
  column(a, helm, [1.72, 0.74]);
  a.box([0.2, 0.02, 0.06], spot(1.74, 0, 1.9), DARK.color, 0.012);
}

function dress(body: Coachwork, a: Carver): void {
  headlamps(body, a, 0.6, 0.76, 0.115, 0.02);
  indicators(body, a, "nose", 0.6, 0.94, 0.042);
  slats(body, "nose", 0.36, 0.62, 0.86, 5, CREAM);
  body.band("nose", 0.42, 0.52, 0.075, 0.1, CREAM);
  body.band("tail", 0.42, 0.5, 0.06, 0.06, DARK);
  tailPanels(body, 0.66, 0.8, 0.53, 0.7);
  plate(body, a, "nose", 0.47, 0.09);
  plate(body, a, "tail", 0.62, 0.03);
  body.strip(0.6, 1.95, () => 0.97, 0.013, CHROME);
  mirrors(body, a, spot(1.76, 0.83, 1.26), [0.12, 0, 0.2], false);
}

export function carvePickup(isFar: boolean): CarvedMotor {
  const [body, glass] = [new Carver(75, isFar ? 0 : 0.5), new Carver(76, 0)];
  const arches = [wheels.front, wheels.rear].map(({ at }) => ({ at, radius: wheels.radius + 0.05, up: wheels.radius, skirt: Infinity }));
  const shell = new Coachwork(body, { ...PLAN, arches }, isFar);
  shell.build();
  new Greenhouse(body, glass, shell, CABIN).build();
  dress(shell, body);
  bed(body, isFar);
  if (isFar) {
    carveFarWheels(body, wheels, wheels.width);
    return { body, glass, doors: [], helm: carveHelm(helm.radius) };
  }
  cockpit(body, shell);
  wipers(shell, body);
  return { body, glass, doors: doors.map((door) => carveDoor(shell, door, TRIM, CREAM)), helm: carveHelm(helm.radius) };
}
