import { Carver } from "../carver.ts";
import { blend } from "../sculptor.ts";
import { LIT, SIDES } from "../shopJoinery.ts";

const [STONE, SHADE, WET, DARK, CAST, RUST] = [0x9a978f, 0x86837b, 0x5d605c, 0x07080a, 0x3b4048, 0x6e4a34] as const;
const MOUTH = { half: 0.36, low: 0.02, high: 0.135 } as const;

export function stormDrain(): Carver {
  const a = new Carver(887, 0);
  a.box([1.16, 0.44, 0.1], [0, 0.17, 0.19], STONE, 0.025);
  for (const side of SIDES) a.box([0.215, 0.44, 0.155], [side * 0.47, 0.17, 0.07], SHADE, 0.018, { foot: WET });
  a.box([0.74, 0.04, 0.16], [0, 0.33, 0.07], DARK);
  a.box([0.74, 0.42, 0.012], [0, 0.15, 0.008], DARK);
  a.box([0.74, 0.03, 0.014], [0, -0.03, MOUTH.high + 0.002], CAST);
  for (const x of [-0.12, 0.12]) a.box([0.03, 0.03, MOUTH.high], [x, -0.028, MOUTH.high / 2], CAST, 0, { foot: RUST });
  for (const side of SIDES) a.ball(0.013, [0.2 + side * 0.03, 0.12, 0.078], 0xe9b53c, 1, { ...LIT, stretch: [1, 0.5, 1] });
  a.box([0.86, 0.02, 0.34], [0, -0.23, 0.006], DARK, 0, { turn: [Math.PI / 2, 0, 0] });
  for (const y of [-0.06, -0.4]) a.box([0.88, 0.045, 0.04], [0, y, 0.02], CAST);
  for (const side of SIDES) a.box([0.045, 0.3, 0.04], [side * 0.4175, -0.23, 0.02], CAST);
  for (let i = 0; i < 7; i += 1) a.box([0.042, 0.3, 0.03], [(i - 3) * 0.105, -0.23, 0.018], blend(CAST, RUST, a.random() * 0.55));
  return a;
}
