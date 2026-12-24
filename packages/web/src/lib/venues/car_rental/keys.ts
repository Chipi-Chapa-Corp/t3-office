import { Carver } from "../../world/carver.ts";
import { CHROME_CODE, LACQUER_CODE, type Vec } from "../../world/sculptor.ts";
import { BRASS, CREAM, IRON, OAK, PAINTED, SIDES, TAU, turned, UP, WALNUT, WHITE } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";
import { KEY } from "./sizes.ts";

const NICKEL = 0xd6dadf;
const POLISHED = { code: CHROME_CODE } as const;
const ENAMEL = { code: LACQUER_CODE } as const;
const ROPE = 0xe3d6b8;
const CORK = 0xc89a66;
const HIDES = { black: 0x2c2a2f, tan: 0xa8673a } as const;
const RING = 0.017;
const TO_THE_VIEWER: Vec = [UP, 0, 0];

type Bow = "round" | "square" | "clover";
type Fob = (a: Carver) => void;

const washer = (inner: number, outer: number, thick: number): (readonly [number, number])[] => [[inner, 0], [outer - 0.001, 0], [outer, 0.001], [outer, thick - 0.001], [outer - 0.001, thick], [inner, thick], [inner, 0]];

function rounded(width: number, tall: number, corner: number, steps = 5): (readonly [number, number])[] {
  const [x, z] = [width / 2 - corner, tall / 2 - corner];
  return [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([side, end], quarter) =>
    Array.from({ length: steps + 1 }, (_, i): readonly [number, number] => {
      const angle = ((quarter + i / steps) * TAU) / 4;
      return [side! * x + Math.cos(angle) * corner, end! * z + Math.sin(angle) * corner];
    }),
  );
}

function slab(a: Carver, outline: readonly (readonly [number, number])[], thick: number, [x, y, z]: Vec, color: number, bevel: number, finish = {}): void {
  a.at([x, y + thick / 2, z], TO_THE_VIEWER, () => a.plate(outline, thick, [0, 0, 0], color, bevel, finish));
}

function stitched(a: Carver, outline: readonly (readonly [number, number])[], [x, y, z]: Vec, color: number): void {
  a.tube(outline.map(([across, up]): Vec => [x + across, y, z + up]), 0.0009, color, 4, { isClosed: true });
}

function blade(a: Carver, bow: Bow, metal: number): void {
  const thick = 0.0046;
  if (bow === "round") turned(a, washer(0.007, 0.021, thick), [0, thick / 2, -0.05], metal, 28, { ...POLISHED, turn: TO_THE_VIEWER });
  else if (bow === "square") {
    slab(a, rounded(0.042, 0.03, 0.008), thick, [0, 0, -0.054], metal, 0.001, POLISHED);
    turned(a, washer(0.006, 0.0095, thick + 0.003), [0, thick / 2 + 0.0015, -0.047], metal, 18, { ...POLISHED, turn: TO_THE_VIEWER });
    a.cylinder(0.006, thick + 0.0016, [0, thick / 2 + 0.0008, -0.047], IRON, 0, 14, { turn: TO_THE_VIEWER });
  } else for (const turn of [0, 1, 2]) turned(a, washer(0.005, 0.0125, thick), [Math.sin((turn / 3) * TAU) * 0.013, thick / 2, -0.05 + Math.cos((turn / 3) * TAU) * 0.013], metal, 18, { ...POLISHED, turn: TO_THE_VIEWER });
  a.box([0.017, thick + 0.0014, 0.006], [0, 0, -0.0735], metal, 0.0015, POLISHED);
  a.box([0.0085, thick - 0.0006, 0.05], [0, 0, -0.1], metal, 0.0008, POLISHED);
  a.box([0.0085, thick - 0.0006, 0.007], [0, 0, -0.1285], metal, 0.0006, { ...POLISHED, taper: 0.4, turn: [Math.PI, 0, 0] });
  for (const face of SIDES) a.box([0.0016, 0.0007, 0.047], [0.0008, face * (thick / 2 - 0.0002), -0.101], IRON);
  [0.0036, 0.0022, 0.0042, 0.0016, 0.0034, 0.0026].forEach((deep, i) => {
    for (const side of SIDES) a.box([deep, thick - 0.0012, 0.0052], [side * (0.0042 + deep / 2), 0, -0.083 - i * 0.0078 - (side > 0 ? 0 : 0.003)], metal, 0.0008, POLISHED);
  });
}

function hang(seed: number, bow: Bow, metal: number, fob: Fob): Carver {
  const a = new Carver(seed, 0.04 * KEY.carved);
  const draw = () => {
    a.ring(RING, 0.0016, [0, 0, -RING], NICKEL, 26, 6, TO_THE_VIEWER);
    a.ring(RING, 0.0016, [0.0012, 0.0024, -RING - 0.0008], NICKEL, 26, 6, TO_THE_VIEWER);
    a.at([-0.012, -0.0035, 0.004], [0, 0.16, 0], () => blade(a, bow, metal));
    a.at([0.02, 0.004, -0.027], [0, -0.13, 0], () => {
      a.ring(0.006, 0.0013, [0, 0, 0], NICKEL, 14, 5, TO_THE_VIEWER);
      a.at([0, 0, -0.005], [0, 0, 0], () => fob(a));
    });
  };
  a.good("car_key", () => a.at([0, 0, 0], [0, 0, 0], draw, KEY.carved));
  return a;
}

const medal: Fob = (a) => {
  const pear = Array.from({ length: 26 }, (_, i): readonly [number, number] => {
    const angle = (i / 26) * TAU;
    const wide = 0.026 - 0.009 * Math.max(0, Math.sin(angle)) ** 1.5;
    return [Math.cos(angle) * wide, Math.sin(angle) * 0.042];
  });
  slab(a, pear, 0.0052, [0, 0, -0.04], HIDES.black, 0.0016);
  for (const face of SIDES) stitched(a, pear.map(([x, z]) => [x * 0.86, z * 0.91] as const), [0, face * 0.0029, -0.04], ROPE);
  a.box([0.009, 0.0085, 0.01], [0, 0, 0], HIDES.black, 0.002);
  a.cylinder(0.0024, 0.0098, [0, 0.0049, -0.007], BRASS, 0.0008, 10, { turn: TO_THE_VIEWER });
  turned(a, [[0.0165, 0], [0.0185, 0.0012], [0.0185, 0.003], [0.0165, 0.0042], [0.015, 0.0032]], [0, -0.0026, -0.048], NICKEL, 28, { ...POLISHED, turn: TO_THE_VIEWER });
  a.cylinder(0.0152, 0.0034, [0, -0.0026, -0.048], WHITE, 0.0008, 26, { ...PAINTED, turn: TO_THE_VIEWER });
  for (const x of [-0.0028, 0.0028]) a.box([0.0026, 0.0009, 0.028], [x, -0.0063, -0.048], CREAM, 0, ENAMEL);
};

const float: Fob = (a) => {
  a.tube([[0, 0, 0.004], [0.001, 0, -0.008], [0, 0, -0.022]], 0.0024, ROPE, 7);
  turned(a, [[0.0034, 0], [0.0045, 0.003], [0.0034, 0.006]], [0, 0, -0.021], ROPE, 10);
  a.ball(0.0235, [0, 0, -0.043], CORK, 3, { rough: 0.02 });
  turned(a, [[0.0218, -0.0095], [0.0242, -0.005], [0.0246, 0], [0.0242, 0.005], [0.0218, 0.0095]], [0, 0, -0.043], WHITE, 28, PAINTED);
  for (const up of [-0.0108, 0.0108]) a.ring(0.0216, 0.0008, [0, 0, -0.043 + up], CREAM, 24, 4);
  for (let i = 0; i < 9; i += 1) {
    const [turn, up] = [i * 2.4, i % 2 ? 0.0165 : -0.0165];
    a.ball(0.0014, [Math.cos(turn) * 0.0163, Math.sin(turn) * 0.0163, -0.043 + up], 0x8f6236, 1);
  }
  a.tube([[0, 0, -0.064], [0.002, 0, -0.071], [-0.001, 0, -0.079]], 0.0024, ROPE, 6);
  for (const side of [-1, 0, 1]) a.tube([[0, 0, -0.078], [side * 0.003, 0, -0.09]], 0.0011, ROPE, 4);
};

const plank: Fob = (a) => {
  slab(a, rounded(0.036, 0.08, 0.007), 0.008, [0, 0, -0.04], OAK, 0.0018, ENAMEL);
  for (const face of SIDES) {
    slab(a, rounded(0.023, 0.046, 0.003), 0.0012, [0, face * 0.0043, -0.045], WHITE, 0.0004, PAINTED);
    for (const x of [-0.0145, 0.0145]) a.box([0.0008, 0.0004, 0.058], [x, face * 0.0041, -0.044], WALNUT);
    for (const z of [-0.074, -0.0735]) a.box([0.026, 0.0004, 0.0008], [0, face * 0.0041, z], WALNUT);
  }
  turned(a, washer(0.0034, 0.0062, 0.0098), [0, 0.0049, -0.0095], BRASS, 16, { ...POLISHED, turn: TO_THE_VIEWER });
  a.cylinder(0.0035, 0.0086, [0, 0.0043, -0.0095], IRON, 0, 12, { turn: TO_THE_VIEWER });
};

const spanner: Fob = (a) => {
  a.box([0.015, 0.0048, 0.052], [0, 0, -0.04], WHITE, 0.0016, PAINTED);
  a.box([0.0065, 0.0056, 0.04], [0, 0, -0.04], NICKEL, 0.0008, POLISHED);
  turned(a, washer(0.0062, 0.0125, 0.0062), [0, 0.0031, -0.0085], NICKEL, 24, { ...POLISHED, turn: TO_THE_VIEWER });
  a.box([0.022, 0.0062, 0.011], [0, 0, -0.068], NICKEL, 0.0018, POLISHED);
  for (const side of SIDES) a.box([0.0072, 0.0062, 0.018], [side * 0.0088, 0, -0.0785], NICKEL, 0.0016, { ...POLISHED, turn: [0, -side * 0.16, 0] });
  for (const z of [-0.024, -0.056]) a.box([0.0162, 0.0054, 0.0014], [0, 0, z], IRON);
};

const bell: Fob = (a) => {
  a.box([0.0085, 0.0032, 0.026], [0, 0, -0.01], HIDES.tan, 0.001);
  a.cylinder(0.0022, 0.0046, [0, 0.0023, -0.004], BRASS, 0.0006, 9, { turn: TO_THE_VIEWER });
  turned(a, [[0.0035, 0], [0.0045, -0.003], [0.012, -0.006], [0.0165, -0.014], [0.0178, -0.026], [0.0225, -0.034], [0.0215, -0.0355], [0.0165, -0.029]], [0, 0, -0.023], WHITE, 28, PAINTED);
  a.ring(0.0221, 0.0011, [0, 0, -0.0572], BRASS, 28, 5);
  a.tube([[0, 0, -0.035], [0.001, 0, -0.056]], 0.0012, IRON, 5);
  a.ball(0.0046, [0.001, 0, -0.0605], BRASS, 2, POLISHED);
  for (const side of SIDES) a.at([side * 0.004, -0.0035, -0.021], [0, side * 0.75, 0], () => a.box([0.017, 0.0022, 0.0078], [side * 0.008, 0, 0], 0xc24a3c, 0.001));
  a.ball(0.0036, [0, -0.0045, -0.021], 0xc24a3c, 1);
};

export const KEYS = {
  key_spider: () => hang(1501, "round", NICKEL, medal),
  key_riviera: () => hang(1502, "clover", BRASS, float),
  key_woody: () => hang(1503, "square", BRASS, plank),
  key_pickup: () => hang(1504, "square", NICKEL, spanner),
  key_scooter: () => hang(1505, "round", BRASS, bell),
} satisfies Recipes;
