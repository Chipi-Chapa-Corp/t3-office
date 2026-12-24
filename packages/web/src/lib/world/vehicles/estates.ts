import type { Carver } from "../carver.ts";
import type { Vec } from "../sculptor.ts";
import { type BodyPlan, CHROME, DARK, PAINTED, spot } from "./bodyPlan.ts";
import { allPainted, CRISP, type Design } from "./design.ts";
import { TOWNSPEOPLE } from "./people.ts";
import { exhaust, handles, LENS, mirrors, plate, roundLamp, SIDES, slats, tailPanels, TURN } from "./trim.ts";

export function estate(isTaxi: boolean): Design {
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
