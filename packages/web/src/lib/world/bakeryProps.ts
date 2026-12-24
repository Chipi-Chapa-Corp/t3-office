import { breadCounter } from "./bakery/bench.ts";
import { baguette, batard, boule, bun, pretzel, tinLoaf, wreath } from "./bakery/breads.ts";
import { berry, cakeStand, cherry, cinnamonRoll, croissant, doughnut, eclair, gingerbread, layers, rosette, strawberry, tart } from "./bakery/pastries.ts";
import { cakeTins, flourSack, kitchenScale, rollingPins, tongs } from "./bakery/stores.ts";
import { Carver } from "./carver.ts";
import { paper } from "./paper.ts";
import { blend, type Vec } from "./sculptor.ts";
import { plinths, shelves } from "./pieces/counters.ts";
import { framed } from "./pieces/fittings.ts";
import { along, any, BRASS, CREAM, CRUST, LIT, OAK, PAINTED, plank, priceTag, SIDES, STEEL, TAU, UP, WALNUT, WHITE } from "./shopJoinery.ts";

const [WICKER, WICKER_SHADE, LINEN, STRIPE, MARBLE, CHOCOLATE, STRAW] = [0xc08a4c, 0x8d5c2d, 0xf1e8d6, 0xb4483c, 0xe8e4dd, 0x4a2a1e, 0xe0bb62];

function basket(a: Carver, [x, y, z]: Vec, radius: number, high: number, deep = 1): void {
  const [columns, rows] = [28, Math.round(high / 0.021)];
  const wave = (row: number, column: number) => ((row + column) % 2 ? 0.0035 : -0.0015);
  const at = (row: number, column: number): Vec => {
    const [turn, share] = [(column / columns) * TAU, row / rows];
    const out = radius * (0.8 + share * 0.2) + wave(row, column % columns);
    return [x + Math.cos(turn) * out, y + Math.sin(turn) * out * deep, z + share * high];
  };
  paper(a, Array.from({ length: rows + 1 }, (_, row) => Array.from({ length: columns + 1 }, (__, column) => at(row, column))), (row, column) => ({ color: (row + column) % 2 ? WICKER : blend(WICKER, WICKER_SHADE, 0.55) }), 50);
  for (const phase of [0, Math.PI]) {
    a.tube(Array.from({ length: 48 }, (_, i): Vec => {
      const [turn, twist] = [(i / 48) * TAU, (i / 48) * TAU * 12 + phase];
      const out = radius + Math.cos(twist) * 0.005;
      return [x + Math.cos(turn) * out, y + Math.sin(turn) * out * deep, z + high + Math.sin(twist) * 0.005];
    }), 0.0062, phase ? WICKER : blend(WICKER, WICKER_SHADE, 0.35), 6, { isClosed: true });
  }
  const [folds, reach] = [32, [[0.2, -0.3], [0.86, -0.12], [0.97, 0.02], [1.05, 0.03], [1.075, -0.3]] as const];
  const cloth = reach.toReversed().map(([share, up], row) =>
    Array.from({ length: folds + 1 }, (_, i): Vec => {
      const turn = (i / folds) * TAU;
      const drape = row === 0 ? 0.1 * Math.cos(turn * 4 + 0.6) : 0;
      const out = radius * (share + (row === 0 ? 0.03 : 0.012) * Math.sin(i * 1.9));
      return [x + Math.cos(turn) * out, y + Math.sin(turn) * out * deep, z + high + high * (up + drape) + 0.006];
    }));
  paper(a, cloth, (row) => ({ color: row === 0 ? blend(LINEN, STRIPE, 0.12) : LINEN }), 85);
}

function runner(a: Carver, width: number, z: number): void {
  a.box([width, 0.25, 0.003], [0, 0.004, z + 0.0015], LINEN, 0.001);
  for (const side of SIDES) a.box([width + 0.0008, 0.006, 0.0036], [0, 0.004 + side * 0.105, z + 0.0019], STRIPE);
  a.box([width, 0.003, 0.034], [0, -0.1625, z - 0.017], LINEN, 0.001);
}

function wheat(a: Carver, at: Vec, turn: Vec): void {
  a.at(at, turn, () => {
    for (let i = 0; i < 9; i += 1) {
      const [lean, out] = [(i % 3 - 1) * 0.16 + (a.random() - 0.5) * 0.08, (Math.floor(i / 3) - 1) * 0.1];
      const head: Vec = [Math.sin(lean) * 0.3, Math.sin(out) * 0.3, 0.3 + (i % 2) * 0.022];
      a.tube([[lean * -0.12, out * -0.08, 0], [0, 0, 0.09], head], 0.0018, STRAW, 5);
      for (let k = 0; k < 7; k += 1) a.ball(0.0085, [head[0] + (k % 2 ? 0.0045 : -0.0045) + lean * k * 0.01, head[1], head[2] + k * 0.0088], blend(STRAW, 0xb07a30, (k % 3) * 0.18), 1, { stretch: [0.55, 0.55, 1.1], turn: [0, k % 2 ? 0.5 : -0.5, 0] });
    }
    a.ring(0.014, 0.004, [0, 0, 0.09], STRIPE, 12, 6);
  });
}

function showCake(a: Carver, at: Vec, foot: number, kind: "chocolate" | "strawberry" | "wedding"): void {
  a.at(at, [0, 0, 0], () => {
    const [radius, high] = [0.142, 0.1];
    a.good("cake", () => {
      cakeStand(a, 0.18, foot, kind === "wedding" ? 0xf7f2ea : kind === "chocolate" ? 0xa9c8bd : 0xe9b9b4);
      const z = foot + 0.0095;
      if (kind === "wedding") {
        const tiers = [[0.142, 0.085], [0.1, 0.075], [0.06, 0.065]] as const;
        let level = z;
        for (const [r, h] of tiers) {
          layers(a, [0, 0, level], { radius: r, high: h, sponge: 0xe8c786, cream: CREAM, icing: 0xfaf3ea, drip: null, isCut: false });
          const beads = Math.round(r * 230);
          for (let i = 0; i < beads; i += 1) a.ball(0.0062, [Math.cos((i / beads) * TAU) * (r + 0.002), Math.sin((i / beads) * TAU) * (r + 0.002), level + 0.005], 0xf3dcd6, 1);
          const swags = Math.round(r * 56);
          for (let i = 0; i < swags; i += 1) {
            const swag = Array.from({ length: 6 }, (_, k): Vec => {
              const turn = ((i + k / 5) / swags) * TAU;
              return [Math.cos(turn) * (r + 0.003), Math.sin(turn) * (r + 0.003), level + h * 0.86 - Math.sin((k / 5) * Math.PI) * 0.018];
            });
            a.tube(swag, 0.0026, 0xe7b3ad, 5);
            rosette(a, [Math.cos((i / swags) * TAU) * (r - 0.008), Math.sin((i / swags) * TAU) * (r - 0.008), level + h], 0.0085, 0xf3dcd6, WHITE);
          }
          level += h;
        }
        bride(a, [-0.018, 0, level]);
        groom(a, [0.02, 0, level]);
        return;
      }
      const isChocolate = kind === "chocolate";
      layers(a, [0, 0, z], { radius, high, sponge: isChocolate ? 0x5a3322 : 0xe8c786, cream: isChocolate ? 0xf0d9c0 : 0xfaf3ea, icing: isChocolate ? 0xe6c4a4 : 0xfaf0e4, drip: isChocolate ? CHOCOLATE : 0xe88a94, isCut: true });
      const count = 9;
      for (let i = 0; i < count; i += 1) {
        const turn = -0.75 + ((i + 0.5) / count) * (TAU - 1.3);
        const [x, y] = [Math.cos(turn) * (radius - 0.028), Math.sin(turn) * (radius - 0.028)];
        rosette(a, [x, y, z + high + 0.002], 0.0185, isChocolate ? 0xe9cdb2 : 0xf3d9d4, isChocolate ? 0xf8e6d2 : WHITE);
        if (isChocolate) cherry(a, [x, y, z + high + 0.038], 0.0115);
        else strawberry(a, [x, y, z + high + 0.041], [Math.PI, 0, i], 0.018);
      }
      if (!isChocolate) for (const [x, y] of [[-0.05, 0.02], [-0.03, -0.035], [-0.012, 0.04], [-0.062, -0.012]] as const) berry(a, [x, y, z + high + 0.011], 0.0095);
      else for (let i = 0; i < 9; i += 1) a.box([0.03, 0.005, 0.002], [-0.03 + (a.random() - 0.5) * 0.07, (a.random() - 0.5) * 0.07, z + high + 0.007 + i * 0.0014], i % 3 ? 0x6a3d28 : 0x8a5a3c, 0, { turn: [a.random() * 0.5, a.random() * 0.5, i * 1.3] });
    });
  });
}

function bride(a: Carver, [x, y, z]: Vec): void {
  a.lathe([[0.014, 0], [0.0145, 0.004], [0.009, 0.016], [0.0075, 0.022], [0, 0.026]], [x, y, z], WHITE, 12, { smooth: 60 });
  a.ball(0.0092, [x, y - 0.001, z + 0.03], 0xe8e2dc, 2);
  for (const side of SIDES) a.lathe([[0.0042, 0], [0, 0.009]], [x + side * 0.0058, y, z + 0.0355], 0xe8e2dc, 5);
  for (const side of SIDES) a.ball(0.0014, [x + side * 0.0034, y - 0.0092, z + 0.032], 0x2a2320, 1);
  a.ball(0.0016, [x, y - 0.0102, z + 0.029], 0xd98f96, 1);
  a.lathe([[0.013, 0], [0.0105, 0.016], [0.006, 0.023], [0, 0.025]], [x, y + 0.005, z + 0.016], 0xf7f4f0, 12, { smooth: 70 });
}

function groom(a: Carver, [x, y, z]: Vec): void {
  a.ball(0.0125, [x, y, z + 0.0105], 0xf0c04c, 2, { stretch: [0.9, 1.1, 0.84] });
  a.ball(0.0088, [x, y - 0.003, z + 0.026], 0xf0c04c, 2);
  a.box([0.0085, 0.008, 0.0028], [x, y - 0.0125, z + 0.0245], 0xe07a35, 0.001);
  for (const side of SIDES) a.ball(0.0014, [x + side * 0.0036, y - 0.0106, z + 0.0285], 0x2a2320, 1);
  for (const side of SIDES) a.box([0.005, 0.003, 0.0045], [x + side * 0.003, y - 0.0125, z + 0.0165], 0x26262c, 0.001);
  a.cylinder(0.0095, 0.002, [x, y - 0.002, z + 0.0335], 0x26262c, 0, 12);
  a.cylinder(0.0062, 0.0105, [x, y - 0.002, z + 0.035], 0x26262c, 0.001, 12);
}

function shelfOfLoaves(a: Carver, z: number, row: number): void {
  if (row === 0) {
    basket(a, [-0.36, -0.005, z], 0.142, 0.13);
    for (let i = 0; i < 8; i += 1) {
      const [turn, out] = [i * 2.39996, i < 7 ? 0.078 : 0.02];
      bun(a, [-0.36 + Math.cos(turn) * out, -0.005 + Math.sin(turn) * out, z + (i < 7 ? 0.108 : 0.143)], any(a, CRUST), i % 3 ? "seeds" : "sugar");
    }
    runner(a, 0.62, z);
    for (const [i, [y, up]] of ([[-0.09, 0], [-0.018, 0], [0.054, 0], [-0.052, 0.046], [0.02, 0.046]] as const).entries()) baguette(a, [0.21 + (i % 2) * 0.03, y, z + 0.004 + up], [0, 0, -UP + (a.random() - 0.5) * 0.07], CRUST[i % 3]!);
    return;
  }
  runner(a, 1.12, z);
  const level = z + 0.0035;
  if (row === 1) along(4, 1.14, (x, i) => batard(a, [x, 0, level], [0, 0, 0.62 + (a.random() - 0.5) * 0.2], CRUST[(i + 1) % 3]!));
  else if (row === 2) along(4, 1.14, (x, i) => boule(a, [x, 0, level], [0, 0, (a.random() - 0.5) * 0.7], i % 2 ? "cross" : "leaf", CRUST[i % 3]!, i % 2 ? 1 : 1.06));
  else along(6, 1.14, (x, i) => tinLoaf(a, [x, 0.01, level], [0, 0, (a.random() - 0.5) * 0.12], CRUST[i % 3]!, i % 2 === 1));
}

function shelfOfStores(a: Carver, z: number, row: number): void {
  if (row === 0) {
    flourSack(a, [-0.42, 0.02, z], 0.08, false);
    flourSack(a, [-0.1, 0, z], -0.12, true);
    for (const [i, [x, y, up]] of ([[0.2, 0.02, 0], [0.42, 0.01, 0], [0.31, 0.015, 0.128]] as const).entries()) tinLoaf(a, [x, y, z + up], [0, 0, 0.05 - i * 0.06], CRUST[i]!, i === 2);
  } else if (row === 1) {
    kitchenScale(a, [-0.38, 0, z], 0.1);
    rollingPins(a, [-0.06, 0.02, z]);
    cakeTins(a, [0.34, 0.01, z]);
  } else if (row === 2) {
    runner(a, 1.12, z);
    boule(a, [-0.42, 0, z + 0.0035], [0, 0, 0.3], "leaf", CRUST[1], 1.04);
    tongs(a, [0.12, -0.02, z + 0.0035], 0.35);
    for (let i = 0; i < 22; i += 1) a.box([0.005, 0.004, 0.003], [-0.2 + a.random() * 0.68, (a.random() - 0.5) * 0.18, z + 0.005], CRUST[i % 3]!, 0, { turn: [0, 0, i] });
  } else {
    along(3, 0.62, (x, i) => tinLoaf(a, [x - 0.24, 0.01, z], [0, 0, (i - 1) * 0.05], CRUST[(i + 1) % 3]!, i === 1));
    wreath(a, [0.33, 0.06, z + 0.17], [UP - 0.25, 0, 0], 0.145, CRUST[0]);
  }
}

type Labels = readonly (readonly [left: string, right: string])[];

const LOAVES: Labels = [["ROLLS", "STICKS"], ["BATARD", "RYE"], ["LEAF", "CROSS"], ["TIN", "SEEDED"]];
const STORES: Labels = [["FLOUR", "TIN"], ["SCALE", "TINS"], ["LAST ONE", "SOLD OUT"], ["TIN", "PLAIT"]];

const labelled = (labels: Labels, fill: typeof shelfOfLoaves) => (a: Carver, z: number, row: number): void => {
  fill(a, z, row);
  along(2, 1.1, (x, i) => {
    const words = labels[row]![i]!;
    a.box([0.066 + words.length * 0.014, 0.004, 0.034], [x, -0.1665, z - 0.019], 0x2f3433, 0.0015);
    a.print(words, 0.018, [x, -0.1705, z - 0.019], 0xf4ead2, [0, 0, 0], 0.0015);
  });
};

function trays(a: Carver, w: number, z: number, deep: number, back: number): void {
  along(3, w, (x) => {
    a.box([w / 3 - 0.03, deep, 0.004], [x, back, z + 0.002], 0xcfd4d4, 0.001);
    for (const side of SIDES) a.box([w / 3 - 0.03, 0.004, 0.011], [x, back + side * (deep / 2), z + 0.0055], STEEL, 0.0015);
    a.box([w / 3 - 0.07, deep - 0.04, 0.002], [x, back, z + 0.005], 0xfbf7ee);
  });
}

function pastryCase(): Carver {
  const a = new Carver(320, 0.35);
  const w = 1.7;
  a.box([w - 0.08, 0.5, 0.08], [0, 0.03, 0.04], 0x241b16);
  a.box([w, 0.58, 0.34], [0, 0, 0.24], WHITE, 0.006, PAINTED);
  along(4, w, (x) => framed(a, w / 4 - 0.006, 0.31, [x, -0.288, 0.245], WHITE, [0, 0, 0], PAINTED));
  a.box([w + 0.03, 0.62, 0.028], [0, 0, 0.424], MARBLE, 0.007);
  a.box([w - 0.02, 0.02, 0.86], [0, 0.296, 0.868], 0xf3ead9);
  for (const s of SIDES) {
    for (const y of [-0.286, 0.27]) a.box([0.022, 0.022, 0.85], [s * (w / 2 - 0.011), y, 0.863], BRASS, 0.004);
    a.box([0.016, 0.54, 0.016], [s * (w / 2 - 0.011), -0.008, 1.27], BRASS, 0.003);
  }
  a.box([w, 0.018, 0.018], [0, -0.286, 1.28], BRASS, 0.004);
  a.box([w, 0.018, 0.018], [0, -0.286, 0.447], BRASS, 0.004);
  for (const [i, y] of [-0.112, 0.187].entries()) plank(a, [w + 0.05, 0.296, 0.036], [0, y - 0.015, 1.308], blend(OAK, i % 2 ? WHITE : WALNUT, 0.08));
  for (const y of [-0.24, 0.1]) {
    a.box([w - 0.1, 0.035, 0.022], [0, y, 1.278], 0x3a3430, 0.004);
    a.box([w - 0.14, 0.022, 0.008], [0, y, 1.265], 0xffe6b4, 0.003, LIT);
  }
  const levels = [[0.438, 0.5, 0], [0.74, 0.4, 0.06], [1.0, 0.31, 0.11]] as const;
  for (const [row, [z, deep, back]] of levels.entries()) {
    if (row) {
      a.box([w - 0.05, deep + 0.03, 0.009], [0, back, z - 0.0055], 0xcfe0dc, 0.002);
      a.box([w - 0.05, 0.007, 0.013], [0, back - deep / 2 - 0.017, z - 0.0055], BRASS, 0.002);
      for (const s of SIDES) a.tube([[s * (w / 2 - 0.04), back + deep / 2 - 0.02, z - 0.014], [s * (w / 2 - 0.04), 0.285, z - 0.05]], 0.006, BRASS, 8);
    }
    trays(a, w - 0.08, z, deep - 0.06, back);
  }
  const step = (w - 0.08) / 3;
  const grid = (tray: number, columns: number, lines: number, level: (typeof levels)[number], sold: readonly number[], draw: (at: Vec, i: number) => void) => {
    const [z, deep, back] = level;
    for (let i = 0; i < columns * lines; i += 1) if (!sold.includes(i)) draw([(tray - 1) * step + (((i % columns) + 0.5) / columns - 0.5) * (step - 0.08), back + ((Math.floor(i / columns) + 0.5) / lines - 0.5) * (deep - 0.12), z + 0.0065], i);
  };
  grid(0, 4, 2, levels[2], [2, 6], (at) => croissant(a, at, (a.random() - 0.5) * 0.5));
  grid(1, 4, 2, levels[2], [5], (at, i) => doughnut(a, at, [0xe89ab4, CHOCOLATE, 0xf6ecd8, 0xd99a4e][(i * 3 + (i >> 2)) % 4]!, i % 3 !== 1));
  grid(2, 3, 2, levels[2], [0, 1, 2, 4], (at) => cinnamonRoll(a, at, a.random() * TAU));
  tongs(a, [step - 0.03, 0.045, levels[2][0] + 0.0065], -0.25);
  grid(0, 4, 2, levels[1], [3, 6], (at, i) => tart(a, at, (["berries", "lemon", "strawberries"] as const)[(i + (i >> 2)) % 3]!));
  grid(1, 5, 2, levels[1], [1, 2, 6, 7], (at, i) => eclair(a, at, 0, i % 2 ? CHOCOLATE : 0xf0cf94));
  grid(2, 3, 2, levels[1], [0, 1], (at, i) => (i === 4 ? gingerbread(a, [at[0], at[1] - 0.05, at[2] + 0.002], [-UP, 0, 0.2], 0.15, true) : gingerbread(a, [at[0], at[1], at[2] + 0.002], [-UP, 0, 0], 0.15)));
  showCake(a, [-step, 0, 0.44], 0.05, "strawberry");
  showCake(a, [step, 0, 0.44], 0.05, "chocolate");
  for (const [x, y] of [[-0.12, -0.06], [0.11, 0.06]] as const) pretzel(a, [x, y, 0.447], [0, 0, x * 2], 1.1);
  for (const [row, [z, deep, back]] of levels.entries()) along(3, w - 0.08, (x, i) => priceTag(a, [x + step * 0.3, back - deep / 2 + 0.012, z + 0.032], 0, ["2.4", "1.9", "2.8", "3.6", "3.2", "1.5", "4.5", "2.2", "4.8"][(2 - row) * 3 + i]!));
  return a;
}

export const BAKERY_PROPS = {
  bread_counter: breadCounter,
  shelf_bread: shelves(301, labelled(LOAVES, shelfOfLoaves), 4, WALNUT, false),
  shelf_stores: shelves(302, labelled(STORES, shelfOfStores), 4, WALNUT, false),
  case_pastry: pastryCase,
  window_bread: () => {
    const a = new Carver(330, 0.35);
    plinths(a, [0.6, 0.78, 0.6], OAK);
    for (const side of SIDES) {
      const x = side * 0.48;
      basket(a, [x, 0.03, 0.62], 0.165, 0.25);
      for (let i = 0; i < 7; i += 1) {
        const [turn, out] = [i * 0.898, i ? 0.095 : 0];
        const [px, py] = [Math.cos(turn) * out, Math.sin(turn) * out];
        baguette(a, [x + px * 0.75, 0.03 + py * 0.75, 0.9 + (i % 3) * 0.035], [UP + py * 1.6, px * 1.6, turn + UP], CRUST[i % 3]!);
      }
      priceTag(a, [x, -0.2, 0.655], side * -0.12, side < 0 ? "1.8" : "2.1");
    }
    a.box([0.4, 0.42, 0.02], [0, -0.02, 0.81], WALNUT, 0.006);
    a.at([0, 0.14, 0.82], [0, 0, 0], () => {
      for (const side of SIDES) a.tube([[side * 0.13, -0.05, 0.004], [side * 0.11, 0.0, 0.05], [side * 0.075, 0.08, 0.36]], 0.007, 0x2b2a2c, 8);
      a.tube([[-0.13, -0.05, 0.004], [-0.13, -0.075, 0.022]], 0.007, 0x2b2a2c, 8);
      a.tube([[0.13, -0.05, 0.004], [0.13, -0.075, 0.022]], 0.007, 0x2b2a2c, 8);
    });
    wreath(a, [0, 0.125, 1.005], [UP - 0.22, 0, 0], 0.155, CRUST[0]);
    boule(a, [-0.085, -0.12, 0.82], [0, 0, 0.4], "leaf", CRUST[2], 0.78);
    tinLoaf(a, [0.095, -0.11, 0.82], [0, 0, 1.25], CRUST[1], true);
    for (const side of SIDES) wheat(a, [side * 0.21, 0.2, 0.8], [0, side * 0.2, side]);
    return a;
  },
  window_cakes: () => {
    const a = new Carver(331, 0.35);
    plinths(a, [0.56, 0.68, 0.56], 0xf0e4d4);
    showCake(a, [-0.48, 0, 0.578], 0.13, "chocolate");
    showCake(a, [0, 0, 0.698], 0.1, "wedding");
    showCake(a, [0.48, 0, 0.578], 0.13, "strawberry");
    for (const [x, price] of [[-0.48, "28"], [0.48, "26"]] as const) {
      priceTag(a, [x, -0.235, 0.612], 0, price);
      for (const side of SIDES) tart(a, [x + side * 0.13, -0.225, 0.578], side < 0 ? "berries" : "lemon");
    }
    return a;
  },
} satisfies Record<string, () => Carver>;
