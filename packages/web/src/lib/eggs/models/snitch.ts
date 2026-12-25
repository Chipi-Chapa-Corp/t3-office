import type { Recipes } from "../../venues/venue.ts";
import { blade, BodyForm, ribbon } from "../../world/bodyForm.ts";
import { Carver } from "../../world/carver.ts";
import { CHROME_CODE, LACQUER_CODE, unit, type Vec } from "../../world/sculptor.ts";
import { SIDES, TAU, UP } from "../../world/shopJoinery.ts";
import { SNITCH } from "../joints.ts";

const RADIUS = 0.075;
const LIFTED = RADIUS * 1.008;
const ROUND = 16;
const [GOLD, SHINE, GROOVE, VANE, SHAFT] = [0xe6921f, 0xffba4a, 0x6f3f0c, 0xffdc94, 0xc07a1c] as const;
const LATITUDES = [-90, -62, -34, -7, -6, 6, 7, 34, 62, 90] as const;

const onBall = (across: number, up: number, reach = RADIUS): Vec => [Math.sin(across) * Math.cos(up) * reach, -Math.cos(across) * Math.cos(up) * reach, Math.sin(up) * reach];

function snitch(): Carver {
  const a = new Carver(9231, 0);
  a.loft(
    LATITUDES.map((degrees, row) => {
      const up = (degrees / 180) * Math.PI;
      if (Math.abs(degrees) === 90) return [[0, 0, Math.sign(degrees) * RADIUS]];
      return Array.from({ length: ROUND }, (_, i) => onBall((i / ROUND) * TAU, up, row === 4 || row === 5 ? RADIUS * 1.02 : RADIUS));
    }),
    [0, 0, 0],
    (row) => (row === 3 || row === 5 ? { color: GROOVE } : { color: row === 4 ? SHINE : GOLD, code: CHROME_CODE }),
  );
  const engrave = (path: readonly Vec[], half = 0.0019) => ribbon(a, path, unit, half, { color: GROOVE }, [0, 0, 0]);
  for (const sign of SIDES) {
    for (let i = 0; i < 4; i += 1) {
      const middle = (i / 4) * TAU;
      engrave(Array.from({ length: 9 }, (_, k) => onBall(middle + Math.cos((k / 8) * TAU) * 0.4, sign * (0.68 + Math.sin((k / 8) * TAU) * 0.3), LIFTED)));
      engrave(Array.from({ length: 6 }, (_, k): Vec => {
        const [turn, reach] = [(k / 5) * TAU * 0.95, 0.04 + (k / 5) * 0.17];
        return onBall(middle + Math.cos(turn) * reach * 1.3, sign * (0.68 + Math.sin(turn) * reach), LIFTED);
      }));
      engrave([onBall(middle + 0.52, sign * 0.24, LIFTED), onBall(middle + TAU / 8, sign * 0.52, LIFTED), onBall(middle + TAU / 4 - 0.52, sign * 0.24, LIFTED)]);
    }
    engrave(Array.from({ length: 9 }, (_, k) => onBall((k / 8) * TAU, sign * 1.24, LIFTED)));
  }
  for (const side of SIDES) {
    const [x, y, z] = SNITCH.root;
    a.lathe([[0.0165, 0], [0.015, 0.006], [0, 0.0095]], [side * (x - 0.006), -z, y - 0.002], SHINE, 9, { turn: [0, side * UP * 0.75, 0], smooth: 70, isOpen: true, code: LACQUER_CODE });
  }
  return a;
}

const wing = (side: -1 | 1) => () => {
  const a = new Carver(side < 0 ? 9233 : 9232, 0);
  const rib = [[-0.004, 0, 0], [0.03, -0.01, 0.024], [0.075, -0.014, 0.041], [0.125, -0.006, 0.044], [0.17, 0.008, 0.036]] as const;
  new BodyForm(rib.map(([x, y, z], i) => [[side * x, y, z], i === 0 || i === 4 ? 0 : 0.0052 - i * 0.0009, 0.0052 - i * 0.0009] as const), [0, 1, 0]).draw(a, 5, 1, { color: SHAFT, code: LACQUER_CODE });
  const feathers = 7;
  for (let i = 0; i < feathers; i += 1) {
    const share = i / (feathers - 1);
    const spot = share * 3.6 + 0.25;
    const from = Math.min(3, Math.floor(spot));
    const root = [0, 1, 2].map((axis) => rib[from]![axis]! + (rib[from + 1]![axis]! - rib[from]![axis]!) * (spot - from)) as unknown as Vec;
    const [turn, long] = [0.2 + share ** 1.4 * 1.02, 0.052 + Math.sin(share * 2.3) * 0.036];
    const ahead: Vec = [Math.sin(turn) * long, Math.cos(turn) * long * 0.86, -Math.cos(turn) * long * 0.5];
    const at = (reach: number): Vec => [side * (root[0] + ahead[0] * reach), root[1] + ahead[1] * reach, root[2] + ahead[2] * reach - reach ** 2 * 0.006 - i * 0.0006];
    const broad: Vec = [side * Math.cos(turn), -Math.sin(turn) * 0.86, Math.sin(turn) * 0.5];
    blade(a, [[at(-0.04), 0.005], [at(0.62), 0.0118], [at(1), 0]], broad, [0, 0.5, 0.86], 0.0014, { color: i % 2 ? VANE : SHINE, code: LACQUER_CODE });
  }
  return a;
};

export const SNITCH_PIECES = { snitch, snitch_wing_left: wing(1), snitch_wing_right: wing(-1) } satisfies Recipes;
