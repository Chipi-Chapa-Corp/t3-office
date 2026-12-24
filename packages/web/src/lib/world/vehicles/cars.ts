import { Carver } from "../carver.ts";
import type { Vec } from "../sculptor.ts";
import { type CarName, FLEET } from "./catalog.ts";
import { type BodyPlan, CHROME, Coachwork, DARK, follow, lacquer, mirror, PAINTED, type Rail, spot } from "./coachwork.ts";
import { carveDriver, type Person, TOWNSPEOPLE } from "./people.ts";
import { carveFarWheel, carveWheel, dashboard, exhaust, handles, headlamps, indicators, LENS, mirrors, plate, roundLamp, type Seating, seats, SIDES, slats, steeringWheel, tailLamps, tailPanels, TURN, wipers } from "./trim.ts";

const CREAM = lacquer(0xf6eedc);

const RAILS: readonly Rail[] = [
  { at: 0, side: 0.06, front: 0.1, rear: 0.1 },
  { at: 0.14, side: 0.016, front: 0.035, rear: 0.035 },
  { at: 0.4, side: 0, front: 0, rear: 0 },
  { at: 0.64, side: 0.005, front: 0.014, rear: 0.012 },
  { at: 0.82, side: 0.022, front: 0.055, rear: 0.045 },
  { at: 0.93, side: 0.05, front: 0.12, rear: 0.1 },
  { at: 1, side: 0.09, front: 0.21, rear: 0.18 },
];
const CRISP: readonly Rail[] = [
  { at: 0, side: 0.05, front: 0.05, rear: 0.05 },
  { at: 0.12, side: 0.008, front: 0.012, rear: 0.012 },
  { at: 0.42, side: 0, front: 0, rear: 0 },
  { at: 0.7, side: 0.004, front: 0.004, rear: 0.004 },
  { at: 0.9, side: 0.018, front: 0.02, rear: 0.016 },
  { at: 0.965, side: 0.034, front: 0.045, rear: 0.036 },
  { at: 1, side: 0.062, front: 0.09, rear: 0.07 },
];
const SLAB: readonly Rail[] = CRISP.map((rail) => ({ ...rail, side: rail.side * 0.8 }));

interface Design {
  readonly plan: Omit<BodyPlan, "length" | "half" | "arches">;
  readonly skirt?: number;
  readonly archGap: number;
  readonly driver: Person;
  readonly seating: Seating;
  readonly helm: { readonly ahead: number; readonly up: number; readonly tilt: number };
  readonly dash: { readonly ahead: number; readonly half: number; readonly color: number };
  readonly size: number;
  dress(body: Coachwork, a: Carver): void;
}

const allPainted = () => PAINTED;

const BAMBINO: Design = {
  plan: {
    nose: { depth: 0.44, square: 2.5 },
    tail: { depth: 0.42, square: 2.9 },
    waist: [[-1.5, 0.94], [-0.6, 1], [0.5, 1], [1.5, 0.9]],
    deck: [[-1.5, 0.66], [-1.28, 0.75], [-1, 0.82], [0.6, 0.82], [0.95, 0.775], [1.25, 0.69], [1.5, 0.57]],
    sill: [[-1.5, 0.28], [-1.1, 0.22], [1, 0.2], [1.5, 0.25]],
    rails: RAILS,
    crown: 0.05,
    skinAt: allPainted,
    cabin: {
      foot: { front: 0.72, rear: -1.13, half: 0.565, halfRear: 0.53, bow: { depth: 0.17, square: 3.2 }, stern: { depth: 0.26, square: 2.8 } },
      top: { front: 0.33, rear: -0.8, half: 0.475, halfRear: 0.45, bow: { depth: 0.13, square: 3 }, stern: { depth: 0.2, square: 2.7 } },
      cant: [[-0.8, 1.2], [-0.3, 1.245], [0.33, 1.215]],
      crown: 0.08,
      bulge: 0.018,
      sash: [0.05, 0.92],
      windscreen: 0.64,
      backlight: 0.56,
      windows: [[0.03, 0.58], [0.635, 0.95]],
      roof: PAINTED,
      pillars: PAINTED,
      isLit: false,
    },
  },
  archGap: 0.045,
  driver: TOWNSPEOPLE.diva,
  seating: { rows: [-0.02, -0.66], hip: 0.44, side: 0.27, width: 0.42, back: 0.36, color: 0xb5483c },
  helm: { ahead: 0.34, up: 0.76, tilt: -1.05 },
  dash: { ahead: 0.55, half: 0.5, color: 0xf2e3c2 },
  size: 0.9,
  dress(body, a) {
    headlamps(body, a, 0.42, 0.6, 0.088, 0.015);
    indicators(body, a, "nose", 0.42, 0.45, 0.032);
    tailLamps(body, a, 0.46, 0.54, 0.04);
    indicators(body, a, "tail", 0.46, 0.63, 0.032);
    body.band("nose", 0.3, 0.365, 0.05, 0, CHROME, 0.74);
    body.band("tail", 0.32, 0.385, 0.05, 0, CHROME, 0.78);
    for (const s of SIDES) {
      a.box([0.2, 0.012, 0.014], body.face("nose", s * 0.13, 0.55, 0.012), CHROME.color, 0.004, { code: CHROME.code, turn: [0, s * 0.16, s * 0.12] });
      a.box([0.2, 0.012, 0.014], body.face("tail", s * 0.13, 0.6, 0.006), DARK.color, 0, { turn: [0, 0, -s * 0.1] });
    }
    a.ball(0.045, body.face("nose", 0, 0.555, 0.008), 0xb8402f, 1, { stretch: [1, 0.4, 1], code: CREAM.code });
    plate(body, a, "tail", 0.47, 0.03, 0.34);
    body.bonnetSeam([[0.6, 0.72], [0.95, 0.74], [1.2, 0.66], [1.27, 0.4], [1.28, 0]], true);
    body.door(0.56, 0.24);
    body.door(-0.36, 0.24);
    handles(body, a, -0.24, 0.7);
    body.strip(-0.52, 0.66, () => 0.235, 0.014, CHROME);
    a.box([0.6, 0.62, 0.02], spot(-0.24, 0, 1.318), 0x39435e, 0.008);
    for (const at of [-0.42, -0.24, -0.06]) a.box([0.61, 0.02, 0.012], spot(at, 0, 1.33), 0x2b344c);
  },
};

const COOPER: Design = {
  plan: {
    nose: { depth: 0.36, square: 3.2 },
    tail: { depth: 0.34, square: 3.2 },
    waist: [[-1.53, 0.95], [-0.6, 1], [0.5, 1], [1.53, 0.95]],
    deck: [[-1.53, 0.78], [-1.2, 0.84], [-0.9, 0.85], [0.5, 0.85], [1, 0.83], [1.35, 0.78], [1.53, 0.72]],
    sill: [[-1.53, 0.26], [-1.1, 0.19], [1.1, 0.19], [1.53, 0.24]],
    rails: RAILS.map((rail) => ({ ...rail, side: rail.side * 0.85, front: rail.front * 0.72, rear: rail.rear * 0.72 })),
    crown: 0.045,
    skinAt: allPainted,
    cabin: {
      foot: { front: 0.74, rear: -1.28, half: 0.605, halfRear: 0.58, bow: { depth: 0.17, square: 3.4 }, stern: { depth: 0.2, square: 3.4 } },
      top: { front: 0.36, rear: -0.98, half: 0.52, halfRear: 0.505, bow: { depth: 0.13, square: 3.4 }, stern: { depth: 0.17, square: 3.4 } },
      cant: [[-1, 1.265], [-0.3, 1.29], [0.36, 1.265]],
      crown: 0.055,
      bulge: 0.01,
      sash: [0.05, 0.92],
      windscreen: 0.66,
      backlight: 0.6,
      windows: [[0.03, 0.54], [0.59, 0.96]],
      roof: CREAM,
      pillars: PAINTED,
      isLit: false,
    },
  },
  archGap: 0.05,
  driver: TOWNSPEOPLE.student,
  seating: { rows: [-0.05, -0.76], hip: 0.44, side: 0.29, width: 0.44, back: 0.38, color: 0x8f5b3c },
  helm: { ahead: 0.36, up: 0.78, tilt: -0.62 },
  dash: { ahead: 0.57, half: 0.54, color: 0x2a3350 },
  size: 0.92,
  dress(body, a) {
    headlamps(body, a, 0.485, 0.62, 0.092, 0.02);
    indicators(body, a, "nose", 0.5, 0.455, 0.034);
    slats(body, "nose", 0.31, 0.455, 0.66, 5);
    body.band("nose", 0.3, 0.36, 0.05, 0, CHROME, 0.84);
    body.band("tail", 0.32, 0.38, 0.05, 0, CHROME, 0.84);
    tailPanels(body, 0.5, 0.6, 0.46, 0.68);
    plate(body, a, "nose", 0.4, 0.03, 0.36);
    plate(body, a, "tail", 0.56, 0.02, 0.36);
    for (const s of SIDES) {
      const [x, y, z] = body.face("nose", s * 0.18, 0.42, 0.09);
      roundLamp(a, body.isFar, "nose", [x, y, z], 0.055, { color: 0xffe9a8, code: CREAM.code }, CHROME, 0.04);
      for (const share of [0.38, 0.52]) body.bonnetSeam(Array.from({ length: 5 }, (_, i) => [0.68 + i * 0.17, (s * share) / 1] as const), false);
    }
    body.bonnetSeam([[0.62, 0.82], [1, 0.82], [1.3, 0.74], [1.4, 0.4], [1.41, 0]], true);
    body.door(0.57, 0.22);
    body.door(-0.33, 0.22);
    handles(body, a, -0.2, 0.73);
    body.strip(-1.1, 1.12, () => 0.215, 0.012, CHROME);
    exhaust(body, a, -1.5, 0.28, 0.2);
  },
};

const TEARDROP: Design = {
  plan: {
    nose: { depth: 0.62, square: 2.4 },
    tail: { depth: 0.7, square: 2.3 },
    waist: [[-2.03, 0.8], [-1.1, 0.95], [0, 1], [0.9, 1], [2.03, 0.93]],
    deck: [[-2.03, 0.62], [-1.75, 0.76], [-1.3, 0.86], [-0.6, 0.87], [0.6, 0.86], [1.1, 0.84], [1.6, 0.77], [2.03, 0.64]],
    sill: [[-2.03, 0.33], [-1.4, 0.22], [1.3, 0.2], [2.03, 0.28]],
    rails: RAILS,
    crown: 0.07,
    skinAt: allPainted,
    cabin: {
      foot: { front: 0.78, rear: -1.72, half: 0.68, halfRear: 0.55, bow: { depth: 0.26, square: 2.8 }, stern: { depth: 0.5, square: 2.5 } },
      top: { front: 0.34, rear: -0.92, half: 0.55, halfRear: 0.49, bow: { depth: 0.18, square: 2.8 }, stern: { depth: 0.3, square: 2.6 } },
      cant: [[-0.95, 1.275], [-0.3, 1.345], [0.34, 1.33]],
      crown: 0.09,
      bulge: 0.025,
      sash: [0.05, 0.92],
      windscreen: 0.62,
      backlight: 0.5,
      windows: [[0.03, 0.5], [0.545, 0.88]],
      roof: PAINTED,
      pillars: PAINTED,
      isLit: false,
    },
  },
  skirt: 0.58,
  archGap: 0.045,
  driver: TOWNSPEOPLE.professor,
  seating: { rows: [-0.06, -0.86], hip: 0.48, side: 0.31, width: 0.48, back: 0.42, color: 0x7d5a43 },
  helm: { ahead: 0.38, up: 0.85, tilt: -1.05 },
  dash: { ahead: 0.62, half: 0.6, color: 0x39435e },
  size: 0.96,
  dress(body, a) {
    headlamps(body, a, 0.545, 0.62, 0.1, 0.02);
    slats(body, "nose", 0.27, 0.48, 0.66, 4);
    for (const s of SIDES) body.patch("nose", [s * 0.3, s * 0.43], [0.49, 0.58], 0.006, DARK, 2);
    for (const s of SIDES) for (const up of [0.512, 0.558]) body.patch("nose", [s * 0.31, s * 0.42], [up - 0.011, up + 0.011], 0.016, CHROME, 2);
    indicators(body, a, "nose", 0.56, 0.45, 0.04);
    body.band("nose", 0.33, 0.41, 0.055, 0, CHROME, 0.66);
    body.band("tail", 0.36, 0.44, 0.055, 0, CHROME, 0.62);
    tailLamps(body, a, 0.46, 0.63, 0.052);
    indicators(body, a, "tail", 0.46, 0.52, 0.036);
    plate(body, a, "tail", 0.55, 0.02);
    plate(body, a, "nose", 0.37, 0.065);
    body.bonnetSeam([[0.56, 0.84], [1.1, 0.82], [1.6, 0.72], [1.72, 0.4], [1.74, 0]], true);
    body.door(0.62, 0.24);
    body.door(-0.42, 0.24);
    handles(body, a, -0.27, 0.74);
    body.strip(-1.55, 1.5, (ahead) => 0.6 + 0.02 * Math.cos(ahead), 0.01, CHROME);
    mirrors(body, a, spot(0.45, 0.68, 0.88), [0.14, 0, 0.1], true);
    exhaust(body, a, -2.02, 0.35, 0.25);
  },
};

const ESCARGOT_HALF = 0.74;
const ESCARGOT: Design = {
  plan: {
    nose: { depth: 0.5, square: 2.4 },
    tail: { depth: 0.4, square: 2.8 },
    waist: [[-1.85, 0.8], [-0.9, 0.9], [0, 0.92], [0.6, 0.84], [1.1, 0.58], [1.85, 0.44]],
    deck: [[-1.85, 0.72], [-1.6, 0.86], [-1.2, 0.94], [0.5, 0.95], [1, 0.9], [1.5, 0.8], [1.85, 0.66]],
    sill: [[-1.85, 0.4], [-1.2, 0.3], [0.7, 0.28], [1.85, 0.36]],
    rails: RAILS,
    crown: 0.09,
    skinAt: allPainted,
    cabin: {
      foot: { front: 0.72, rear: -1.62, half: 0.6, halfRear: 0.54, bow: { depth: 0.12, square: 4 }, stern: { depth: 0.5, square: 2.8 } },
      top: { front: 0.4, rear: -1, half: 0.545, halfRear: 0.5, bow: { depth: 0.08, square: 4 }, stern: { depth: 0.32, square: 2.8 } },
      cant: [[-1, 1.34], [-0.5, 1.47], [0, 1.5], [0.4, 1.46]],
      crown: 0.07,
      bulge: 0.015,
      sash: [0.05, 0.93],
      windscreen: 0.7,
      backlight: 0.44,
      windows: [[0.04, 0.43], [0.475, 0.86]],
      roof: { color: 0x4a4a55 },
      pillars: PAINTED,
      isLit: false,
    },
  },
  archGap: 0.05,
  driver: TOWNSPEOPLE.farmer,
  seating: { rows: [-0.12, -0.86], hip: 0.56, side: 0.29, width: 0.44, back: 0.42, color: 0x5f7f99 },
  helm: { ahead: 0.3, up: 0.92, tilt: -1.05 },
  dash: { ahead: 0.52, half: 0.52, color: 0x6d7480 },
  size: 0.97,
  dress(body, a) {
    const { front, rear } = FLEET.car_escargot.wheels;
    const wing = (at: number, radius: number, reach: number, width: number, inner: number) => {
      const rows = Array.from({ length: 11 }, (_, i) => {
        const angle = 0.06 + (i / 10) * (Math.PI - 0.1);
        const swell = 1 + 0.1 * Math.max(0, Math.cos(angle));
        const [ahead, up] = [at + Math.cos(angle) * radius * swell * reach, 0.32 + Math.sin(angle) * radius];
        const pinch = 1 - 0.25 * Math.max(0, Math.cos(angle)) ** 2;
        return [[inner, -0.05], [inner + (width - inner) * 0.35, 0.012], [inner + (width - inner) * 0.75, 0], [width * pinch, -0.06], [width * pinch + 0.008, -0.13]].map(([side, sink]): Vec => {
          const push = 1 + sink! / radius;
          return [side!, -(at + (ahead - at) * push), 0.32 + (up - 0.32) * push];
        });
      });
      for (const flip of [(p: Vec) => p, mirror]) a.sheet(rows.map((row) => row.map(flip)), flip(spot(at, (inner + width) / 2, 0.32)), () => PAINTED, 60);
    };
    wing(front.at, 0.44, 1.02, ESCARGOT_HALF, 0.36);
    wing(rear.at, 0.42, 1.05, ESCARGOT_HALF - 0.01, 0.5);
    for (const s of SIDES) {
      const lamp = spot(1.36, s * 0.45, 0.93);
      a.ball(0.1, [lamp[0], lamp[1] + 0.03, lamp[2]], PAINTED.color, 2, { stretch: [1, 1.15, 1], code: PAINTED.code });
      roundLamp(a, body.isFar, "nose", [lamp[0], lamp[1] - 0.06, lamp[2]], 0.092, LENS, CHROME, 0.05);
    }
    a.tube([spot(1.37, -0.45, 0.82), spot(1.4, 0, 0.85), spot(1.37, 0.45, 0.82)], 0.018, DARK.color, 5);
    slats(body, "nose", 0.19, 0.44, 0.72, 7, CHROME);
    a.tube([spot(1.62, -0.7, 0.4), spot(1.86, -0.55, 0.4), spot(1.92, 0, 0.4), spot(1.86, 0.55, 0.4), spot(1.62, 0.7, 0.4)], 0.026, CHROME.color, 6, { code: CHROME.code });
    body.band("tail", 0.4, 0.45, 0.05, 0, CHROME, 0.74);
    indicators(body, a, "nose", 0.3, 0.47, 0.035);
    tailLamps(body, a, 0.46, 0.62, 0.045);
    indicators(body, a, "tail", 0.46, 0.72, 0.034);
    plate(body, a, "tail", 0.56, 0.02);
    if (body.isFar) return;
    for (let i = 0; i < 9; i += 1) {
      const ahead = 0.32 - i * 0.16;
      const up = follow(body.plan.cabin.cant, ahead);
      a.tube([-1, -0.86, -0.5, 0, 0.5, 0.86, 1].map((share): Vec => spot(ahead, share * 0.535, up + 0.074 * Math.sqrt(1 - share * share * 0.98) + 0.004)), 0.011, 0x5d5d6a, 4);
    }
    for (const share of [-0.66, -0.4, -0.14, 0.14, 0.4, 0.66]) body.seam([0.75, 1, 1.25, 1.5].map((ahead) => {
      const [side] = body.flank(ahead, follow(body.plan.deck, ahead));
      return spot(ahead, side * share, follow(body.plan.deck, ahead) + 0.09 * (1 - share * share) + 0.002);
    }), 0.012, PAINTED);
    body.door(0.6, 0.32);
    body.door(-0.2, 0.32);
    body.door(-0.95, 0.42);
    handles(body, a, -0.08, 0.8);
    handles(body, a, -0.8, 0.8);
    mirrors(body, a, spot(0.52, 0.6, 0.98), [0.16, 0, 0.08], true);
  },
};

const QUATRELLE: Design = {
  plan: {
    nose: { depth: 0.3, square: 3.4 },
    tail: { depth: 0.22, square: 4 },
    waist: [[-1.8, 0.94], [-0.8, 1], [0.6, 1], [1.8, 0.9]],
    deck: [[-1.8, 0.88], [-1.2, 0.93], [0.6, 0.93], [1.1, 0.91], [1.55, 0.86], [1.8, 0.8]],
    sill: [[-1.8, 0.34], [-1.3, 0.27], [1.3, 0.26], [1.8, 0.33]],
    rails: CRISP,
    crown: 0.045,
    skinAt: allPainted,
    cabin: {
      foot: { front: 0.86, rear: -1.72, half: 0.665, halfRear: 0.635, bow: { depth: 0.13, square: 4 }, stern: { depth: 0.12, square: 4 } },
      top: { front: 0.48, rear: -1.42, half: 0.575, halfRear: 0.555, bow: { depth: 0.1, square: 4 }, stern: { depth: 0.11, square: 4 } },
      cant: [[-1.45, 1.42], [-0.6, 1.465], [0.5, 1.44]],
      crown: 0.055,
      bulge: 0.008,
      sash: [0.05, 0.92],
      windscreen: 0.68,
      backlight: 0.66,
      windows: [[0.03, 0.345], [0.375, 0.69], [0.725, 0.975]],
      roof: PAINTED,
      pillars: PAINTED,
      isLit: false,
    },
  },
  archGap: 0.05,
  driver: TOWNSPEOPLE.nurse,
  seating: { rows: [0.02, -0.72], hip: 0.55, side: 0.31, width: 0.48, back: 0.44, color: 0x6d7f5b },
  helm: { ahead: 0.42, up: 0.92, tilt: -0.95 },
  dash: { ahead: 0.66, half: 0.58, color: 0x39435e },
  size: 0.98,
  dress(body, a) {
    slats(body, "nose", 0.6, 0.62, 0.77, 5, CHROME);
    headlamps(body, a, 0.46, 0.695, 0.084, 0.03);
    indicators(body, a, "nose", 0.5, 0.52, 0.036);
    body.band("nose", 0.4, 0.46, 0.055, 0.04, CHROME);
    body.band("tail", 0.4, 0.46, 0.055, 0.04, CHROME);
    tailPanels(body, 0.52, 0.62, 0.54, 0.74);
    plate(body, a, "nose", 0.5, 0.02);
    plate(body, a, "tail", 0.6, 0.02);
    body.bonnetSeam([[0.76, 0.97], [1.3, 0.97], [1.66, 0.95]], true);
    for (const ahead of [0.76, -0.08, -0.9]) body.door(ahead, 0.3);
    handles(body, a, 0.05, 0.8);
    handles(body, a, -0.76, 0.8);
    body.strip(-1.62, 1.6, () => 0.66, 0.012, DARK);
    mirrors(body, a, spot(0.62, 0.66, 0.97), [0.13, 0, 0.08], false);
    if (body.isFar) return;
    for (const s of SIDES) a.tube([-1.3, -0.8, -0.2, 0.3].map((ahead) => spot(ahead, s * 0.42, 1.535)), 0.014, CHROME.color, 5, { code: CHROME.code });
    for (const ahead of [-1.2, -0.7, -0.2, 0.2]) a.tube([spot(ahead, -0.42, 1.535), spot(ahead, 0.42, 1.535)], 0.012, CHROME.color, 5, { code: CHROME.code });
    a.box([0.36, 0.66, 0.2], spot(-0.75, -0.18, 1.645), 0x9b5d3c, 0.03);
    a.box([0.37, 0.04, 0.21], spot(-0.6, -0.18, 1.645), 0x5a3426, 0.01);
    a.box([0.37, 0.04, 0.21], spot(-0.9, -0.18, 1.645), 0x5a3426, 0.01);
    a.box([0.34, 0.42, 0.16], spot(-0.55, 0.22, 1.625), 0x57a39a, 0.05);
  },
};

function estate(isTaxi: boolean): Design {
  const cabin: BodyPlan["cabin"] = {
    foot: { front: 0.86, rear: isTaxi ? -1.55 : -2.16, half: 0.77, halfRear: 0.745, bow: { depth: 0.15, square: 4.2 }, stern: { depth: 0.13, square: 4.4 } },
    top: { front: 0.28, rear: isTaxi ? -1.02 : -1.86, half: 0.645, halfRear: 0.63, bow: { depth: 0.12, square: 4.2 }, stern: { depth: 0.12, square: 4.4 } },
    cant: [[-1.9, 1.365], [-0.6, 1.4], [0.3, 1.375]],
    crown: 0.05,
    bulge: 0.012,
    sash: [0.05, 0.92],
    windscreen: 0.68,
    backlight: 0.66,
    windows: isTaxi ? [[0.03, 0.47], [0.505, 0.95]] : [[0.02, 0.32], [0.35, 0.63], [0.67, 0.975]],
    roof: PAINTED,
    pillars: PAINTED,
    isLit: false,
  };
  return {
    plan: {
      nose: { depth: 0.24, square: 4.4 },
      tail: { depth: 0.2, square: 4.6 },
      waist: [[-2.25, 0.96], [-1, 1], [0.8, 1], [2.25, 0.95]],
      deck: [[-2.25, 0.88], [-1, 0.9], [0.7, 0.9], [1.4, 0.87], [2.25, 0.81]],
      sill: [[-2.25, 0.34], [-1.5, 0.23], [1.5, 0.22], [2.25, 0.28]],
      rails: CRISP,
      crown: 0.035,
      skinAt: allPainted,
      cabin,
    },
    archGap: 0.05,
    driver: isTaxi ? TOWNSPEOPLE.cabbie : TOWNSPEOPLE.father,
    seating: { rows: [-0.12, -0.92], hip: 0.5, side: 0.36, width: 0.52, back: 0.46, color: isTaxi ? 0x39435e : 0xb08a5c },
    helm: { ahead: 0.34, up: 0.86, tilt: -1.05 },
    dash: { ahead: 0.62, half: 0.68, color: 0x2a3350 },
    size: 1,
    dress(body, a) {
      slats(body, "nose", 0.36, 0.56, 0.73, 6);
      for (const s of SIDES) {
        body.patch("nose", [s * 0.4, s * 0.66], [0.555, 0.735], 0.01, CHROME, 2);
        body.patch("nose", [s * 0.415, s * 0.65], [0.565, 0.725], 0.014, DARK, 2);
        roundLamp(a, body.isFar, "nose", body.face("nose", s * 0.532, 0.645, 0.02), 0.072, LENS, CHROME, 0.02);
        body.patch("nose", [s * 0.69, s * 0.79], [0.57, 0.72], 0.012, s > 0 ? TURN.left : TURN.right, 2);
      }
      body.band("nose", 0.35, 0.47, 0.085, 0.09, DARK);
      body.band("nose", 0.4, 0.425, 0.095, 0.09, CHROME);
      body.band("tail", 0.37, 0.49, 0.085, 0.09, DARK);
      body.band("tail", 0.42, 0.445, 0.095, 0.09, CHROME);
      tailPanels(body, 0.62, 0.77, 0.52, 0.79);
      plate(body, a, "nose", 0.5, 0.05);
      plate(body, a, "tail", 0.64, 0.02);
      body.bonnetSeam([[0.75, 0.95], [1.5, 0.95], [2.05, 0.94], [2.09, 0.5], [2.1, 0]], true);
      for (const ahead of [0.72, -0.24, -1.02]) body.door(ahead, 0.27);
      handles(body, a, -0.1, 0.77);
      handles(body, a, -0.9, 0.77);
      body.strip(-2, 1.98, () => 0.57, 0.014, DARK);
      mirrors(body, a, spot(0.5, 0.77, 0.95), [0.13, 0, 0.07], false);
      exhaust(body, a, -2.2, 0.45, 0.27);
      if (isTaxi) {
        a.box([0.62, 0.2, 0.15], spot(-0.3, 0, 1.51), 0xfff0b8, 0.04, { glow: true });
        a.box([0.66, 0.24, 0.03], spot(-0.3, 0, 1.445), DARK.color, 0.01);
        for (let i = 0; i < 26 && !body.isFar; i += 1) {
          for (const s of SIDES) {
            const [side, y, z] = body.flank(1.22 - i * 0.09, 0.665 + 0.042 * (i % 2), 0.003);
            a.box([0.006, 0.09, 0.042], [side * s, y, z], DARK.color);
          }
        }
        return;
      }
      if (body.isFar) return;
      for (const s of SIDES) a.tube([-1.7, -1.6, -0.6, 0.05, 0.15].map((ahead, i) => spot(ahead, s * 0.52, i % 4 === 0 ? 1.43 : 1.5)), 0.014, CHROME.color, 5, { code: CHROME.code });
      a.at(spot(-0.75, 0.16, 1.535), [0, 0, 0.02], () => {
        a.lathe([[0, -1.15], [0.12, -0.75], [0.17, 0], [0.13, 0.75], [0, 1.1]], [0, 0, 0], 0xe98b7e, 12, { turn: [Math.PI / 2, 0, 0], stretch: [1, 0.36, 1], smooth: 60 });
      });
      dog(a, spot(-1.5, -0.28, 0.86));
    },
  };
}

function dog(a: Carver, at: Vec): void {
  const [coat, dark] = [0xe9d2ab, 0x8f5b3c];
  a.at(at, [0, 0, 0], () => {
    a.ball(0.13, [0, 0, -0.06], coat, 2, { stretch: [0.9, 1.1, 1.3] });
    a.ball(0.1, [0, -0.05, 0.19], coat, 2, { stretch: [0.95, 1.05, 1] });
    a.ball(0.055, [0, -0.15, 0.165], coat, 1, { stretch: [0.9, 1.3, 0.8] });
    a.ball(0.024, [0, -0.215, 0.18], 0x2a2230, 1);
    for (const s of SIDES) {
      a.ball(0.05, [s * 0.09, -0.02, 0.19], dark, 1, { stretch: [0.45, 0.9, 1.6] });
      a.ball(0.014, [s * 0.042, -0.135, 0.215], 0x2a2230, 1);
    }
  });
}

const CAMPER_BELT = 0.98;
const CAMPER: Design = {
  plan: {
    nose: { depth: 0.36, square: 3.1 },
    tail: { depth: 0.24, square: 4 },
    waist: [[-2.18, 0.97], [-1, 1], [1, 1], [2.18, 0.96]],
    deck: [[-2.18, CAMPER_BELT], [2.18, CAMPER_BELT]],
    sill: [[-2.18, 0.34], [-1.6, 0.26], [1.6, 0.26], [2.18, 0.32]],
    rails: SLAB.map((rail) => ({ ...rail, front: rail.at > 0.8 ? 0.02 : rail.front, rear: rail.at > 0.8 ? 0.02 : rail.rear, side: rail.at > 0.8 ? 0.025 : rail.side })),
    crown: 0,
    skinAt: (rail) => (rail < 0.7 ? PAINTED : CREAM),
    cabin: {
      foot: { front: 2.155, rear: -2.155, half: 0.835, halfRear: 0.82, bow: { depth: 0.35, square: 3.1 }, stern: { depth: 0.24, square: 4 } },
      top: { front: 1.82, rear: -2.02, half: 0.75, halfRear: 0.74, bow: { depth: 0.28, square: 3.2 }, stern: { depth: 0.22, square: 4 } },
      cant: [[-2.05, 1.72], [0, 1.76], [1.85, 1.73]],
      crown: 0.16,
      bulge: 0.02,
      sash: [0.08, 0.88],
      windscreen: 0.7,
      backlight: 0.6,
      windows: [[0.02, 0.235], [0.285, 0.5], [0.54, 0.735], [0.775, 0.965]],
      roof: CREAM,
      pillars: CREAM,
      isLit: false,
    },
  },
  archGap: 0.05,
  driver: TOWNSPEOPLE.surfer,
  seating: { rows: [1.05, -0.35], hip: 0.78, side: 0.38, width: 0.52, back: 0.44, color: 0xd8c08f },
  helm: { ahead: 1.55, up: 1.08, tilt: -0.5 },
  dash: { ahead: 1.84, half: 0.66, color: 0x39435e },
  size: 1,
  dress(body, a) {
    headlamps(body, a, 0.56, 0.69, 0.1, 0.015);
    for (const s of SIDES) body.patch("nose", [s * 0.47, s * 0.66], [0.87, 0.925], 0.014, s > 0 ? TURN.left : TURN.right, 2);
    slats(body, "nose", 0.36, 0.86, 0.93, 3, DARK, CREAM);
    if (!body.isFar) a.at(body.face("nose", 0, 0.7, 0.07), [0.05, 0, -Math.PI / 2], () => carveWheel(a, "van"));
    body.band("nose", 0.35, 0.45, 0.07, 0.12, CREAM);
    body.band("tail", 0.37, 0.47, 0.06, 0.08, CREAM);
    tailPanels(body, 0.66, 0.76, 0.56, 0.82);
    plate(body, a, "nose", 0.4, 0.085);
    plate(body, a, "tail", 0.6, 0.02);
    body.strip(-1.93, 1.8, () => 0.77, 0.01, CHROME);
    for (const ahead of [1.78, 0.88]) body.door(ahead, 0.3);
    body.door(-0.25, 0.3);
    handles(body, a, 1, 0.86);
    mirrors(body, a, spot(1.66, 0.82, 1.06), [0.17, 0, 0.12], true);
    if (body.isFar) return;
    for (const s of SIDES) {
      for (let i = 0; i < 6; i += 1) {
        const [side, y, z] = body.flank(-1.72 - i * 0.05, 0.89, 0.004);
        a.box([0.012, 0.022, 0.1], [side * s, y, z], DARK.color);
      }
      a.tube([-1.5, -0.6, 0.3].map((ahead) => spot(ahead, s * 0.5, 1.945)), 0.016, 0xcf9a5b, 5);
      for (const ahead of [-1.35, 0.15]) a.tube([spot(ahead, s * 0.5, 1.945), spot(ahead, s * 0.52, 1.85)], 0.014, CHROME.color, 5, { code: CHROME.code });
    }
    for (let i = 0; i < 6; i += 1) a.box([0.98, 0.07, 0.02], spot(-1.35 + i * 0.3, 0, 1.955), 0xcf9a5b, 0.006);
    a.box([0.46, 0.7, 0.18], spot(-0.95, 0.2, 2.055), 0x57a39a, 0.05);
    a.cylinder(0.11, 0.8, spot(-0.1, -0.4, 2.07), 0xe98b7e, 0.03, 10, { turn: [0, Math.PI / 2, 0] });
    for (const s of SIDES) {
      for (const [at, wide] of [[0.28, 0.12], [-0.42, 0.1], [-0.66, 0.12], [-1.24, 0.1], [-1.5, 0.12]] as const) {
        const folds = Array.from({ length: 7 }, (_, i) => [at - (i / 6) * wide, 0.755 - (i % 2) * 0.022] as const);
        a.sheet([1.1, 1.62].map((up) => folds.map(([ahead, side]) => spot(ahead, s * (side - (up - 1.1) * 0.09), up))), spot(at, 0, 1.36), () => ({ color: 0xeabf62 }), 20);
      }
    }
  },
};

const BAKER_BELT = 1.16;
const BAKER: Design = {
  plan: {
    nose: { depth: 0.2, square: 3.4 },
    tail: { depth: 0.1, square: 6 },
    waist: [[-2.13, 1], [0.5, 1], [1.2, 0.97], [2.13, 0.84]],
    deck: [[-2.13, BAKER_BELT], [1, BAKER_BELT], [1.7, 1.13], [2.13, 1.06]],
    sill: [[-2.13, 0.3], [1.4, 0.28], [2.13, 0.32]],
    rails: SLAB.map((rail) => ({ ...rail, side: rail.at > 0.8 ? 0.012 : rail.side * 0.6, rear: rail.at > 0.8 ? 0.012 : rail.rear, front: rail.front * 1.3 })),
    crown: 0.06,
    skinAt: allPainted,
    cabin: {
      foot: { front: 1.62, rear: -2.115, half: 0.93, halfRear: 0.955, bow: { depth: 0.14, square: 4 }, stern: { depth: 0.1, square: 6 } },
      top: { front: 1.32, rear: -2.09, half: 0.9, halfRear: 0.94, bow: { depth: 0.12, square: 4 }, stern: { depth: 0.1, square: 6 } },
      cant: [[-2.1, 2.1], [0.6, 2.1], [1.32, 2.03]],
      crown: 0.12,
      bulge: 0.01,
      sash: [0.06, 0.86],
      windscreen: 0.7,
      backlight: 0.4,
      windows: [[0.025, 0.225]],
      roof: PAINTED,
      pillars: PAINTED,
      isLit: false,
    },
  },
  archGap: 0.06,
  driver: TOWNSPEOPLE.baker,
  seating: { rows: [0.7], hip: 0.86, side: 0.42, width: 0.5, back: 0.44, color: 0x8f5b3c },
  helm: { ahead: 1.18, up: 1.2, tilt: -0.75 },
  dash: { ahead: 1.42, half: 0.78, color: 0x6d7480 },
  size: 1,
  dress(body, a) {
    slats(body, "nose", 0.3, 0.5, 0.96, 7, CHROME);
    headlamps(body, a, 0.54, 0.8, 0.105, 0.05);
    indicators(body, a, "nose", 0.56, 0.6, 0.042);
    body.band("nose", 0.36, 0.46, 0.09, 0.16, CHROME);
    tailLamps(body, a, 0.84, 0.72, 0.05);
    indicators(body, a, "tail", 0.84, 0.86, 0.04);
    body.band("tail", 0.34, 0.42, 0.06, 0.01, DARK);
    plate(body, a, "nose", 0.41, 0.105);
    plate(body, a, "tail", 0.6, 0.02);
    const sign = (s: number) => {
      const [side] = body.flank(-0.6, 1.5);
      a.at(spot(-0.75, s * (Math.abs(side) + 0.012), 1.62), [0, 0, (s * Math.PI) / 2], () => {
        a.box([1.8, 0.016, 0.52], [0, 0, 0], CREAM.color, 0.006, { code: CREAM.code });
        a.write("BAKERY", 0.23, [0, -0.016, 0.02], 0x9b4a3c, [0, 0, 0], 0.02);
        a.box([1.62, 0.022, 0.018], [0, -0.002, -0.19], 0xd9a13a);
      });
    };
    for (const s of SIDES) if (!body.isFar) sign(s);
    if (body.isFar) return;
    for (let i = 0; i < 9; i += 1) {
      const up = 0.46 + i * 0.075;
      const from = up < 0.76 ? 0.8 : 1.4;
      body.strip(up < 0.76 ? -0.76 : -2, from, () => up, 0.011, PAINTED);
      if (up < 0.76) body.strip(-2, -1.68, () => up, 0.011, PAINTED);
    }
    for (let i = 0; i < 10; i += 1) {
      const y = 0.18 * i + 0.1;
      a.tube([-0.93, -0.8, -0.4, 0, 0.4, 0.8, 0.93].map((side): Vec => [side, y, 2.1 + 0.125 * Math.sqrt(Math.max(0, 1 - (side / 0.945) ** 2))]), 0.012, PAINTED.color, 4, { code: PAINTED.code });
    }
    for (const ahead of [1.34, 0.56]) body.door(ahead, 0.32);
    handles(body, a, 0.7, 1.02);
    mirrors(body, a, spot(1.42, 0.9, 1.24), [0.17, -0.04, 0.16], true);
    body.seam([body.face("tail", 0, 0.42, 0.004), body.face("tail", 0, 1.14, 0.004)]);
    a.box([0.06, 0.03, 0.1], body.face("tail", 0.07, 1, 0.02), CHROME.color, 0.01, { code: CHROME.code });
    for (let i = 0; i < 3; i += 1) a.box([1.5, 0.5, 0.05], spot(-0.35, 0, 0.75 + i * 0.4), 0xcf9a5b, 0.01);
  },
};

const DESIGNS: Readonly<Record<CarName, Design>> = {
  car_bambino: BAMBINO,
  car_escargot: ESCARGOT,
  car_cooper: COOPER,
  car_teardrop: TEARDROP,
  car_quatrelle: QUATRELLE,
  car_wagon: estate(false),
  car_taxi: estate(true),
  car_camper: CAMPER,
  car_baker: BAKER,
};

export interface CarvedCar {
  readonly body: Carver;
  readonly glass: Carver;
}

export function carveCar(name: CarName, isFar: boolean): CarvedCar {
  const design = DESIGNS[name];
  const { length, halfWidth, wheels } = FLEET[name];
  const [body, glass] = [new Carver(31, isFar ? 0 : 0.5), new Carver(32, 0)];
  const radius = wheels.radius + design.archGap;
  const arches = [wheels.front, wheels.rear].map(({ at }, i) => ({ at, radius, up: wheels.radius, skirt: i === 1 && design.skirt !== undefined ? design.skirt : Infinity }));
  const shell = new Coachwork(body, glass, { ...design.plan, length, half: halfWidth, arches }, isFar);
  shell.build();
  design.dress(shell, body);
  if (isFar) {
    for (const { at, track } of [wheels.front, wheels.rear]) for (const s of SIDES) carveFarWheel(body, spot(at, s * track, wheels.radius), wheels.radius, wheels.width);
    return { body, glass };
  }
  const { seating, helm, dash, driver, size } = design;
  seats(body, seating);
  dashboard(body, dash.ahead, follow(design.plan.deck, dash.ahead) + 0.02, dash.half, dash.color);
  steeringWheel(body, helm.ahead, seating.side, helm.up, helm.tilt);
  carveDriver(body, driver, [seating.rows[0]!, seating.side, seating.hip], [helm.ahead, helm.up], size);
  wipers(shell, body);
  return { body, glass };
}
