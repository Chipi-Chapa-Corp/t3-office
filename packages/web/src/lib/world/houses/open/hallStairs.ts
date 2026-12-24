import { Carver } from "../../carver.ts";
import { blend, type Vec } from "../../sculptor.ts";
import { BRASS, CREAM, OAK, SIDES, turned, UP, WALNUT } from "../../shopJoinery.ts";
import { STAIR } from "../stairSize.ts";
import { WORN } from "./hallCraft.ts";

export const BANISTER = 0.82;
export const CLIMB = 2.76 / STAIR.risers;
const RUN = STAIR.risers / 2 - 1;

export function newel(): Carver {
  const a = new Carver(9105, 0.3);
  a.box([0.105, 0.105, 0.2], [0, 0, 0.1], WALNUT, 0.006);
  for (const side of SIDES) {
    a.box([0.06, 0.004, 0.12], [0, side * 0.053, 0.1], blend(WALNUT, 0, 0.25), 0.002);
    a.box([0.004, 0.06, 0.12], [side * 0.053, 0, 0.1], blend(WALNUT, 0, 0.25), 0.002);
  }
  turned(a, [[0.05, 0.2], [0.052, 0.212], [0.036, 0.226], [0.034, 0.24], [0.046, 0.262], [0.05, 0.3], [0.044, 0.38], [0.033, 0.52], [0.029, 0.64], [0.037, 0.665], [0.037, 0.68], [0.028, 0.695], [0.03, 0.72], [0.046, 0.742]], [0, 0, 0], WALNUT, 24);
  a.box([0.1, 0.1, 0.2], [0, 0, 0.842], WALNUT, 0.006);
  a.box([0.125, 0.125, 0.024], [0, 0, 0.954], blend(WALNUT, OAK, 0.3), 0.01);
  turned(a, [[0.03, 0.966], [0.022, 0.978], [0.026, 0.99], [0.044, 1.004], [0.054, 1.03], [0.05, 1.058], [0.032, 1.08], [0, 1.09]], [0, 0, 0], WORN, 28);
  return a;
}

export function baluster(): Carver {
  const a = new Carver(9106, 0.3);
  a.box([0.034, 0.034, 0.12], [0, 0, 0.06], CREAM, 0.003);
  turned(a, [[0.016, 0.12], [0.018, 0.128], [0.011, 0.138], [0.017, 0.16], [0.018, 0.2], [0.013, 0.32], [0.0095, 0.5], [0.014, 0.52], [0.014, 0.532], [0.0095, 0.545], [0.012, 0.6], [0.016, 0.72]], [0, 0, 0], CREAM, 14);
  a.box([0.032, 0.032, 0.22], [0, 0, 0.83], CREAM, 0.003);
  return a;
}

export function handrail(): Carver {
  const a = new Carver(9114, 0.3);
  const [long, lean] = [Math.hypot(RUN * STAIR.tread, RUN * CLIMB), Math.atan2(CLIMB, STAIR.tread)];
  const at: Vec = [0, (RUN * STAIR.tread) / 2, CLIMB * (0.5 + RUN / 2) + BANISTER];
  a.box([0.062, long, 0.034], at, WALNUT, 0.015, { turn: [lean, 0, 0] });
  a.box([0.036, long, 0.03], [at[0], at[1], at[2] - 0.028], blend(WALNUT, 0, 0.15), 0.006, { turn: [lean, 0, 0] });
  return a;
}

export function tread(): Carver {
  const a = new Carver(9115, 0.3);
  a.box([STAIR.flight, 0.285, 0.028], [0, -0.012, -0.014], WALNUT, 0.011);
  a.box([STAIR.flight - 0.01, 0.016, 0.018], [0, -0.138, -0.037], blend(WALNUT, 0, 0.2), 0.006);
  for (const [x, wide] of [[-0.36, 0.0025], [-0.33, 0.0015], [0.31, 0.002], [0.385, 0.0015]] as const) a.box([wide, 0.26, 0.001], [x, -0.012, 0.0002], blend(WALNUT, 0, 0.3));
  return a;
}

const CARPET = { half: 0.29, red: 0x8f3532, worn: 0xc48a74, gold: 0xd2a85e, cream: 0xe6d3b0, dark: 0x5e2226 } as const;
const OVER_THE_NOSE = [
  [-0.129, 0.004 - CLIMB, 0.1], [-0.13, -0.1, 0.12], [-0.133, -0.062, 0.2], [-0.149, -0.046, 0.35], [-0.1595, -0.026, 0.85],
  [-0.158, -0.008, 1], [-0.147, 0.004, 0.95], [-0.115, 0.0065, 0.75], [-0.06, 0.006, 0.6], [0, 0.006, 0.45], [0.06, 0.006, 0.25], [0.124, 0.007, 0.1],
] as const;
const WEFT = [-1, -0.955, -0.9, -0.87, -0.7, -0.52, -0.34, -0.17, 0, 0.17, 0.34, 0.52, 0.7, 0.87, 0.9, 0.955, 1] as const;

export const runner = (seed: number, path: number) => (): Carver => {
  const a = new Carver(seed, 0.3);
  const rows = OVER_THE_NOSE.map(([y, z]) => WEFT.map((x): Vec => [x * CARPET.half, y, z + (Math.abs(x) === 1 ? -0.004 : 0)]));
  const colourAt = (x: number, wear: number, row: number): number => {
    const edge = Math.abs(x);
    if (edge > 0.955) return CARPET.dark;
    if (edge > 0.9) return CARPET.gold;
    if (edge > 0.87) return CARPET.dark;
    const trodden = Math.exp(-(((x - path) / 0.26) ** 2)) + Math.exp(-(((x + path) / 0.26) ** 2));
    return blend(blend(CARPET.red, CARPET.dark, a.random() * 0.22), CARPET.worn, Math.min(0.85, trodden * wear * (row % 2 ? 0.8 : 0.9)));
  };
  a.sheet(rows, [0, 0.3, -0.3], (row, column) => ({ color: colourAt((WEFT[column]! + WEFT[column + 1]!) / 2, (OVER_THE_NOSE[row]![2] + OVER_THE_NOSE[row + 1]![2]) / 2, row) }), 60);
  for (const [count, y, z, turn, faded] of [[5, -0.02, 0.0068, 0, 0.45], [5, -0.1312, -0.115, UP, 0.12]] as const) {
    for (let i = 0; i < count; i += 1) {
      const x = ((i + 0.5) / count - 0.5) * CARPET.half * 1.62;
      a.at([x, y, z], [turn, 0, 0], () => {
        a.box([0.034, 0.034, 0.0012], [0, 0, 0], blend(CARPET.gold, CARPET.worn, faded), 0, { turn: [0, 0, Math.PI / 4] });
        a.box([0.017, 0.017, 0.0016], [0, 0, 0], blend(CARPET.dark, CARPET.worn, faded), 0, { turn: [0, 0, Math.PI / 4] });
        for (const side of SIDES) a.box([0.006, 0.02, 0.0012], [side * 0.036, 0, 0], blend(CARPET.cream, CARPET.worn, faded));
      });
    }
  }
  return a;
};

export function stairRod(): Carver {
  const a = new Carver(9116, 0.3);
  a.tube([[-0.31, 0, 0], [0.31, 0, 0]], 0.006, WORN, 10);
  for (const side of SIDES) {
    a.ball(0.0115, [side * 0.318, 0, 0], BRASS, 2);
    a.box([0.014, 0.014, 0.02], [side * 0.29, 0.004, 0], BRASS, 0.004);
  }
  return a;
}
