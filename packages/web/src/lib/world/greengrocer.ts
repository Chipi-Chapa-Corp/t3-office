import { Carver } from "./carver.ts";
import { PAINT } from "./paints.ts";
import { screw } from "./pieces/fittings.ts";
import { blend, type Vec } from "./sculptor.ts";
import { IRON, priceTag, SIDES, TAU, UP, WHITE } from "./shopJoinery.ts";

const { oak, walnut } = PAINT;
const [STALK, LEAF, SEAM, FLESH, PITH] = [0x5a4028, 0x5f9448, 0x2a2320, 0xf6ecd0, 0x4a2f1c];

type Fruit = (a: Carver, r: number, nth: number) => void;
type Outline = readonly (readonly [out: number, up: number])[];

const turnedFruit = (a: Carver, outline: Outline, r: number, color: number, foot: number, turn: Vec = [0, 0, 0]): void =>
  a.lathe(outline.map(([out, up]) => [out * r, up * r] as const), [0, 0, 0], color, 14, { smooth: 80, foot, turn });

const ROUND: Outline = [[0, -1], [0.5, -0.87], [0.87, -0.5], [1, 0], [0.87, 0.5], [0.5, 0.87], [0, 0.98]];
const APPLE: Outline = [[0, -0.78], [0.38, -0.9], [0.8, -0.58], [0.98, 0.02], [0.9, 0.5], [0.52, 0.8], [0.18, 0.7], [0, 0.56]];
const LEMON: Outline = [[0, -1.24], [0.16, -1.14], [0.3, -0.98], [0.72, -0.6], [0.88, 0], [0.72, 0.6], [0.3, 0.98], [0.14, 1.12], [0, 1.16]];
const PEAR: Outline = [[0, -0.78], [0.4, -0.86], [0.86, -0.5], [0.94, -0.06], [0.72, 0.4], [0.46, 0.78], [0.36, 1.04], [0.2, 1.2], [0, 1.24]];

const apple: Fruit = (a, r, nth) => {
  turnedFruit(a, APPLE, r, nth % 3 ? 0xd2413a : 0xc8393a, 0xe0a24a);
  a.tube([[0, 0, r * 0.56], [r * 0.06, 0, r * 0.84], [r * 0.16, 0, r * 1.06]], r * 0.055, STALK, 5);
  if (nth % 2) a.leaf(r * 0.62, r * 0.34, [r * 0.08, 0, r * 0.88], [0.35, 0, nth], LEAF, LEAF, 0);
};

const orange: Fruit = (a, r, nth) => {
  turnedFruit(a, ROUND, r, 0xf0963a, 0xd97a28, [0.3 * (nth % 3), 0.2 * nth, 0]);
  if (nth === 4) {
    for (const turn of [[0, 0, 0], [UP, 0, 0], [UP, UP, 0]] as const) a.ring(r * 0.995, r * 0.03, [0, 0, 0], SEAM, 22, 4, [turn[0] + 0.4, turn[1] + 0.3, 0]);
    return;
  }
  a.lathe([[r * 0.13, 0], [r * 0.05, r * 0.05], [0, r * 0.03]], [0, 0, r * 0.96], LEAF, 5, { isOpen: true });
};

const lime: Fruit = (a, r, nth) => turnedFruit(a, LEMON.map(([out, up]) => [out * 0.94, up * 0.86] as const), r, 0x8fc552, 0x6da03c, [UP, 0, nth * 1.3]);
const lemon: Fruit = (a, r, nth) => turnedFruit(a, LEMON, r, 0xf5d64a, 0xe0b534, [UP - 0.1, 0, nth * 0.9 + 0.4]);

const plum: Fruit = (a, r, nth) => {
  turnedFruit(a, ROUND.map(([out, up]) => [out * 0.9, up * 0.98] as const), r, 0x6a4a86, 0x46305e, [0.25, 0.15 * nth, 0]);
  a.tube([[0, 0, r * 0.9], [r * 0.08, 0, r * 1.2]], r * 0.045, STALK, 5);
};

const pear: Fruit = (a, r, nth) => a.at([0, 0, 0], [nth % 2 ? 1.25 : 0.12, 0, nth * 1.7], () => {
  turnedFruit(a, PEAR, r, 0xc3cf62, 0xa9a545);
  a.tube([[0, 0, r * 1.2], [r * 0.05, 0, r * 1.4], [r * 0.14, 0, r * 1.54]], r * 0.05, STALK, 5);
});

const CRATES: readonly (readonly { readonly name: string; readonly price: string; readonly draw: Fruit; readonly color: number }[])[] = [
  [{ name: "APPLES", price: "0.6", draw: apple, color: 0xd2413a }, { name: "ORANGES", price: "0.8", draw: orange, color: 0xf0963a }, { name: "LIMES", price: "0.5", draw: lime, color: 0x8fc552 }],
  [{ name: "LEMONS", price: "0.7", draw: lemon, color: 0xf5d64a }, { name: "PLUMS", price: "0.4", draw: plum, color: 0x6a4a86 }, { name: "PEARS", price: "0.9", draw: pear, color: 0xc3cf62 }],
];

function crate(a: Carver, name: string): void {
  a.closeUp(() => {
    for (const y of [-0.132, 0, 0.132]) a.box([0.53, 0.122, 0.014], [0, y, 0.022], blend(oak, walnut, Math.abs(y) * 0.9), 0.003);
    for (const side of SIDES) {
      for (const [i, z] of [0.055, 0.12].entries()) {
        a.box([0.53, 0.016, 0.052], [0, side * 0.2, z], blend(oak, i ? WHITE : walnut, 0.1), 0.004);
        a.box([0.014, 0.4, 0.052], [side * 0.262, 0, z], blend(oak, i ? walnut : WHITE, 0.08), 0.004);
      }
      for (const x of SIDES) a.box([0.03, 0.03, 0.135], [x * 0.243, side * 0.18, 0.083], walnut, 0.004);
      for (const z of [0.055, 0.12]) screw(a, [side * 0.243, -0.2085, z], [UP, 0, 0], 0x8d949a);
    }
    a.print(name, 0.034, [0, -0.2095, 0.12], PITH, [0, 0, 0], 0.0022);
  }, () => {
    a.box([0.53, 0.4, 0.03], [0, 0, 0.02], oak);
    for (const side of SIDES) {
      a.box([0.53, 0.02, 0.12], [0, side * 0.2, 0.087], oak);
      a.box([0.02, 0.4, 0.12], [side * 0.262, 0, 0.087], oak);
    }
  });
}

function bittenApple(a: Carver, at: Vec): void {
  a.at(at, [0.5, 0.2, 0.4], () => a.good("fruit", () => {
    const r = 0.068;
    turnedFruit(a, APPLE, r, 0xd2413a, 0xe0a24a);
    a.tube([[0, 0, r * 0.56], [r * 0.12, 0, r * 1.02]], r * 0.055, STALK, 5);
    a.closeUp(() => {
      for (const [x, z] of [[-0.3, 0.1], [0.12, 0.24], [0.02, -0.18]] as const) a.lathe([[r * 0.34, 0], [r * 0.2, r * 0.035], [0, r * 0.05]], [x * r, -r * 0.93, z * r], FLESH, 12, { turn: [UP, 0, 0], isOpen: true, smooth: 80 });
      for (const x of [-0.12, 0.06]) a.ball(r * 0.06, [x * r, -r * 1, 0.04 * r], PITH, 1, { stretch: [0.6, 0.5, 1.2] });
    });
  }));
}

export function fruitCrates(): Carver {
  const a = new Carver(91, 0.5);
  a.mirrored(() => {
    a.box([0.055, 0.055, 0.78], [0.83, 0.3, 0.39], walnut, 0.008);
    a.box([0.055, 0.055, 0.4], [0.83, -0.32, 0.2], walnut, 0.008);
    a.box([0.045, 0.74, 0.05], [0.83, 0, 0.56], walnut, 0.008, { turn: [0.55, 0, 0] });
    a.box([0.045, 0.6, 0.045], [0.83, 0, 0.14], walnut, 0.008);
  });
  for (const [y, z] of [[-0.34, 0.33], [0.05, 0.56]] as const) a.box([1.68, 0.035, 0.06], [0, y, z], blend(walnut, oak, 0.3), 0.007);
  for (const [row, y, z] of [[0, -0.2, 0.42], [1, 0.2, 0.68]] as const) a.at([0, y, z], [0.4, 0, 0], () => {
    CRATES[row]!.forEach(({ name, price, draw, color }, i) => a.at([(i - 1) * 0.56, 0, 0], [0, 0, 0], () => {
      crate(a, name);
      const isEaten = row === 0 && i === 0;
      for (let k = 0; k < (isEaten ? 5 : 6); k += 1) {
        const at: Vec = [-0.158 + (k % 3) * 0.158 + (a.random() - 0.5) * 0.012, -0.092 + Math.floor(k / 3) * 0.184, 0.118 + (k % 2) * 0.012];
        a.at(at, [0, 0, 0], () => a.good("fruit", () => a.closeUp(() => draw(a, 0.076, k), () => a.ball(0.08, [0, 0, 0], color, 1))));
      }
      a.closeUp(() => priceTag(a, [0.16, -0.222, 0.175], 0, price));
    }));
  });
  bittenApple(a, [0.84, -0.32, 0.462]);
  a.box([0.045, 0.045, 0.004], [0.83, -0.32, 0.402], IRON, 0.001);
  a.closeUp(() => {
    for (let i = 0; i < 3; i += 1) a.leaf(0.05, 0.026, [-0.7 + i * 0.5, -0.4 - (i % 2) * 0.05, 0.004], [0.1, 0, (i / 3) * TAU], LEAF, blend(LEAF, WHITE, 0.2), 0);
  });
  return a;
}
