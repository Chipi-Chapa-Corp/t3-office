import { Carver } from "../../world/carver.ts";
import { LIT, UP } from "../../world/shopJoinery.ts";
import { blend } from "../../world/sculptor.ts";
import type { Recipes } from "../venue.ts";
import { PIT, ROOM } from "./sizes.ts";

const PLANK = 0.24;
const HOLE = PIT.rim - 0.01;

function plank(a: Carver, x0: number, x1: number, z: number): void {
  const joint = x0 + (x1 - x0) * (0.25 + a.random() * 0.5);
  for (const [from, to] of [[x0, joint], [joint, x1]] as const) a.box([to - from, PLANK, 0.05], [(from + to) / 2, -z, -0.025], blend(0xb98a5a, 0xd2a673, a.random()));
}

export const SHELL = {
  floor: () => {
    const a = new Carver(1301, 0);
    for (let z = -PLANK / 2; z > -ROOM.d; z -= PLANK) {
      const reach = HOLE ** 2 - (Math.abs(z - PIT.z) + PLANK / 2) ** 2;
      if (reach <= 0) plank(a, -ROOM.w / 2, ROOM.w / 2, z);
      else {
        plank(a, -ROOM.w / 2, PIT.x - Math.sqrt(reach), z);
        plank(a, PIT.x + Math.sqrt(reach), ROOM.w / 2, z);
      }
    }
    return a;
  },
  neon: () => {
    const a = new Carver(1306, 0);
    a.print("SLOW", 0.44, [-1.65, -0.05, 0], 0xff7a5c, [0, 0, 0], 0.03, LIT);
    a.print("NEEDLE", 0.44, [0.4, -0.05, 0], 0xffc27a, [0, 0, 0], 0.03, LIT);
    a.at([2, -0.05, 0], [UP, 0, 0], () => {
      for (const radius of [0.27, 0.19, 0.08]) a.ring(radius, 0.02, [0, 0, 0], 0x7fe0e0, 28, 5);
      a.ball(0.03, [0, 0, 0], 0xff7a5c, 1, { glow: true });
    });
    a.tube([[2.42, -0.07, 0.27], [2.36, -0.07, 0.12], [2.16, -0.07, 0.04]], 0.014, 0xfff3d6, 5, LIT);
    return a;
  },
} satisfies Recipes;
