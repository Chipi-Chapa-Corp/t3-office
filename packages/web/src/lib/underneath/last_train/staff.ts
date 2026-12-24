import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";

const [COAT, COAT_DARK, BRASS, VOID, GLOVE, CAP, BAND] = [0x1f2a3d, 0x121926, 0xb48f45, 0x030303, 0xe6dfcf, 0x18202f, 0x7c2228] as const;
const SIDES = [-1, 1] as const;

export const CONDUCTOR = { shoulder: [-0.21, 1.42], head: 1.68 } as const;

export const STAFF_MODELS = {
  conductor: () => {
    const a = new Carver(5301, 0.4);
    a.lathe([[0.27, 0.05], [0.24, 0.4], [0.2, 0.85], [0.19, 1.05], [0.23, 1.36], [0.17, 1.47], [0.07, 1.52]], [0, 0, 0], COAT, 16, { smooth: 60, stretch: [1, 0.72, 1] });
    for (const side of SIDES) {
      a.box([0.1, 0.24, 0.07], [side * 0.09, -0.04, 0.035], VOID, 0.02);
      for (let i = 0; i < 5; i += 1) a.ball(0.014, [side * 0.055, -0.155 - (i < 2 ? 0.01 : 0), 0.92 + i * 0.105], BRASS, 1);
      a.box([0.11, 0.09, 0.022], [side * 0.18, 0, 1.45], BRASS, 0.006);
    }
    a.ball(0.108, [0, 0.01, CONDUCTOR.head - 0.03], VOID, 2, { stretch: [0.9, 0.95, 1.15] });
    a.lathe([[0.115, 0], [0.1, 0.07]], [0, 0.01, 1.49], COAT_DARK, 14, { isOpen: true });
    a.tube([[0.21, 0, 1.42], [0.27, 0.02, 1.16], [0.2, -0.1, 0.98]], 0.052, COAT, 7);
    a.ball(0.05, [0.19, -0.12, 0.97], GLOVE, 1);
    a.tube(Array.from({ length: 7 }, (_, i): Vec => [-0.1 + i * 0.033, -0.17, 1.16 - Math.sin((i / 6) * Math.PI) * 0.07]), 0.005, BRASS, 5);
    return a;
  },
  conductor_arm: () => {
    const a = new Carver(5302, 0.2);
    a.tube([[0, 0, 0], [-0.03, -0.1, -0.2], [-0.01, -0.3, -0.12]], 0.052, COAT, 7);
    a.ball(0.05, [-0.005, -0.34, -0.1], GLOVE, 1);
    a.tube([[-0.005, -0.34, -0.1], [0.02, -0.66, 0.06]], 0.006, GLOVE, 5);
    return a;
  },
  conductor_cap: () => {
    const a = new Carver(5303, 0.1);
    a.lathe([[0.112, 0], [0.115, 0.045], [0.155, 0.085], [0.15, 0.11], [0, 0.125]], [0, 0, 0], CAP, 18, { smooth: 60 });
    a.lathe([[0.117, 0.004], [0.118, 0.038]], [0, 0, 0], BAND, 18, { isOpen: true });
    a.plate([[-0.09, -0.08], [0.09, -0.08], [0.06, -0.17], [0, -0.185], [-0.06, -0.17]], 0.01, [0, 0, 0], VOID, 0, { turn: [0.25, 0, 0] });
    a.ball(0.02, [0, -0.13, 0.075], BRASS, 1);
    return a;
  },
} satisfies Recipes;
