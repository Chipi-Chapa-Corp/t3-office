import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import { SIDES } from "../../world/shopJoinery.ts";
import { LID, TOMB } from "./sizes.ts";

const [STONE, WORN, MOSS, DARK, EMBER] = [0x7f8684, 0x929894, 0x5f7a4a, 0x050506, 0xff9a40] as const;

export const MODELS = {
  tomb: () => {
    const a = new Carver(9101, 0.35);
    const { width, length, height, wall } = TOMB;
    for (const side of SIDES) {
      a.box([wall, length, height], [side * (width / 2 - wall / 2), 0, height / 2], STONE, 0.02);
      a.box([width - wall * 2, wall, height], [0, side * (length / 2 - wall / 2), height / 2], STONE, 0.02);
      for (const y of [-0.62, 0, 0.62]) a.box([0.02, 0.44, 0.3], [side * (width / 2 + 0.006), y, height / 2], WORN, 0.008);
    }
    a.box([width + 0.16, length + 0.16, 0.09], [0, 0, 0.045], WORN, 0.02);
    a.box([width - wall * 2, length - wall * 2, 0.012], [0, 0, 0.1], DARK);
    for (let i = 0; i < 4; i += 1) a.box([width - wall * 2, 0.2, 0.09 - i * 0.012], [0, -length / 2 + wall + 0.1 + i * 0.2, height - 0.14 - i * 0.085], i < 2 ? STONE : 0x3a3f40, 0.01);
    a.ball(0.02, [0, length / 2 - wall - 0.2, 0.12], EMBER, 1, { glow: true });
    for (let i = 0; i < 7; i += 1) a.ball(0.05 + a.random() * 0.05, [(a.random() - 0.5) * width, -length / 2 - 0.02, 0.09], MOSS, 1, { stretch: [1.3, 0.6, 0.4] });
    return a;
  },
  tomb_lid: () => {
    const a = new Carver(9102, 0.3);
    a.box([LID.width, LID.length, LID.height * 0.6], [0, 0, LID.height * 0.3], STONE, 0.02);
    a.box([LID.width - 0.12, LID.length - 0.12, LID.height * 0.4], [0, 0, LID.height * 0.8], WORN, 0.025);
    a.ring(0.13, 0.014, [0, 0.5, LID.height + 0.002], 0x3a3f40, 20, 5);
    for (const [x, y] of [[-0.055, 0.5], [0, 0.5], [0.075, 0.5]] as const) a.cylinder(0.014, 0.01, [x, y, LID.height - 0.002], 0x2a2d2f, 0, 8);
    for (let i = 0; i < 9; i += 1) a.ball(0.06 + a.random() * 0.06, [(a.random() - 0.5) * LID.width * 0.9, -LID.length / 2 + 0.05 + a.random() * 0.4, LID.height * 0.95], MOSS, 1, { stretch: [1.4, 1, 0.25] });
    return a;
  },
} satisfies Recipes;
