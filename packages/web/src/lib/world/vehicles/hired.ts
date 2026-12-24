import { Carver } from "../carver.ts";
import type { Skin } from "../mesh.ts";
import { mix, type Vec } from "../sculptor.ts";
import { type BodyPlan, CHROME, CREAM, DARK, follow, PAINTED, spot } from "./bodyPlan.ts";
import type { CarvedCar } from "./cars.ts";
import { HIRED, type HiredName } from "./catalog.ts";
import { Coachwork } from "./coachwork.ts";
import { RAILS } from "./design.ts";
import { antenna, autopilot, carveTub, checks, farSeats, type Tub, windscreen } from "./openTop.ts";
import { carveFarWheels, headlamps, indicators, plate, type Seating, seats, slats, tailLamps } from "./trim.ts";

const ORANGE = 0xe0703a;
const LINING = 0xe9d9b8;
const SEAM = 0.64;
const twoTone = (rail: number): Skin => (rail >= SEAM && rail < 1 ? CREAM : PAINTED);

function seamAt({ plan }: Coachwork, ahead: number): number {
  return mix(follow(plan.sill, ahead), follow(plan.deck, ahead), SEAM);
}

interface OpenDesign {
  readonly plan: Omit<BodyPlan, "length" | "half" | "arches">;
  readonly archGap: number;
  readonly tub: Tub;
  readonly seating: Seating;
  dress(body: Coachwork, a: Carver): void;
}

function smile(body: Coachwork, a: Carver, half: number, up: number, curl: number): void {
  if (body.isFar) return;
  const path = Array.from({ length: 9 }, (_, i) => (i / 4 - 1) * half).map((side): Vec => body.face("nose", side, up + curl * (side / half) ** 2, 0.012));
  a.tube(path, 0.02, CHROME.color, 5, { code: CHROME.code });
}

const CAB: OpenDesign = {
  plan: {
    nose: { depth: 0.52, square: 2.6 },
    tail: { depth: 0.46, square: 2.8 },
    waist: [[-1.99, 0.92], [-0.8, 1], [0.7, 1], [1.99, 0.88]],
    deck: [[-1.99, 0.66], [-1.7, 0.82], [-1.32, 0.93], [-0.95, 0.88], [-0.55, 0.75], [0.3, 0.73], [0.62, 0.84], [0.8, 0.9], [1.3, 0.86], [1.7, 0.75], [1.99, 0.58]],
    sill: [[-1.99, 0.32], [-1.5, 0.24], [1.4, 0.22], [1.99, 0.3]],
    rails: RAILS,
    crown: 0.06,
    skinAt: twoTone,
    cabin: {
      foot: { front: 0.98, rear: -1.42, half: 0.93, halfRear: 0.89, bow: { depth: 0.2, square: 3 }, stern: { depth: 0.1, square: 3 } },
      top: { front: 0.64, rear: -1.3, half: 0.78, halfRear: 0.76, bow: { depth: 0.16, square: 3 }, stern: { depth: 0.1, square: 3 } },
      cant: [[-1, 1.36], [1, 1.36]],
      windscreen: 0.8,
    },
  },
  archGap: 0.05,
  tub: { floor: 0.36, lining: LINING, piping: ORANGE },
  seating: { rows: [0.18, -0.9], hip: 0.68, side: 0.42, width: 0.56, back: 0.42, color: ORANGE },
  dress(body, a) {
    headlamps(body, a, 0.52, 0.64, 0.14, 0.03);
    indicators(body, a, "nose", 0.6, 0.41, 0.045);
    tailLamps(body, a, 0.62, 0.62, 0.06);
    indicators(body, a, "tail", 0.62, 0.48, 0.045);
    smile(body, a, 0.3, 0.44, 0.09);
    body.band("nose", 0.27, 0.35, 0.07, 0.05, CHROME, 0.94);
    body.band("tail", 0.29, 0.37, 0.07, 0.05, CHROME, 0.94);
    slats(body, "tail", 0.34, 0.5, 0.64, 4);
    plate(body, a, "tail", 0.42, 0.03);
    body.strip(0.78, -0.78, (ahead) => seamAt(body, ahead), 0.014, CHROME);
    checks(body, a, 0.72, -0.72, 0.41, 0.09, ORANGE);
    antenna(body, a, spot(-1.55, 0.6, 0.86), 0.82, 0.16);
  },
};

const BUS: OpenDesign = {
  plan: {
    nose: { depth: 0.8, square: 2.8 },
    tail: { depth: 0.55, square: 3 },
    waist: [[-3.7, 0.93], [-2.5, 1], [2.2, 1], [3.7, 0.92]],
    deck: [[-3.7, 1.14], [-3.35, 1.32], [-2.9, 1.36], [2.2, 1.34], [2.75, 1.44], [3.2, 1.38], [3.7, 1.12]],
    sill: [[-3.7, 0.42], [-2.9, 0.34], [3, 0.34], [3.7, 0.42]],
    rails: RAILS,
    crown: 0.06,
    skinAt: twoTone,
    cabin: {
      foot: { front: 3.05, rear: -3.45, half: 1.15, halfRear: 1.12, bow: { depth: 0.35, square: 3 }, stern: { depth: 0.12, square: 4 } },
      top: { front: 2.74, rear: -3.3, half: 1, halfRear: 1, bow: { depth: 0.3, square: 3 }, stern: { depth: 0.1, square: 4 } },
      cant: [[-3, 2.14], [3, 2.14]],
      windscreen: 0.86,
    },
  },
  archGap: 0.06,
  tub: { floor: 0.6, lining: LINING, piping: ORANGE },
  seating: { rows: [2.01, 1.03, 0.05, -0.93, -1.91, -2.89], hip: 1.04, side: 0, width: 2.06, back: 0.46, color: ORANGE },
  dress(body, a) {
    headlamps(body, a, 0.64, 0.86, 0.17, 0.03);
    indicators(body, a, "nose", 0.78, 0.6, 0.055);
    tailLamps(body, a, 0.8, 0.82, 0.075);
    indicators(body, a, "tail", 0.8, 0.64, 0.055);
    slats(body, "nose", 0.34, 0.68, 0.98, 5);
    smile(body, a, 0.42, 0.56, 0.05);
    body.band("nose", 0.38, 0.5, 0.08, 0.1, CHROME, 0.94);
    body.band("tail", 0.38, 0.5, 0.08, 0.1, CHROME, 0.94);
    slats(body, "tail", 0.5, 0.62, 0.86, 5);
    plate(body, a, "tail", 0.96, 0.03);
    body.strip(1.64, -1.64, (ahead) => seamAt(body, ahead), 0.02, CHROME);
    checks(body, a, 1.5, -1.5, 0.72, 0.15, ORANGE);
    if (!body.isFar) a.tube([0, 0.5, 1].map((v) => body.screenPoint(0, v)), 0.018, CHROME.color, 4, { code: CHROME.code });
    a.at(spot(2.55, 0, 2.28), [0.1, 0, 0], () => {
      a.box([1.5, 0.14, 0.32], [0, 0, 0], DARK.color, 0.05);
      if (!body.isFar) a.write("ROBOTS", 0.16, [0, -0.08, 0], 0x74f0dc, [0, 0, 0], 0.013, { glow: true });
    });
    a.mirrored(() => antenna(body, a, spot(2.5, 0.66, 2.42), 0.42, 0.1));
  },
};

const DESIGNS: Readonly<Record<HiredName, OpenDesign>> = { robot_cab: CAB, robot_bus: BUS };

export function carveHired(name: HiredName, isFar: boolean): CarvedCar {
  const { plan, archGap, tub, seating, dress } = DESIGNS[name];
  const { length, halfWidth, wheels } = HIRED[name];
  const [body, glass] = [new Carver(39, isFar ? 0 : 0.5), new Carver(40, 0)];
  const arches = [wheels.front, wheels.rear].map(({ at }) => ({ at, radius: wheels.radius + archGap, up: wheels.radius, skirt: Infinity }));
  const shell = new Coachwork(body, { ...plan, length, half: halfWidth, arches }, isFar);
  shell.build();
  carveTub(shell, body, tub);
  windscreen(shell, body, glass);
  dress(shell, body);
  if (isFar) {
    farSeats(body, seating, tub.floor);
    carveFarWheels(body, wheels, wheels.width);
    return { body, glass };
  }
  seats(body, seating);
  autopilot(shell, body, ORANGE);
  return { body, glass };
}
