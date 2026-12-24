import { Carver } from "../carver.ts";
import { blend } from "../sculptor.ts";
import { AWNING } from "../shopPlan.ts";
import { BRASS, CREAM, IRON, LIT, SIDES, STEEL, UP, WHITE } from "../shopJoinery.ts";
import { curved, GLOSSY, POLISHED, screw } from "./fittings.ts";

const { out, drop } = AWNING;
const [FRONT, HEM] = [-out + 0.025, -drop - 0.022];
const ELBOW = [0, -out * 0.52, -drop - 0.2] as const;
const PILASTER = 0.08;
const PIVOT = -PILASTER - 0.034;
const LAMP = { out: 0.52, low: -0.12 } as const;

function awningArm(): Carver {
  const a = new Carver(383, 0);
  a.closeUp(() => {
    a.box([0.04, PILASTER, 0.12], [0, -PILASTER / 2, -0.72], IRON, 0.003);
    a.box([0.05, 0.014, 0.2], [0, -PILASTER - 0.007, -0.72], IRON, 0.004, GLOSSY);
    for (const z of [-0.79, -0.65]) screw(a, [0, -PILASTER - 0.015, z], [UP, 0, 0], STEEL);
    for (const s of SIDES) a.box([0.008, 0.05, 0.06], [s * 0.014, PIVOT, -0.72], IRON, 0.003, GLOSSY);
    a.tube([[0, PIVOT, -0.72], ELBOW], 0.0125, IRON, 9, GLOSSY);
    a.tube([ELBOW, [0, FRONT, HEM - 0.012]], 0.0105, IRON, 9, GLOSSY);
    a.at([0, 0, 0], [0, UP, 0], () => {
      for (const [height, front, radius] of [[-0.72, PIVOT, 0.013], [ELBOW[2], ELBOW[1], 0.021], [HEM - 0.012, FRONT, 0.015]] as const) a.cylinder(radius, 0.036, [-height, front, -0.018], blend(IRON, STEEL, 0.35), 0.004, 14, GLOSSY);
    });
    a.tube(curved([[0.02, ELBOW[1], ELBOW[2] + 0.02], [0.024, -0.32, -0.44], [0.02, -0.09, -0.12]], 4), 0.0035, STEEL, 6, POLISHED);
  }, () => {
    a.tube([[0, -0.02, -0.72], ELBOW, [0, FRONT, HEM]], 0.0125, IRON, 4);
  });
  return a;
}

function awningRail(): Carver {
  const a = new Carver(384, 0);
  const along = (radius: number, y: number, z: number, color: number, sides: number) => a.tube([[-0.5, y, z], [0.5, y, z]], radius, color, sides, GLOSSY);
  a.closeUp(() => {
    along(0.016, FRONT, HEM, IRON, 10);
    along(0.034, -0.062, -0.052, blend(CREAM, IRON, 0.25), 14);
    a.box([1, 0.1, 0.012], [0, -0.055, 0.014], IRON, 0.004, GLOSSY);
    a.box([1, 0.01, 0.05], [0, -0.103, -0.006], IRON, 0.003, GLOSSY);
  }, () => {
    along(0.016, FRONT, HEM, IRON, 4);
    a.box([1, 0.1, 0.07], [0, -0.05, -0.01], IRON);
  });
  return a;
}

function signLamp(): Carver {
  const a = new Carver(385, 0);
  a.closeUp(() => {
    a.lathe([[0.048, 0], [0.05, 0.004], [0.046, 0.012], [0.026, 0.018], [0.018, 0.026]], [0, 0, 0], IRON, 18, { ...GLOSSY, turn: [UP, 0, 0], smooth: 45 });
    for (const s of SIDES) screw(a, [s * 0.034, -0.013, 0]);
    a.tube(curved([[0, -0.015, 0], [0, -0.13, 0.035], [0, -0.29, 0.1], [0, -0.44, 0.09], [0, -LAMP.out, 0.02], [0, -LAMP.out, -0.02]], 4), 0.0105, IRON, 9, GLOSSY);
    a.at([0, -LAMP.out, LAMP.low], [0.42, 0, 0], () => {
      a.lathe([[0.014, 0.112], [0.026, 0.104], [0.03, 0.086], [0.034, 0.07], [0.062, 0.058], [0.105, 0.028], [0.13, -0.008], [0.137, -0.03], [0.139, -0.036], [0.134, -0.039]], [0, 0, 0], IRON, 24, { ...GLOSSY, isOpen: true, smooth: 55 });
      a.lathe([[0.134, -0.039], [0.126, -0.008], [0.1, 0.024], [0.05, 0.052]], [0, 0, 0], WHITE, 24, { isOpen: true, smooth: 60 });
      a.lathe([[0.02, 0.05], [0.024, 0.02], [0.018, 0.018]], [0, 0, 0], BRASS, 12, { ...POLISHED, isOpen: true });
      a.lathe([[0, -0.046], [0.024, -0.04], [0.038, -0.02], [0.034, 0.004], [0.018, 0.022]], [0, 0, 0], 0xffdf9e, 16, { ...LIT, isOpen: true, smooth: 80 });
    });
  }, () => {
    a.tube([[0, 0, 0], [0, -0.3, 0.1], [0, -LAMP.out, 0]], 0.0105, IRON, 4);
    a.at([0, -LAMP.out, LAMP.low], [0.42, 0, 0], () => {
      a.lathe([[0.137, -0.036], [0.1, 0.03], [0.02, 0.1]], [0, 0, 0], IRON, 8, { isOpen: true, smooth: 50 });
      a.ball(0.04, [0, 0, -0.012], 0xffdf9e, 1, LIT);
    });
  });
  return a;
}

export const SHOPFRONT_PROPS = { awning_arm: awningArm, awning_rail: awningRail, sign_lamp: signLamp } satisfies Readonly<Record<string, () => Carver>>;
