import type { Carver } from "../carver.ts";
import type { Vec } from "../sculptor.ts";
import { loadBakery } from "./bakery.ts";
import { CHROME, CREAM, DARK, PAINTED, spot } from "./bodyPlan.ts";
import { WHEEL_RADIUS, WHEEL_WIDTH } from "./catalog.ts";
import { allPainted, type Design, SLAB } from "./design.ts";
import { TOWNSPEOPLE } from "./people.ts";
import { carveFarWheel, carveWheel, handles, headlamps, indicators, mirrors, plate, SIDES, slats, tailLamps, tailPanels, TURN } from "./trim.ts";

const CAMPER_BELT = 0.98;

function furnishCamper(a: Carver): void {
  a.box([1.4, 1.1, 0.12], spot(-1.5, 0, 0.86), 0xf6eedc, 0.03);
  a.box([1.42, 0.66, 0.05], spot(-1.3, 0, 0.93), 0xc8553d, 0.02);
  for (const ahead of [-1.14, -1.46]) a.box([1.43, 0.07, 0.054], spot(ahead, 0, 0.932), 0xeabf62);
  a.mirrored(() => a.box([0.5, 0.26, 0.12], spot(-1.86, 0.33, 0.98), 0x9fc7b4, 0.05));
  a.box([0.46, 0.34, 0.72], spot(-0.76, -0.5, 0.66), 0x57a39a, 0.02);
  a.box([0.48, 0.36, 0.03], spot(-0.76, -0.5, 1.03), 0xcf9a5b);
  a.lathe([[0.075, 0], [0.085, 0.05], [0.05, 0.12], [0.012, 0.13], [0.014, 0.155], [0, 0.16]], spot(-0.72, -0.42, 1.045), 0xc94b3e, 9, { isOpen: true, smooth: 80 });
  a.tube([spot(-0.72, -0.35, 1.09), spot(-0.72, -0.31, 1.15)], 0.012, 0xc94b3e, 4);
  a.cylinder(0.035, 0.08, spot(-0.8, -0.6, 1.085), 0xf6eedc, 0.004, 7);
}

export const CAMPER: Design = {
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
    body.patch("nose", [0.47, 0.66], [0.87, 0.925], 0.014, TURN, 2);
    slats(body, "nose", 0.36, 0.86, 0.93, 3, DARK, CREAM);
    a.at(body.face("nose", 0, 0.7, 0.07), [0.05, 0, -Math.PI / 2], () => (body.isFar ? carveFarWheel(a, [WHEEL_WIDTH / 2, 0, 0], WHEEL_RADIUS, WHEEL_WIDTH) : carveWheel(a, "van")));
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
    furnishCamper(a);
    a.mirrored(() => {
      for (let i = 0; i < 6; i += 1) a.box([0.012, 0.022, 0.1], body.flank(-1.72 - i * 0.05, 0.89, 0.004), DARK.color);
      a.tube([-1.5, -0.6, 0.3].map((ahead) => spot(ahead, 0.5, 1.945)), 0.016, 0xcf9a5b, 5);
      for (const ahead of [-1.35, 0.15]) a.tube([spot(ahead, 0.5, 1.945), spot(ahead, 0.52, 1.85)], 0.014, CHROME.color, 5, { code: CHROME.code });
      for (const [at, wide] of [[0.28, 0.12], [-0.42, 0.1], [-0.66, 0.12], [-1.24, 0.1], [-1.5, 0.12]] as const) {
        const folds = Array.from({ length: 7 }, (_, i) => [at - (i / 6) * wide, 0.755 - (i % 2) * 0.022] as const);
        a.sheet([1.1, 1.62].map((up) => folds.map(([ahead, side]) => spot(ahead, side - (up - 1.1) * 0.09, up))), spot(at, 0, 1.36), () => ({ color: 0xeabf62 }), 20);
      }
    });
    for (let i = 0; i < 6; i += 1) a.box([0.98, 0.07, 0.02], spot(-1.35 + i * 0.3, 0, 1.955), 0xcf9a5b, 0.006);
    a.box([0.46, 0.7, 0.18], spot(-0.95, 0.2, 2.055), 0x57a39a, 0.05);
    a.cylinder(0.11, 0.8, spot(-0.1, -0.4, 2.07), 0xe98b7e, 0.03, 10, { turn: [0, Math.PI / 2, 0] });
  },
};

const BAKER_BELT = 1.16;
export const BAKER: Design = {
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
    mirrors(body, a, spot(1.42, 0.9, 1.24), [0.17, -0.04, 0.16], true);
    if (body.isFar) return;
    for (let i = 0; i < 9; i += 1) {
      const up = 0.46 + i * 0.075;
      const from = up < 0.76 ? 0.8 : 1.4;
      body.strip(up < 0.76 ? -0.76 : -2, from, () => up, 0.011, PAINTED, 4);
      if (up < 0.76) body.strip(-2, -1.68, () => up, 0.011, PAINTED, 1);
    }
    for (let i = 0; i < 10; i += 1) {
      const y = 0.18 * i + 0.1;
      a.tube([-0.93, -0.8, -0.4, 0, 0.4, 0.8, 0.93].map((side): Vec => [side, y, 2.1 + 0.125 * Math.sqrt(Math.max(0, 1 - (side / 0.945) ** 2))]), 0.012, PAINTED.color, 4, { code: PAINTED.code });
    }
    for (const ahead of [1.34, 0.56]) body.door(ahead, 0.32);
    handles(body, a, 0.7, 1.02);
    body.seam([body.face("tail", 0, 0.42, 0.004), body.face("tail", 0, 1.14, 0.004)]);
    a.box([0.06, 0.03, 0.1], body.face("tail", 0.07, 1, 0.02), CHROME.color, 0.01, { code: CHROME.code });
    loadBakery(a, spot(0.78, -0.42, 0.89));
  },
};
