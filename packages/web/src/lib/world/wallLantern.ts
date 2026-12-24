import { Carver } from "./carver.ts";
import { curved, screw } from "./pieces/fittings.ts";
import { blend, GLOW_CODE, type Vec } from "./sculptor.ts";
import { BRASS, IRON, LIT, SIDES, TAU, UP } from "./shopJoinery.ts";

const [PANE, FLAME, WAX] = [0xffdf9e, 0xfff4d2, 0xf3e6c8];
const CORNERS = 6;
const PANES = { low: -0.12, high: 0.075, narrow: 0.052, wide: 0.079 } as const;

const corner = (i: number, out: number, z: number): Vec => [Math.cos((i / CORNERS) * TAU) * out, Math.sin((i / CORNERS) * TAU) * out, z];

function lantern(a: Carver): void {
  const { low, high, narrow, wide } = PANES;
  for (let i = 0; i < CORNERS; i += 1) {
    a.sheet([[corner(i, narrow - 0.004, low), corner(i + 1, narrow - 0.004, low)], [corner(i, wide - 0.004, high), corner(i + 1, wide - 0.004, high)]], [0, 0, 0], () => ({ color: PANE, code: GLOW_CODE }), 10);
    a.tube([corner(i, narrow, low), corner(i, wide, high)], 0.0048, IRON, 5);
  }
  a.closeUp(() => {
    for (let i = 0; i < CORNERS; i += 1) a.tube([corner(i, (narrow + wide) / 2, (low + high) / 2), corner(i + 1, (narrow + wide) / 2, (low + high) / 2)], 0.0026, IRON, 4);
    a.at(corner(4.5, 0.0615, -0.03), [0, 0, 0], () => {
      a.box([0.017, 0.002, 0.062], [0, 0.0015, -0.01], WAX, 0);
      a.box([0.011, 0.002, 0.024], [0, 0.0005, 0.033], FLAME, 0, LIT);
    });
  });
  a.lathe([[0, low - 0.03], [0.012, low - 0.032], [0.02, low - 0.02], [0.045, low - 0.014], [narrow + 0.012, low - 0.006], [narrow + 0.012, low + 0.003], [0, low + 0.003]], [0, 0, 0], IRON, CORNERS, { smooth: 20 });
  a.lathe([[wide + 0.004, high - 0.006], [wide + 0.02, high], [wide + 0.018, high + 0.008], [0.056, high + 0.044], [0.03, high + 0.062], [0.03, high + 0.076], [0.04, high + 0.08], [0.024, high + 0.096], [0.007, high + 0.102], [0.006, high + 0.118], [0, high + 0.12]], [0, 0, 0], IRON, CORNERS, { smooth: 20 });
  a.lathe([[0, high], [wide, high]], [0, 0, 0], blend(IRON, 0xffdf9e, 0.2), CORNERS, { isOpen: true });
}

export function wallLantern(): Carver {
  const a = new Carver(382, 0);
  a.plate([[-0.036, -0.11], [0, -0.135], [0.036, -0.11], [0.036, 0.11], [0, 0.135], [-0.036, 0.11]], 0.012, [0, 0, 0], IRON, 0.004, { turn: [UP, 0, 0] });
  a.closeUp(() => {
    for (const side of SIDES) screw(a, [0, -0.0125, side * 0.088], [UP, 0, 0], BRASS);
  });
  a.tube(curved([[0, -0.01, 0.03], [0, -0.055, 0.075], [0, -0.075, 0.15], [0, -0.125, 0.235], [0, -0.185, 0.25], [0, -0.215, 0.22], [0, -0.203, 0.198]], 4), 0.0085, IRON, 8);
  a.tube(curved([[0, -0.01, -0.05], [0, -0.05, -0.02], [0, -0.066, 0.05], [0, -0.05, 0.1], [0, -0.028, 0.09], [0, -0.034, 0.07]], 4), 0.0055, IRON, 6);
  a.ring(0.0115, 0.0032, [0, -0.2, 0.19], IRON, 12, 5, [0, UP, 0]);
  a.at([0, -0.2, -0.018], [0, 0, 0], () => lantern(a));
  return a;
}
