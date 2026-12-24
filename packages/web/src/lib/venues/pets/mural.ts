import { trace } from "../../people/form.ts";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { OAK, SIDES, UP } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";
import { BARE } from "./pelt.ts";

const [TAN, SHADE, BROWN, CREAM, INK] = [0xcf9150, 0xa56f3a, 0x5f4130, 0xf6ead4, 0x1c1a20];
const COAT_OF_PAINT = 0.0014;
const BRISTLES = 14;

type Stroke = readonly [color: number, ...spine: Vec[]];

const DOG: readonly Stroke[] = [
  [0x3f6d48, [-0.6, -0.3, 0.004], [-0.2, -0.31, 0.022], [0.2, -0.31, 0.024], [0.6, -0.3, 0.004]],
  [SHADE, [-0.2, 0, 0.07], [-0.3, -0.1, 0.05], [-0.42, -0.13, 0.028], [-0.53, -0.2, 0.021], [-0.58, -0.2, 0.01]],
  [SHADE, [0.14, 0, 0.055], [0.24, -0.1, 0.038], [0.36, -0.12, 0.025], [0.46, -0.17, 0.022], [0.51, -0.165, 0.01]],
  [TAN, [-0.28, 0.07, 0.03], [-0.4, 0.13, 0.045], [-0.5, 0.25, 0.05], [-0.52, 0.38, 0.03], [-0.49, 0.46, 0.004]],
  [CREAM, [-0.505, 0.3, 0.03], [-0.52, 0.37, 0.028], [-0.51, 0.42, 0.017], [-0.488, 0.465, 0.003]],
  [TAN, [-0.36, 0.03, 0.03], [-0.26, 0.045, 0.1], [-0.1, 0.05, 0.095], [0.08, 0.045, 0.115], [0.2, 0.06, 0.125], [0.3, 0.09, 0.05]],
  [CREAM, [-0.16, -0.025, 0.006], [0, -0.045, 0.022], [0.14, -0.045, 0.02], [0.22, -0.02, 0.006]],
  [BROWN, [-0.29, 0.115, 0.006], [-0.14, 0.115, 0.034], [0.04, 0.125, 0.036], [0.18, 0.165, 0.008]],
  [TAN, [-0.22, 0.03, 0.09], [-0.3, -0.05, 0.06], [-0.4, -0.065, 0.033], [-0.52, -0.1, 0.025], [-0.575, -0.09, 0.01]],
  [CREAM, [-0.5, -0.095, 0.022], [-0.55, -0.1, 0.025], [-0.595, -0.085, 0.008]],
  [TAN, [0.2, 0.12, 0.1], [0.28, 0.24, 0.08], [0.33, 0.31, 0.06]],
  [CREAM, [0.3, 0.19, 0.02], [0.31, 0.08, 0.05], [0.25, -0.03, 0.02]],
  [TAN, [0.14, 0.03, 0.07], [0.27, -0.03, 0.045], [0.38, -0.02, 0.031], [0.5, -0.05, 0.026], [0.56, -0.04, 0.01]],
  [CREAM, [0.48, -0.045, 0.023], [0.53, -0.048, 0.026], [0.58, -0.034, 0.008]],
  [0xc8402f, [0.21, 0.225, 0.008], [0.285, 0.185, 0.017], [0.37, 0.2, 0.008]],
  [0x4a2320, [0.4, 0.262, 0.01], [0.48, 0.252, 0.017], [0.55, 0.256, 0.004]],
  [0xe8d9bd, [0.38, 0.25, 0.014], [0.47, 0.222, 0.021], [0.53, 0.222, 0.006]],
  [0xe0787e, [0.46, 0.24, 0.01], [0.505, 0.216, 0.018], [0.515, 0.17, 0.022], [0.505, 0.128, 0.006]],
  [TAN, [0.24, 0.32, 0.03], [0.32, 0.345, 0.088], [0.4, 0.335, 0.075], [0.46, 0.315, 0.03]],
  [CREAM, [0.385, 0.29, 0.02], [0.45, 0.3, 0.044], [0.54, 0.296, 0.036], [0.585, 0.296, 0.012]],
  [BROWN, [0.33, 0.385, 0.012], [0.375, 0.373, 0.034], [0.42, 0.352, 0.012]],
  [BROWN, [0.32, 0.405, 0.014], [0.24, 0.42, 0.045], [0.15, 0.395, 0.046], [0.075, 0.345, 0.006]],
  [0x7c5842, [0.26, 0.415, 0.008], [0.19, 0.405, 0.022], [0.12, 0.375, 0.006]],
];
const SPOTS = [[0.39, 0.364, 0.017, INK], [0.395, 0.37, 0.005, 0xffffff], [0.584, 0.312, 0.021, INK], [0.59, 0.32, 0.005, 0xffffff], [0.29, 0.152, 0.017, 0xf0c04c], [0.76, 0.36, 0.06, 0xd9503a], [0.742, 0.38, 0.014, 0xf0a08a]] as const;

function paintDog(a: Carver): void {
  for (const [layer, [color, ...spine]] of DOG.entries()) {
    const at = trace(spine);
    const points = Array.from({ length: BRISTLES + 1 }, (_, i) => {
      const share = i / BRISTLES;
      const [[x, up, wide], [x0, up0], [x1, up1]] = [at(share), at(Math.max(0, share - 0.03)), at(Math.min(1, share + 0.03))];
      const [dx, dup] = [x1 - x0, up1 - up0];
      const reach = wide / Math.hypot(dx, dup);
      return SIDES.map((side): Vec => [x - dup * reach * side, -layer * COAT_OF_PAINT, up + dx * reach * side]);
    }).flat();
    a.patchwork(points, Array.from({ length: BRISTLES }, (_, i) => ({ corners: [i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1], skin: BARE })), null, 80, points.map(() => color));
  }
  for (const [i, [x, up, radius, color]] of SPOTS.entries()) a.cylinder(radius, 0.002, [x, -(DOG.length + i) * COAT_OF_PAINT, up], color, 0, 18, { turn: [UP, 0, 0] });
}

export const MURAL = {
  mural: () => {
    const a = new Carver(4416, 0);
    const [wide, low, high] = [7.4, 1.1, 3.14];
    a.box([wide, 0.012, high - low], [0, 0, (high + low) / 2], 0x9cc4c4);
    a.cylinder(0.34, 0.008, [1.9, -0.006, 2.55], 0xf2c25e, 0, 24, { turn: [UP, 0, 0] });
    for (const [layer, color] of [0x7aa38c, 0x5f8f6c, 0x477a52].entries()) {
      const top = Array.from({ length: 31 }, (_, i): [number, number] => {
        const x = (i / 30 - 0.5) * wide;
        return [x, 0.62 - layer * 0.17 + Math.sin(x * (0.9 + layer * 0.35) + layer * 2.1) * 0.19 + Math.sin(x * 2.3 + layer) * 0.05];
      });
      a.at([0, -0.004 - layer * 0.005, low], [UP, 0, 0], () => {
        a.plate([[-wide / 2, 0], [wide / 2, 0], ...top.toReversed()], 0.006, [0, 0, 0], color);
      });
    }
    for (const [x, up, size] of [[-2.9, 2.75, 1], [-0.6, 2.9, 0.7], [0.7, 2.62, 0.85]] as const) for (const [dx, dz, r] of [[-0.24, 0, 0.13], [0, 0.05, 0.19], [0.24, 0, 0.14]] as const) a.cylinder(r * size, 0.006, [x + dx * size, -0.006, up + dz * size], 0xf0ead8, 0, 12, { turn: [UP, 0, 0] });
    for (const [x, up] of [[-1.7, 2.6], [-1.45, 2.72], [-1.2, 2.58]] as const) for (const side of SIDES) a.tube([[x, -0.012, up], [x + side * 0.05, -0.012, up + 0.035], [x + side * 0.1, -0.012, up + 0.01]], 0.0075, 0x3a4a52, 5, { smooth: 80 });
    a.at([-2.45, -0.022, 1.52], [0, 0, 0], () => paintDog(a));
    a.box([wide + 0.06, 0.03, 0.04], [0, -0.005, low], OAK, 0.008);
    return a;
  },
} satisfies Recipes;
