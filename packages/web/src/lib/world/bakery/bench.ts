import { Carver } from "../carver.ts";
import { paper } from "../paper.ts";
import { blend, type Vec } from "../sculptor.ts";
import { counter, COUNTER_TOP as TOP } from "../pieces/counters.ts";
import { till } from "../pieces/till.ts";
import { BRASS, CREAM, CRUST, OAK, SIDES, STEEL, TAU, UP, WALNUT } from "../shopJoinery.ts";
import { baguette, cutLoaf, slice } from "./breads.ts";
import { gingerbread } from "./pastries.ts";

const [KRAFT, STAMP, CRUMBS, ICING, STRING] = [0xc9a273, 0x8a4b32, 0xe2bf82, 0xfaf3e6, 0xd8453c];
const LOAF: Vec = [0.02, 0.02, TOP + 0.024];
const BAG: Vec = [-0.52, 0.06, TOP];
const ALONG_THE_BOARD: Vec = [0, 0, UP];

function breadBoard(a: Carver, [x, y, z]: Vec): void {
  const end = Array.from({ length: 9 }, (_, i): readonly [number, number] => [-0.33 - Math.sin((i / 8) * Math.PI) * 0.03, 0.035 * Math.cos((i / 8) * Math.PI)]);
  a.plate([[-0.22, -0.14], [0.22, -0.14], [0.235, -0.125], [0.235, 0.125], [0.22, 0.14], [-0.22, 0.14], [-0.24, 0.12], [-0.25, 0.04], ...end, [-0.25, -0.04], [-0.24, -0.12]], 0.024, [x, y, z], blend(OAK, CREAM, 0.12), 0.004);
  a.ring(0.013, 0.003, [x - 0.33, y, z + 0.024], WALNUT, 14, 5);
  a.tube([[x - 0.33, y, z + 0.02], [x - 0.36, y - 0.03, z + 0.006], [x - 0.35, y - 0.09, z + 0.004], [x - 0.31, y - 0.08, z + 0.004], [x - 0.33, y, z + 0.028]], 0.003, STRING, 5);
}

function breadKnife(a: Carver): void {
  const teeth = Array.from({ length: 23 }, (_, i): readonly [number, number] => [i % 2 ? -0.014 : -0.0175, -i * 0.01]);
  a.at([0.0012, 0, 0], [0, -UP, 0], () => a.plate([[-0.013, 0.02], ...teeth, [0.006, -0.225], [0.013, -0.2], [0.013, 0.02]], 0.0024, [0, 0, 0], STEEL));
  a.box([0.017, 0.12, 0.028], [0, 0.075, 0], WALNUT, 0.006);
  for (const y of [0.045, 0.075, 0.105]) for (const side of SIDES) a.cylinder(0.0035, 0.0012, [side * 0.0083, y, 0], BRASS, 0, 8, { turn: [0, side * UP, 0] });
}

function paperBag(a: Carver, at: Vec, turn: number): void {
  const [half, deep, high] = [0.105, 0.065, 0.29];
  const outline = [[-1, -1], [0, -1.04], [1, -1], [1.05, 0], [1, 1], [0, 1.04], [-1, 1], [-1.05, 0], [-1, -1]] as const;
  const levels = [[0, 0.97], [0.004, 1], [0.3, 1.02], [0.52, 0.97], [0.8, 1.03], [1, 1.08]] as const;
  a.at(at, [0, 0, turn], () => {
    paper(a, levels.map(([up, wide], row) => outline.map(([x, y], i): Vec => [x * half * wide, y * deep * wide * (i % 4 === 3 ? 0.86 : 1), up * high + (row === 5 ? (i % 2) * 0.012 - Math.abs(x) * 0.006 : 0)])), (row, column) => ({ color: blend(KRAFT, column % 4 > 1 ? WALNUT : CREAM, column % 4 > 1 ? 0.1 : row === 2 ? 0.02 : 0.12) }), 30);
    a.box([half * 1.96, deep * 1.96, 0.003], [0, 0, 0.004], KRAFT);
    a.write("BAKERY", 0.026, [0, -deep * 1.075, 0.125], STAMP, [0, 0, 0], 0.0016);
    for (const side of SIDES) for (let i = 0; i < 4; i += 1) a.leaf(0.017, 0.008, [side * (0.006 + i * 0.009), -deep * 1.065, 0.082 + i * 0.004], [UP, side * (0.9 - i * 0.12), 0], STAMP, STAMP, 0);
  });
}

function icingSteps(a: Carver, path: readonly (readonly [x: number, y: number])[]): void {
  let foot = 0;
  for (const [i, [x, y]] of path.slice(1).entries()) {
    const [fromX, fromY] = path[i]!;
    const [length, way] = [Math.hypot(x - fromX, y - fromY), Math.atan2(y - fromY, x - fromX)];
    for (let gone = 0; gone < length; gone += 0.042) {
      foot += 1;
      const [share, side] = [gone / length, foot % 2 ? 0.011 : -0.011];
      a.lathe([[0.0085, 0], [0.0085, 0.0018], [0, 0.0022]], [fromX + (x - fromX) * share - Math.sin(way) * side, fromY + (y - fromY) * share + Math.cos(way) * side, TOP], ICING, 9, { turn: [0, 0, way], stretch: [1.35, 0.8, 1], isOpen: true });
    }
  }
}

export function breadCounter(): Carver {
  const a = new Carver(334, 0.3);
  counter(a, 1.7);
  till(a, 0.45);
  breadBoard(a, [0.02, 0.02, TOP]);
  cutLoaf(a, LOAF, ALONG_THE_BOARD, CRUST[1]);
  a.at([LOAF[0] - 0.012, LOAF[1] + 0.035, LOAF[2] + 0.082], [0.16, 0, 0], () => a.good("tool", () => breadKnife(a), [0.16, 0, 0]));
  slice(a, [LOAF[0] - 0.062, LOAF[1], LOAF[2]], [0.25, 0, UP], CRUST[1]);
  slice(a, [LOAF[0] - 0.105, LOAF[1] + 0.06, LOAF[2] + 0.013], [UP, 0, 0.35], CRUST[1]);
  slice(a, [LOAF[0] - 0.13, LOAF[1] + 0.035, LOAF[2] + 0.027], [UP, 0, -0.2], CRUST[1]);
  for (let i = 0; i < 16; i += 1) {
    const [turn, out] = [i * 2.39996, 0.02 + (i % 5) * 0.022];
    a.box([0.004, 0.003, 0.003], [LOAF[0] - 0.05 + Math.cos(turn) * out * 1.6, LOAF[1] - 0.04 + Math.sin(turn) * out, LOAF[2] + 0.0015], CRUMBS, 0, { turn: [0, 0, turn] });
  }
  paperBag(a, BAG, 0.12);
  baguette(a, [BAG[0] - 0.035, BAG[1] + 0.005, BAG[2] + 0.275], [UP + 0.05, 0.11, 0.4], CRUST[0]);
  baguette(a, [BAG[0] + 0.03, BAG[1] - 0.008, BAG[2] + 0.265], [UP - 0.04, -0.1, TAU / 3], CRUST[2]);
  icingSteps(a, [[0.84, -0.17], [0.52, -0.225], [-0.1, -0.235], [-0.33, -0.17], [-0.345, 0.12]]);
  gingerbread(a, [BAG[0] + 0.125, BAG[1] + 0.09, TOP + 0.076], [-0.03, 0.14, 0], 0.15, true);
  return a;
}
