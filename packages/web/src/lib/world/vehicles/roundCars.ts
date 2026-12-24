import type { Vec } from "../sculptor.ts";
import { CHROME, DARK, follow, mirror, PAINTED, spot } from "./bodyPlan.ts";
import { FLEET } from "./catalog.ts";
import { allPainted, type Design, RAILS } from "./design.ts";
import { TOWNSPEOPLE } from "./people.ts";
import { exhaust, handles, headlamps, indicators, LENS, mirrors, plate, roundLamp, SIDES, slats, tailLamps } from "./trim.ts";

export const TEARDROP: Design = {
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
export const ESCARGOT: Design = {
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
      a.tube([lamp, spot(1.3, s * 0.4, 0.82), spot(1.22, s * 0.24, 0.8)], 0.02, PAINTED.color, 5, { code: PAINTED.code });
      a.ball(0.1, [lamp[0], lamp[1] + 0.03, lamp[2]], PAINTED.color, 2, { stretch: [1, 1.15, 1], code: PAINTED.code });
      roundLamp(a, body.isFar, "nose", [lamp[0], lamp[1] - 0.06, lamp[2]], 0.092, LENS, CHROME, 0.05);
    }
    slats(body, "nose", 0.19, 0.44, 0.72, 7, CHROME);
    a.tube([spot(1.62, -0.7, 0.4), spot(1.86, -0.55, 0.4), spot(1.92, 0, 0.4), spot(1.86, 0.55, 0.4), spot(1.62, 0.7, 0.4)], 0.026, CHROME.color, 6, { code: CHROME.code });
    body.band("tail", 0.4, 0.45, 0.05, 0, CHROME, 0.74);
    indicators(body, a, "nose", 0.3, 0.47, 0.035);
    tailLamps(body, a, 0.46, 0.62, 0.045);
    indicators(body, a, "tail", 0.46, 0.72, 0.034);
    plate(body, a, "tail", 0.56, 0.02);
    mirrors(body, a, spot(0.52, 0.6, 0.98), [0.16, 0, 0.08], true);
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
  },
};
