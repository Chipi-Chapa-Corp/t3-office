import { Carver } from "../world/carver.ts";
import { mix, type Vec } from "../world/sculptor.ts";
import { type BodyPlan, type Cabin, DARK, lacquer, PAINTED, spot } from "../world/vehicles/bodyPlan.ts";
import { Greenhouse } from "../world/vehicles/cabin.ts";
import { Coachwork } from "../world/vehicles/coachwork.ts";
import { SLAB } from "../world/vehicles/design.ts";
import { carveFarWheels, LENS, mirrors, slats, tailPanels, wipers } from "../world/vehicles/trim.ts";
import type { CarvedMotor } from "./carving.ts";
import { bucketSeat, carveDial, carveDoor, carveHelm, column, fascia, footwell, gearLever, pedals, rearMirror, sideWall, type Trim, WALL } from "./interior.ts";
import { MODELS } from "./models.ts";

const { wheels, handling, doors, helm, dials, places } = MODELS.delorean;
const { front, rear } = doors[0]!;
const TRIM: Trim = { floor: 0.19, hide: 0x474d59, seam: 0x262a33 };
const CARPET = 0x2c303a;
const IRON = lacquer(0x3a404c);
const HOSE = 0x59616e;
const FLUX = 0x4df4ff;
const PLASMA = 0xffe9a0;
const CIRCUITS = [0xff4636, 0x86ff5c, 0xffc23e] as const;
const LIT = { glow: true } as const;
const ACROSS = Math.PI / 2;

const CABIN: Cabin = {
  foot: { front: 1, rear: -1.6, half: 0.775, halfRear: 0.76, bow: { depth: 0.12, square: 4.6 }, stern: { depth: 0.08, square: 5 } },
  top: { front: 0.24, rear: -0.72, half: 0.6, halfRear: 0.58, bow: { depth: 0.08, square: 4.6 }, stern: { depth: 0.06, square: 5 } },
  cant: [[-0.72, 1.44], [-0.2, 1.48], [0.24, 1.44]],
  crown: 0.02,
  bulge: 0.004,
  sash: [0.05, 0.92],
  windscreen: 0.72,
  backlight: 0.5,
  windows: [[0.13, 0.51], [0.56, 0.72]],
  roof: PAINTED,
  pillars: PAINTED,
  isLit: false,
};

const PLAN: Omit<BodyPlan, "arches"> = {
  length: handling.halfLength * 2,
  half: handling.halfWidth,
  nose: { depth: 0.2, square: 5 },
  tail: { depth: 0.12, square: 6 },
  waist: [[-2.08, 0.96], [-1.1, 1], [1, 1], [2.08, 0.93]],
  deck: [[-2.08, 0.88], [-1.2, 0.91], [-0.3, 0.86], [0.5, 0.8], [1, 0.76], [1.6, 0.69], [2.08, 0.6]],
  sill: [[-2.08, 0.37], [-1.5, 0.27], [1.5, 0.22], [2.08, 0.28]],
  rails: SLAB,
  crown: 0.02,
  skinAt: () => PAINTED,
  cabin: CABIN,
  doorways: { at: [(front + rear) / 2], half: (front - rear) / 2 },
};
const COWL = CABIN.foot.front - CABIN.foot.bow.depth;
const BULKHEAD = -0.74;

function fluxCapacitor(a: Carver): void {
  a.at(spot(BULKHEAD + 0.05, 0, 1), [0, 0, 0], () => {
    a.box([0.26, 0.07, 0.32], [0, 0, 0], IRON.color, 0.014, { code: IRON.code });
    for (const [x, z] of [[-0.075, 0.1], [0.075, 0.1], [0, -0.11]] as const) {
      a.tube([[x, -0.045, z], [0, -0.045, 0]], 0.011, PLASMA, 5, LIT);
      a.ball(0.02, [x, -0.045, z], PLASMA, 1, LIT);
    }
  });
}

function timeCircuits(a: Carver): void {
  a.at(spot(dials[0].ahead + 0.02, 0, dials[0].up + 0.075), [-0.24, 0, 0], () => {
    a.box([0.36, 0.05, 0.17], [0, 0, 0], IRON.color, 0.012, { code: IRON.code });
    for (const [row, color] of CIRCUITS.entries()) for (const [x, wide] of [[-0.115, 0.07], [-0.03, 0.06], [0.06, 0.08], [0.135, 0.04]] as const) a.box([wide, 0.012, 0.026], [x, 0.028, 0.05 - row * 0.05], color, 0, LIT);
  });
}

function cockpit(a: Carver, body: Coachwork): void {
  const half = CABIN.foot.half - WALL;
  footwell(a, half, COWL, BULKHEAD, TRIM, 0.68, CARPET);
  a.box([half * 2, 0.06, 0.7], spot(BULKHEAD, 0, 0.53), TRIM.hide, 0.02);
  a.box([half * 2, 0.78, 0.04], spot(BULKHEAD - 0.4, 0, 0.86), CARPET, 0.01);
  a.box([0.22, 1.3, 0.24], spot(-0.02, 0, 0.3), TRIM.hide, 0.05);
  a.mirrored(() => {
    sideWall(a, body, TRIM, COWL, front);
    sideWall(a, body, TRIM, rear, BULKHEAD);
    a.box([0.1, front - rear, 0.05], spot((front + rear) / 2, handling.halfWidth - 0.08, TRIM.floor + 0.01), IRON.color, 0.01, { code: IRON.code });
  });
  for (const place of places) bucketSeat(a, place, TRIM);
  fascia(a, dials[0], half - 0.01, 0.17, IRON, TRIM.seam);
  carveDial(a, dials[0], 12);
  carveDial(a, dials[1], 8);
  timeCircuits(a);
  fluxCapacitor(a);
  gearLever(a, 0.24, 0.41, 0.16);
  a.ball(0.028, spot(0.02, -0.05, 0.445), CIRCUITS[0], 1);
  pedals(a, helm, 0.76, TRIM.floor);
  column(a, helm, [0.6, 0.66]);
  rearMirror(a, spot(0.18, 0, 1.36), [0.17, 0.05]);
}

function reactor(body: Coachwork, a: Carver): void {
  a.mirrored(() => {
    a.box([0.36, 0.42, 0.3], spot(-1.83, 0.44, 1), IRON.color, body.isFar ? 0 : 0.03, { code: IRON.code, turn: [0.16, 0, 0], taper: 0.86 });
    a.cylinder(0.115, 0.06, spot(-2.04, 0.44, 1.02), DARK.color, 0.01, body.isFar ? 6 : 14, { turn: [ACROSS, 0, 0] });
    a.cylinder(0.082, 0.07, spot(-2.05, 0.44, 1.02), FLUX, 0, body.isFar ? 6 : 14, { turn: [ACROSS, 0, 0], ...LIT });
  });
  a.cylinder(0.115, 0.2, spot(-1.8, 0, 1.02), 0xf4f1e8, body.isFar ? 0 : 0.03, body.isFar ? 6 : 14);
  if (body.isFar) return;
  a.cylinder(0.075, 0.09, spot(-1.8, 0, 1.17), DARK.color, 0.02, 12);
  a.box([0.05, 0.012, 0.09], spot(-1.92, 0, 1.02), CIRCUITS[0], 0.003, LIT);
  for (let i = 0; i < 6; i += 1) a.box([0.98 - i * 0.02, 0.15, 0.022], spot(mix(-0.86, -1.5, i / 5), 0, mix(1.44, 1.03, i / 5)), IRON.color, 0.006, { code: IRON.code });
  a.mirrored(() => {
    for (const [side, lift] of [[0.52, 0.06], [0.6, 0.02]] as const) a.tube([spot(-1.66, side - 0.1, 1.08), spot(-1.5, side + 0.06, 1.04 + lift), spot(-1.2, side + 0.1, 1.06 + lift), spot(-0.9, side + 0.02, 1.2 + lift)], 0.017, HOSE, 6);
    for (const [ahead, up] of [[-1.55, 0.99], [-1.42, 1.02], [-1.29, 1.04]] as const) a.ring(0.055, 0.012, spot(ahead, 0.66, up), 0xd98a3c, 12, 5, [ACROSS, 0, 0]);
  });
}

function licence(body: Coachwork, a: Carver): void {
  a.at(body.face("tail", 0, 0.69, 0.03), [0, 0, Math.PI], () => {
    a.box([0.46, 0.02, 0.15], [0, 0, 0], 0xf4efe0, body.isFar ? 0 : 0.008);
    if (!body.isFar) a.write("OUTATIME", 0.062, [0, -0.012, 0], 0xd9581e, [0, 0, 0], 0.005);
  });
}

function dress(body: Coachwork, a: Carver): void {
  for (const [from, to] of [[0.4, 0.57], [0.6, 0.77]] as const) body.patch("nose", [from, to], [0.45, 0.55], 0.018, LENS, 2);
  slats(body, "nose", 0.36, 0.45, 0.55, 3, IRON);
  body.band("nose", 0.29, 0.42, 0.07, 0.34, IRON);
  body.band("tail", 0.42, 0.56, 0.07, 0.34, IRON);
  tailPanels(body, 0.28, 0.76, 0.6, 0.79);
  licence(body, a);
  reactor(body, a);
  if (body.isFar) return;
  body.bonnetSeam([[1.02, 0.8], [1.6, 0.76], [1.88, 0.66], [1.92, 0]]);
  body.strip(rear - 0.06, -1.98, () => 0.6, 0.014, DARK);
  body.strip(front + 0.06, 1.86, () => 0.52, 0.014, DARK);
  const coil = (up: number) => [-0.75, 0, 0.75].map((ahead): Vec => body.flank(ahead, up, 0.03));
  a.mirrored(() => a.tube(coil(0.3), 0.02, FLUX, 6, LIT));
  mirrors(body, a, spot(0.62, 0.76, 0.86), [0.13, 0, 0.08], false);
}

export function carveDelorean(isFar: boolean): CarvedMotor {
  const [body, glass] = [new Carver(88, isFar ? 0 : 0.4), new Carver(89, 0)];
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
  return { body, glass, doors: doors.map((door) => carveDoor(shell, door, TRIM, PAINTED)), helm: carveHelm(helm.radius) };
}
