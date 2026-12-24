import type { GoodKind } from "../../things/goodKinds.ts";
import type { Carver } from "../carver.ts";
import { blend } from "../sculptor.ts";
import { BRASS, IRON, OAK, SIDES, STEEL, turned, UP, WALNUT } from "../shopJoinery.ts";

const SHADE = 0xa98f66;
const RED = 0xc8463c;
const YELLOW = 0xf0c04c;
const BLUE = 0x3f86b8;

type Outline = readonly (readonly [number, number])[];

interface Tool {
  readonly kind: GoodKind;
  readonly outlines: readonly Outline[];
  readonly draw: (a: Carver) => void;
}

const boxed = (width: number, low: number, high: number): Outline => [[-width / 2, low], [width / 2, low], [width / 2, high], [-width / 2, high]];

function screwdriver(length: number, color: number): Tool {
  return {
    kind: "screwdriver",
    outlines: [[[-0.009, -length], [0.009, -length], [0.009, -0.01], [0.023, 0.005], [0.023, 0.1], [0.012, 0.118], [-0.012, 0.118], [-0.023, 0.1], [-0.023, 0.005], [-0.009, -0.01]]],
    draw: (a) => {
      turned(a, [[0.008, 0], [0.0145, 0.008], [0.016, 0.03], [0.0125, 0.045], [0.0165, 0.068], [0.0165, 0.094], [0.01, 0.108], [0, 0.11]], [0, 0, 0], color, 16);
      turned(a, [[0.0182, 0.072], [0.0182, 0.085]], [0, 0, 0], blend(color, 0xffffff, 0.55), 16);
      turned(a, [[0.0085, -0.014], [0.0085, 0.001], [0.004, 0.002]], [0, 0, 0], BRASS, 12);
      a.cylinder(0.004, length - 0.03, [0, 0, 0.02 - length], STEEL, 0, 10);
      a.box([0.0095, 0.0026, 0.026], [0, 0, 0.012 - length], STEEL, 0, { taper: 0.75 });
    },
  };
}

const HAMMER: Tool = {
  kind: "hammer",
  outlines: [boxed(0.046, -0.26, 0.03), [[-0.1, 0.012], [0.092, 0.012], [0.092, 0.08], [-0.05, 0.08], [-0.1, 0.05]]],
  draw: (a) => {
    a.plate([[-0.016, -0.25], [0.016, -0.25], [0.018, -0.2], [0.0125, -0.08], [0.0115, 0.066], [-0.0115, 0.066], [-0.0125, -0.08], [-0.018, -0.2]], 0.022, [0, 0.011, 0], OAK, 0.005, { turn: [UP, 0, 0] });
    a.box([0.034, 0.024, 0.07], [0, 0, -0.215], RED, 0.006);
    a.box([0.044, 0.032, 0.036], [0, 0, 0.048], IRON, 0.006);
    turned(a, [[0.012, 0.018], [0.0125, 0.045], [0.0195, 0.052], [0.0195, 0.068], [0.017, 0.072], [0, 0.0725]], [0, 0, 0.048], IRON, 18, { turn: [0, UP, 0] });
    turned(a, [[0.0168, 0.0724], [0, 0.0735]], [0, 0, 0.048], STEEL, 18, { turn: [0, UP, 0] });
    for (const y of SIDES) a.tube([[-0.018, y * 0.005, 0.05], [-0.05, y * 0.008, 0.053], [-0.076, y * 0.01, 0.043], [-0.09, y * 0.012, 0.024]], 0.0062, IRON, 7);
  },
};

const SAW: Tool = {
  kind: "saw",
  outlines: [[[-0.27, -0.05], [0.12, -0.075], [0.25, -0.08], [0.25, 0.075], [0.1, 0.07], [-0.27, 0.005]]],
  draw: (a) => {
    const teeth = Array.from({ length: 27 }, (_, i): [number, number] => [-0.25 + i * 0.013, -0.036 - i * 0.0009 - (i % 2) * 0.006]);
    a.plate([...teeth, [0.12, -0.062], [0.12, 0.054], [-0.25, -0.004]], 0.0022, [0, 0.001, 0], STEEL, 0, { turn: [UP, 0, 0] });
    a.plate([[0.1, 0.06], [0.118, -0.03], [0.16, -0.07], [0.2, -0.062], [0.232, -0.068], [0.238, -0.04], [0.222, 0.0], [0.232, 0.05], [0.216, 0.064], [0.17, 0.05]], 0.022, [0, 0.011, 0], WALNUT, 0.005, { turn: [UP, 0, 0] });
    a.plate([[0.158, 0.022], [0.166, -0.034], [0.198, -0.036], [0.194, 0.024]], 0.026, [0, 0.013, 0], blend(WALNUT, 0x000000, 0.6), 0, { turn: [UP, 0, 0] });
    for (const [x, z] of [[0.122, 0.034], [0.132, -0.02]] as const) turned(a, [[0.0065, 0], [0.0065, 0.0125], [0, 0.0135]], [x, 0, z], BRASS, 10, { turn: [UP, 0, 0] });
  },
};

const SPANNER: Tool = {
  kind: "spanner",
  outlines: [boxed(0.052, -0.13, 0.13)],
  draw: (a) => {
    a.box([0.014, 0.006, 0.17], [0, 0, 0], STEEL, 0.002);
    a.plate([[-0.007, -0.075], [-0.021, -0.092], [-0.02, -0.116], [-0.0085, -0.122], [-0.0085, -0.1], [0.0085, -0.1], [0.0085, -0.122], [0.02, -0.116], [0.021, -0.092], [0.007, -0.075]], 0.008, [0, 0.004, 0], STEEL, 0.0015, { turn: [UP, 0, 0] });
    a.ring(0.0145, 0.0052, [0, 0, 0.096], STEEL, 18, 7, [UP, 0, 0]);
  },
};

const PLIERS: Tool = {
  kind: "pliers",
  outlines: [[[-0.034, -0.12], [0.034, -0.12], [0.03, 0], [0.02, 0.07], [-0.02, 0.07], [-0.03, 0]]],
  draw: (a) => {
    for (const side of SIDES) {
      a.tube([[side * 0.004, 0, 0.004], [side * 0.012, 0, -0.018], [side * 0.022, 0, -0.05], [side * 0.02, 0, -0.112]], 0.0068, BLUE, 8);
      a.plate([[side * 0.0012, -0.004], [side * 0.015, -0.006], [side * 0.0145, 0.022], [side * 0.006, 0.06], [side * 0.0012, 0.06]], 0.009, [0, 0.0045, 0], STEEL, 0.0015, { turn: [UP, 0, 0] });
    }
    turned(a, [[0.0085, 0], [0.0085, 0.0062], [0, 0.0072]], [0, 0, 0.004], IRON, 12, { turn: [UP, 0, 0] });
  },
};

const TAPE_ROLL: Tool = {
  kind: "tape",
  outlines: [Array.from({ length: 18 }, (_, i): [number, number] => [Math.cos((i / 18) * Math.PI * 2) * 0.062, Math.sin((i / 18) * Math.PI * 2) * 0.062])],
  draw: (a) => {
    turned(a, [[0.036, -0.012], [0.057, -0.012], [0.057, 0.012], [0.036, 0.012], [0.036, -0.012]], [0, 0, 0], YELLOW, 24, { smooth: 30, turn: [UP, 0, 0] });
    turned(a, [[0.033, -0.0125], [0.038, -0.0125], [0.038, 0.0125], [0.033, 0.0125], [0.033, -0.0125]], [0, 0, 0], OAK, 24, { smooth: 30, turn: [UP, 0, 0] });
    a.box([0.0016, 0.023, 0.05], [0.0575, 0, -0.024], blend(YELLOW, 0xffffff, 0.2));
  },
};

const HUNG: readonly (readonly [x: number, z: number, turn: number, tool: Tool])[] = [
  [-0.74, 1.48, 0, screwdriver(0.11, RED)],
  [-0.66, 1.48, 0, screwdriver(0.14, YELLOW)],
  [-0.58, 1.48, 0, screwdriver(0.17, BLUE)],
  [-0.4, 1.5, 0, HAMMER],
  [0.06, 1.51, 0.06, SAW],
  [-0.2, 1.27, 0, SPANNER],
  [-0.11, 1.255, 0, SPANNER],
  [0.06, 1.3, 0, PLIERS],
  [0.24, 1.27, 0, TAPE_ROLL],
];

export function hangTools(a: Carver, board: number): void {
  for (const [x, z, turn, { kind, outlines, draw }] of HUNG) {
    a.at([x, board, z], [0, turn, 0], () => {
      for (const outline of outlines) a.plate(outline, 0.0012, [0, 0, 0], SHADE, 0, { turn: [UP, 0, 0] });
      a.cylinder(0.0032, 0.03, [0, 0, 0.008], STEEL, 0, 6, { turn: [UP, 0, 0] });
    });
    a.good(kind, () => a.at([x, board - 0.024, z], [0, turn, 0], () => draw(a)), [0, turn, 0]);
  }
}
