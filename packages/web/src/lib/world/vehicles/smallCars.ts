import { CHROME, CREAM, DARK, PAINTED, spot } from "./bodyPlan.ts";
import { allPainted, CRISP, type Design, RAILS } from "./design.ts";
import { TOWNSPEOPLE } from "./people.ts";
import { exhaust, handles, headlamps, indicators, mirrors, plate, roundLamp, SIDES, slats, tailLamps, tailPanels } from "./trim.ts";

export const BAMBINO: Design = {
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

export const COOPER: Design = {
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

export const QUATRELLE: Design = {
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
