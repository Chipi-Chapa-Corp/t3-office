import { Carver } from "../world/carver.ts";
import type { Skin } from "../world/mesh.ts";
import { type BodyPlan, type Cabin, CHROME, CREAM, DARK, lacquer, PAINTED, spot } from "../world/vehicles/bodyPlan.ts";
import { Greenhouse } from "../world/vehicles/cabin.ts";
import { Coachwork } from "../world/vehicles/coachwork.ts";
import { CRISP } from "../world/vehicles/design.ts";
import { carveFarWheels, exhaust, headlamps, indicators, mirrors, plate, slats, tailPanels, wipers } from "../world/vehicles/trim.ts";
import type { CarvedMotor } from "./carving.ts";
import { bench, bucketSeat, carveDial, carveDoor, carveHelm, column, fascia, footwell, gearLever, pedals, sideWall, type Trim, WALL, WALNUT } from "./interior.ts";
import { MODELS } from "./models.ts";

const { wheels, handling, doors, helm, dials, places } = MODELS.woody;
const TRIM: Trim = { floor: 0.27, hide: 0xcfa878, seam: 0x8a6238 };
const CARPET = 0x4a4f3c;
const PANEL: Skin = lacquer(0xb57a45);
const ASH: Skin = lacquer(0xe0b57c);
const CANOE = 0xc8553d;
const PANELLED_BEHIND = -0.26;
const [FRONT, REAR] = [doors[0]!, doors[2]!];

const CABIN: Cabin = {
  foot: { front: 0.94, rear: -2.02, half: 0.775, halfRear: 0.76, bow: { depth: 0.16, square: 4 }, stern: { depth: 0.14, square: 4.4 } },
  top: { front: 0.62, rear: -1.94, half: 0.7, halfRear: 0.69, bow: { depth: 0.13, square: 4 }, stern: { depth: 0.13, square: 4.4 } },
  cant: [[-1.95, 1.75], [-0.6, 1.78], [0.6, 1.76]],
  crown: 0.05,
  bulge: 0.008,
  sash: [0.05, 0.92],
  windscreen: 0.68,
  backlight: 0.66,
  windows: [[0.02, 0.09], [0.12, 0.362], [0.422, 0.663], [0.7, 0.975]],
  roof: CREAM,
  pillars: PAINTED,
  isLit: false,
};

const PLAN: Omit<BodyPlan, "arches"> = {
  length: handling.halfLength * 2,
  half: handling.halfWidth,
  nose: { depth: 0.3, square: 3.6 },
  tail: { depth: 0.18, square: 4.6 },
  waist: [[-2.1, 0.97], [-1, 1], [0.8, 1], [2.1, 0.92]],
  deck: [[-2.1, 0.98], [-1, 0.99], [0.7, 0.99], [1.4, 0.95], [2.1, 0.86]],
  sill: [[-2.1, 0.36], [-1.5, 0.27], [1.5, 0.26], [2.1, 0.34]],
  rails: CRISP,
  crown: 0.05,
  skinAt: (rail, ahead) => (ahead < PANELLED_BEHIND && rail < 0.95 ? PANEL : PAINTED),
  cabin: CABIN,
  doorways: { at: [FRONT, REAR].map(({ front, rear }) => (front + rear) / 2), half: (FRONT.front - FRONT.rear) / 2 },
};
const COWL = CABIN.foot.front - CABIN.foot.bow.depth;
const BULKHEAD = CABIN.foot.rear + CABIN.foot.stern.depth;
const LOAD_FROM = -1.28;
const LOAD_FLOOR = 0.62;

function frame(body: Coachwork, a: Carver): void {
  for (const up of [0.36, 0.67, 0.95]) for (const [from, to] of up < 0.72 ? [[-1.79, -2]] : [[REAR.rear, -2]]) body.strip(from!, to!, () => up, 0.022, ASH);
  if (body.isFar) return;
  a.mirrored(() => {
    for (const ahead of [REAR.rear - 0.03, -1.82, -2]) a.tube([ahead > -1.5 ? 0.76 : 0.38, 0.86, 0.97].map((up) => body.flank(ahead, up, 0.006)), 0.022, ASH.color, 5, { code: ASH.code });
  });
}

function ashOnDoor(a: Carver, body: Coachwork, side: 1 | -1): void {
  const at = (ahead: number, up: number) => {
    const [x, y, z] = body.flank(ahead, up, 0.006);
    return [x * side, y, z] as const;
  };
  const [fore, aft] = [REAR.front - 0.035, REAR.rear + 0.035];
  a.tube([at(fore, 0.32), at(fore, 0.94), at(aft, 0.94), at(aft, 0.32)], 0.02, ASH.color, 5, { isClosed: true, code: ASH.code });
  a.tube([at(fore, 0.67), at(aft, 0.67)], 0.018, ASH.color, 5, { code: ASH.code });
}

function rack(a: Carver, isFar: boolean): void {
  a.at(spot(-0.66, 0, 1.98), [0, 0, 0], () => {
    a.lathe([[0.015, -1.42], [0.13, -1.15], [0.24, -0.6], [0.27, 0], [0.24, 0.6], [0.13, 1.15], [0.015, 1.42]], [0, 0, 0], CANOE, isFar ? 7 : 16, { turn: [Math.PI / 2, 0, 0], stretch: [1, 0.55, 1], smooth: 70 });
  });
  if (isFar) return;
  for (const ahead of [0.1, -1.4]) {
    a.tube([spot(ahead, -0.62, 1.79), spot(ahead, -0.6, 1.87), spot(ahead, 0.6, 1.87), spot(ahead, 0.62, 1.79)], 0.016, CHROME.color, 6, { code: CHROME.code });
    a.tube([spot(ahead, -0.34, 1.87), spot(ahead, -0.2, 2.1), spot(ahead, 0, 2.14), spot(ahead, 0.2, 2.1), spot(ahead, 0.34, 1.87)], 0.011, 0xe7dcc6, 5);
  }
  a.tube([spot(0.75, 0, 1.98), spot(-2.07, 0, 1.98)], 0.02, WALNUT.color, 5, { code: WALNUT.code });
}

function cockpit(a: Carver, body: Coachwork): void {
  const half = CABIN.foot.half - WALL;
  footwell(a, half, COWL, LOAD_FROM, TRIM, 0.9, CARPET);
  a.box([0.2, 1, 0.12], spot(0.3, 0, TRIM.floor + 0.06), CARPET, 0.05);
  a.mirrored(() => {
    sideWall(a, body, TRIM, COWL, FRONT.front);
    sideWall(a, body, TRIM, FRONT.rear, REAR.front);
    sideWall(a, body, { ...TRIM, floor: LOAD_FLOOR }, REAR.rear, BULKHEAD);
    for (const { front, rear } of [FRONT, REAR]) a.box([0.1, front - rear, 0.045], spot((front + rear) / 2, handling.halfWidth - 0.08, TRIM.floor + 0.01), CHROME.color, 0.01, { code: CHROME.code });
  });
  bucketSeat(a, places[0]!, TRIM);
  bucketSeat(a, places[1]!, TRIM);
  bench(a, places[2]!, TRIM);
  a.box([half * 2, 0.44, 0.22], spot(-0.94, 0, TRIM.floor + 0.12), TRIM.seam, 0.03);
  for (let i = 0; i < 7; i += 1) a.box([0.17, LOAD_FROM - BULKHEAD + 0.06, 0.025], spot((LOAD_FROM + BULKHEAD) / 2, (i - 3) * 0.19, LOAD_FLOOR), PANEL.color, 0.006, { code: PANEL.code });
  a.box([half * 2, 0.04, LOAD_FLOOR - TRIM.floor], spot(LOAD_FROM, 0, (LOAD_FLOOR + TRIM.floor) / 2), CARPET);
  a.box([0.6, 0.4, 0.24], spot(-1.62, 0.34, LOAD_FLOOR + 0.13), 0x7a4530, 0.03);
  for (const across of [0.16, 0.52]) a.box([0.05, 0.41, 0.25], spot(-1.62, across, LOAD_FLOOR + 0.13), 0xd8b069, 0.008);
  a.box([0.44, 0.34, 0.2], spot(-1.64, -0.36, LOAD_FLOOR + 0.11), 0xc99a5b, 0.05);
  a.box([0.46, 0.36, 0.03], spot(-1.64, -0.36, LOAD_FLOOR + 0.215), 0xc8553d, 0.012);
  fascia(a, dials[0], half - 0.01, 0.19, WALNUT, TRIM.seam);
  carveDial(a, dials[0], 12);
  carveDial(a, dials[1], 8);
  for (const side of [0.1, 0.02]) carveDial(a, { ...dials[1], side, radius: 0.027 }, 4);
  a.box([0.34, 0.03, 0.1], spot(dials[0].ahead + 0.03, -0.38, dials[0].up - 0.03), ASH.color, 0.012, { code: ASH.code, turn: [-0.3, 0, 0] });
  gearLever(a, 0.5, TRIM.floor + 0.1, 0.3);
  pedals(a, helm, 0.72, TRIM.floor);
  column(a, helm, [0.8, 0.78]);
  a.box([0.2, 0.02, 0.06], spot(0.52, 0, 1.62), DARK.color, 0.012);
}

function dress(body: Coachwork, a: Carver): void {
  headlamps(body, a, 0.56, 0.71, 0.11, 0.03);
  indicators(body, a, "nose", 0.58, 0.54, 0.04);
  slats(body, "nose", 0.32, 0.5, 0.8, 6);
  tailPanels(body, 0.66, 0.77, 0.56, 0.84);
  body.band("nose", 0.38, 0.46, 0.08, 0.08, CHROME);
  body.band("tail", 0.4, 0.48, 0.08, 0.08, CHROME);
  plate(body, a, "nose", 0.42, 0.1);
  plate(body, a, "tail", 0.66, 0.03);
  body.bonnetSeam([[0.96, 0.8], [1.5, 0.78], [1.92, 0.62], [1.97, 0.3], [1.98, 0]]);
  body.strip(0.5, 1.95, () => 0.74, 0.013, CHROME);
  mirrors(body, a, spot(0.7, 0.77, 1.04), [0.15, 0, 0.09], true);
  exhaust(body, a, -2.08, 0.45, 0.3);
  frame(body, a);
  rack(a, body.isFar);
}

export function carveWoody(isFar: boolean): CarvedMotor {
  const [body, glass] = [new Carver(73, isFar ? 0 : 0.5), new Carver(74, 0)];
  const arches = [wheels.front, wheels.rear].map(({ at }) => ({ at, radius: wheels.radius + 0.05, up: wheels.radius, skirt: Infinity }));
  const shell = new Coachwork(body, { ...PLAN, arches }, isFar);
  shell.build();
  new Greenhouse(body, glass, shell, CABIN).build();
  dress(shell, body);
  if (isFar) {
    carveFarWheels(body, wheels, wheels.width);
    return { body, glass, doors: [], helm: carveHelm(helm.radius) };
  }
  cockpit(body, shell);
  wipers(shell, body);
  return {
    body,
    glass,
    doors: doors.map((door) => {
      const leaf = carveDoor(shell, door, TRIM, PAINTED);
      if (door.front === REAR.front) ashOnDoor(leaf, shell, door.side);
      return leaf;
    }),
    helm: carveHelm(helm.radius),
  };
}
