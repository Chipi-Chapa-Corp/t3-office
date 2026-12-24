import { Carver } from "../carver.ts";
import { blend } from "../sculptor.ts";
import { LIT, SIDES } from "../shopJoinery.ts";

const [STONE, SHADE, WET, DARK, CAST, RUST] = [0x9a978f, 0x86837b, 0x5d605c, 0x07080a, 0x3b4048, 0x6e4a34] as const;
const MOUTH = 0.135;

export function stormDrain(): Carver {
  const a = new Carver(887, 0);
  a.box([0.8, 0.44, 0.1], [0, 0.17, 0.19], STONE, 0.025);
  for (const side of SIDES) a.box([0.13, 0.44, 0.155], [side * 0.325, 0.17, 0.07], SHADE, 0.018, { foot: WET });
  a.box([0.54, 0.04, 0.16], [0, 0.33, 0.07], DARK);
  a.box([0.54, 0.42, 0.012], [0, 0.15, 0.008], DARK);
  a.box([0.54, 0.03, 0.014], [0, -0.03, MOUTH + 0.002], CAST);
  for (const x of [-0.09, 0.09]) a.box([0.03, 0.03, MOUTH], [x, -0.028, MOUTH / 2], CAST, 0, { foot: RUST });
  for (const side of SIDES) a.ball(0.013, [0.17 + side * 0.03, 0.12, 0.078], 0xe9b53c, 1, { ...LIT, stretch: [1, 0.5, 1] });
  a.box([0.7, 0.02, 0.34], [0, -0.23, 0.006], DARK, 0, { turn: [Math.PI / 2, 0, 0] });
  for (const y of [-0.06, -0.4]) a.box([0.72, 0.045, 0.04], [0, y, 0.02], CAST);
  for (const side of SIDES) a.box([0.045, 0.3, 0.04], [side * 0.3375, -0.23, 0.02], CAST);
  for (let i = 0; i < 6; i += 1) a.box([0.042, 0.3, 0.03], [(i - 2.5) * 0.098, -0.23, 0.018], blend(CAST, RUST, a.random() * 0.55));
  return a;
}
