import { Carver } from "../../world/carver.ts";
import { along, BRASS, CREAM, IRON, LEAVES, LIT, OAK, PAINTED, SIDES, UP, WALNUT, WHITE } from "../../world/shopJoinery.ts";
import type { Answer } from "../../world/register.ts";
import type { Recipes } from "../venue.ts";
import { ALCOVE, BASIN, CABINET, COUNTER, MAT, STAND, TABLE } from "./sizes.ts";

const [STRAW, STRAW_EDGE, INK, PAPER] = [0xb9b57c, 0x3f5140, 0x2a2624, 0xf3ead2] as const;
const [GRANITE, PEBBLE, WATER, BAMBOO, BAMBOO_KNOT] = [0x8d9290, 0xb4b3a8, 0x6fa3a8, 0x8f9c52, 0x6c7a3c] as const;

function bamboo(a: Carver, from: readonly [number, number, number], length: number, radius: number, turn: readonly [number, number, number]): void {
  a.at(from, turn, () => {
    a.cylinder(radius, length, [0, 0, 0], BAMBOO, 0, 9);
    for (let knot = 0.16; knot < length; knot += 0.24) a.cylinder(radius * 1.12, 0.014, [0, 0, knot], BAMBOO_KNOT, 0, 9);
  });
}

export const MODELS = {
  tatami: () => {
    const a = new Carver(701, 0.1);
    a.box([MAT.width, MAT.length, MAT.thickness], [0, 0, MAT.thickness / 2], STRAW);
    for (const side of SIDES) a.box([0.05, MAT.length, 0.004], [side * (MAT.width / 2 - 0.03), 0, MAT.thickness + 0.002], STRAW_EDGE);
    return a;
  },
  low_table: () => {
    const a = new Carver(702, 0.3);
    a.box([TABLE.width, TABLE.depth, 0.05], [0, 0, TABLE.top - 0.025], WALNUT, 0.015);
    for (const x of SIDES) for (const y of SIDES) a.box([0.07, 0.07, TABLE.top - 0.05], [x * (TABLE.width / 2 - 0.09), y * (TABLE.depth / 2 - 0.09), (TABLE.top - 0.05) / 2], WALNUT);
    for (const y of SIDES) a.box([TABLE.width - 0.2, 0.03, 0.06], [0, y * (TABLE.depth / 2 - 0.09), TABLE.top - 0.08], WALNUT);
    return a;
  },
  zabuton: () => {
    const a = new Carver(703, 0.2);
    a.box([0.5, 0.5, 0.09], [0, 0, 0.045], WHITE, 0.04, PAINTED);
    a.ball(0.02, [0, 0, 0.092], CREAM, 1, { stretch: [1, 1, 0.4] });
    return a;
  },
  teapot: () => {
    const a = new Carver(704, 0.1);
    a.good("teapot", () => {
      a.lathe([[0.05, 0], [0.095, 0.05], [0.09, 0.1], [0.04, 0.135], [0.012, 0.15], [0.016, 0.17]], [0, 0, 0], 0x54707a, 12, { smooth: 60 });
      a.tube([[0.08, 0, 0.055], [0.135, 0, 0.09], [0.155, 0, 0.13]], 0.012, 0x54707a, 6);
      a.ring(0.075, 0.009, [0, 0, 0.14], WALNUT, 10, 5, [UP, 0, 0], Math.PI);
    });
    return a;
  },
  tea_cup: () => {
    const a = new Carver(705, 0.05);
    a.good("cup", () => {
      a.lathe([[0.022, 0], [0.036, 0.02], [0.04, 0.07]], [0, 0, 0], WHITE, 10, { smooth: 60, isOpen: true, paint: true });
      a.cylinder(0.034, 0.004, [0, 0, 0.052], 0x8fa04c, 0, 10);
    });
    return a;
  },
  tea_tin: () => {
    const a = new Carver(706, 0.1);
    a.good("tin", () => {
      a.cylinder(0.062, 0.17, [0, 0, 0], WHITE, 0.006, 12, PAINTED);
      a.cylinder(0.064, 0.05, [0, 0, 0.125], BRASS, 0.006, 12);
      a.box([0.07, 0.004, 0.07], [0, -0.0605, 0.065], PAPER);
    });
    return a;
  },
  tea_cabinet: () => {
    const a = new Carver(707, 0.4);
    const { width, depth, rows } = CABINET;
    a.box([width, 0.03, 1.86], [0, depth / 2 - 0.015, 0.93], WALNUT);
    for (const side of SIDES) a.box([0.05, depth, 1.86], [side * (width / 2 - 0.025), 0, 0.93], WALNUT);
    a.box([width + 0.06, depth + 0.04, 0.05], [0, 0, 1.885], WALNUT, 0.01);
    for (const row of rows) a.box([width - 0.1, depth - 0.03, 0.03], [0, -0.01, row - 0.015], OAK);
    return a;
  },
  tea_counter: () => {
    const a = new Carver(708, 0.5);
    const { width, depth, top } = COUNTER;
    a.box([width, depth, top - 0.06], [0, 0, (top - 0.06) / 2], WALNUT);
    a.box([width + 0.1, depth + 0.1, 0.06], [0, 0, top - 0.03], OAK, 0.015);
    along(Math.round(width / 0.06), width - 0.04, (x) => a.box([0.03, 0.03, top - 0.12], [x, -depth / 2 - 0.012, (top - 0.06) / 2], 0x86603f));
    return a;
  },
  iron_kettle: () => {
    const a = new Carver(709, 0.2);
    a.cylinder(0.15, 0.09, [0, 0, 0], 0x5a4a40, 0.02, 14);
    a.cylinder(0.1, 0.012, [0, 0, 0.09], 0xe8622c, 0, 12, LIT);
    a.good("kettle", () => {
      a.lathe([[0.09, 0.1], [0.14, 0.16], [0.13, 0.24], [0.06, 0.28], [0.016, 0.295], [0.022, 0.32]], [0, 0, 0], IRON, 14, { smooth: 60 });
      a.tube([[0.12, 0, 0.2], [0.18, 0, 0.23], [0.2, 0, 0.28]], 0.016, IRON, 6);
      a.ring(0.11, 0.009, [0, 0, 0.27], IRON, 12, 5, [UP, 0, 0], Math.PI);
    });
    return a;
  },
  alcove: () => {
    const a = new Carver(710, 0.5);
    const { width, depth, sill } = ALCOVE;
    a.box([width, depth, sill], [0, 0, sill / 2], WALNUT, 0.012);
    a.box([width - 0.12, 0.02, 1.9], [0, depth / 2 - 0.01, sill + 0.95], 0x8a9468);
    for (const side of SIDES) a.cylinder(0.045, 2.2, [side * (width / 2 - 0.045), -depth / 2 + 0.05, 0], OAK, 0, 9);
    a.box([width, 0.08, 0.09], [0, -depth / 2 + 0.05, 2.16], OAK, 0.01);
    a.box([0.46, 0.012, 1.16], [0, depth / 2 - 0.026, 1.28], PAPER);
    for (const end of [0.7, 1.86]) a.cylinder(0.018, 0.54, [-0.27, depth / 2 - 0.035, end], WALNUT, 0, 7, { turn: [0, UP, 0] });
    a.at([0.01, depth / 2 - 0.035, 1.4], [UP, 0, 0], () => a.ring(0.13, 0.016, [0, 0, 0], INK, 18, 5, [0, 0, 0.6], Math.PI * 1.86));
    a.box([0.035, 0.006, 0.035], [0.13, depth / 2 - 0.035, 0.9], 0xb8322a);
    return a;
  },
  ikebana: () => {
    const a = new Carver(711, 0.15);
    a.good("posy", () => {
      a.lathe([[0.05, 0], [0.09, 0.05], [0.06, 0.16], [0.035, 0.2]], [0, 0, 0], 0x3f5a66, 11, { smooth: 60 });
      a.tube([[0, 0, 0.18], [-0.06, 0, 0.36], [0.08, -0.02, 0.62]], 0.008, WALNUT, 5);
      a.tube([[-0.03, 0, 0.3], [-0.16, -0.02, 0.44]], 0.006, WALNUT, 4);
      for (let i = 0; i < 9; i += 1) a.ball(0.022, [-0.05 + i * 0.017 + (a.random() - 0.5) * 0.05, (a.random() - 0.5) * 0.05, 0.36 + i * 0.03], 0xf0a8b8, 1);
    });
    return a;
  },
  shoji: () => {
    const a = new Carver(712, 0.2);
    a.box([0.88, 0.012, 1.9], [0, 0.01, 1.05], PAPER, 0, LIT);
    for (const side of SIDES) a.box([0.045, 0.04, 2.02], [side * 0.445, 0, 1.01], WALNUT);
    for (const z of [0.05, 2]) a.box([0.93, 0.04, 0.06], [0, 0, z], WALNUT);
    for (const x of [-0.22, 0, 0.22]) a.box([0.014, 0.022, 1.92], [x, -0.004, 1.03], WALNUT);
    for (let i = 1; i < 6; i += 1) a.box([0.86, 0.022, 0.014], [0, -0.004, 0.08 + i * 0.32], WALNUT);
    return a;
  },
  garden_view: () => {
    const a = new Carver(718, 0.1);
    a.box([0.86, 0.012, 1.9], [0, 0.012, 1.05], 0xdfe7c8, 0, LIT);
    a.ball(0.13, [0.2, 0.004, 1.62], 0xfff3cf, 2, { ...LIT, stretch: [1, 0.05, 1] });
    a.ball(0.42, [-0.1, 0.004, 0.14], 0x7d9a58, 2, { stretch: [1, 0.03, 0.32] });
    a.ball(0.2, [0.24, 0, 0.2], GRANITE, 2, { stretch: [1, 0.05, 0.6] });
    for (const [x, length] of [[-0.3, 1.7], [-0.18, 1.5], [0.05, 1.62]] as const) bamboo(a, [x, 0, 0.16], length, 0.018, [0, 0, 0]);
    for (let i = 0; i < 12; i += 1) a.leaf(0.17, 0.04, [-0.22 + (i % 3) * 0.2, -0.004, 0.9 + (i % 4) * 0.26], [-0.2, 0, i % 2 ? 1.9 : -1.9], LEAVES[1], LEAVES[0], 0);
    return a;
  },
  paper_lantern: () => {
    const a = new Carver(713, 0);
    a.box([0.012, 0.012, 0.5], [0, 0, -0.25], IRON);
    a.lathe([[0.07, 0], [0.19, 0.08], [0.22, 0.19], [0.19, 0.3], [0.07, 0.38]], [0, 0, -0.88], 0xf8e4b8, 14, { smooth: 60, glow: true });
    for (const z of [-0.89, -0.51]) a.cylinder(0.075, 0.02, [0, 0, z], WALNUT, 0, 10);
    return a;
  },
  bonsai: () => {
    const a = new Carver(714, 0.3);
    a.good("pot_plant", () => {
      a.box([0.4, 0.26, 0.1], [0, 0, 0.05], 0x39586a, 0.02);
      a.box([0.35, 0.21, 0.02], [0, 0, 0.1], 0x4f6b3a, 0.008);
      a.tube([[-0.04, 0, 0.1], [-0.08, 0, 0.2], [0.03, 0.01, 0.31], [0, 0, 0.44]], 0.026, 0x6a5140, 7);
      a.tube([[0, 0, 0.28], [0.16, 0, 0.34]], 0.014, 0x6a5140, 5);
      for (const [x, z, r] of [[0, 0.47, 0.13], [0.18, 0.37, 0.09], [-0.12, 0.31, 0.085]] as const) a.ball(r, [x, 0, z], LEAVES[0], 2, { stretch: [1.2, 0.95, 0.5], rough: 0.2 });
    });
    return a;
  },
  bonsai_stand: () => {
    const a = new Carver(715, 0.3);
    a.box([0.56, 0.4, 0.04], [0, 0, STAND - 0.02], WALNUT, 0.012);
    for (const x of SIDES) for (const y of SIDES) a.box([0.04, 0.04, STAND - 0.04], [x * 0.23, y * 0.15, (STAND - 0.04) / 2], WALNUT);
    return a;
  },
  water_basin: () => {
    const a = new Carver(716, 0.35);
    const { pivot, across } = BASIN;
    for (let i = 0; i < 26; i += 1) {
      const [turn, away] = [i * 2.4, 0.1 + 0.082 * Math.sqrt(i)];
      a.ball(0.055 + a.random() * 0.03, [Math.cos(turn) * away * 1.15, Math.sin(turn) * away, 0.03], i % 3 ? PEBBLE : GRANITE, 1, { stretch: [1.2, 1, 0.55] });
    }
    a.lathe([[0.2, 0], [0.27, 0.12], [0.26, 0.3], [0.19, 0.31], [0.17, 0.22], [0, 0.22]], [-0.12, 0, 0], GRANITE, 13, { smooth: 40 });
    a.cylinder(0.185, 0.01, [-0.12, 0, 0.27], WATER, 0, 13);
    for (const y of SIDES) bamboo(a, [across, y * 0.09, 0], pivot + 0.08, 0.022, [0, 0, 0]);
    bamboo(a, [across + 0.16, 0, 0], 0.94, 0.03, [0, 0, 0]);
    bamboo(a, [across + 0.18, 0, 0.88], 0.24, 0.02, [0, -UP - 0.2, 0]);
    return a;
  },
  water_spout: () => {
    const a = new Carver(717, 0.1);
    bamboo(a, [0.24, 0, 0], 0.62, 0.036, [0, -UP, 0]);
    a.cylinder(0.012, 0.22, [0, 0.11, 0], WALNUT, 0, 6, { turn: [UP, 0, 0] });
    return a;
  },
} satisfies Recipes;

export const ANSWERS = {
  tatami: "built in",
  low_table: "built in",
  zabuton: "use",
  teapot: "owes take",
  tea_cup: "owes take",
  tea_tin: "owes take",
  tea_cabinet: "built in",
  tea_counter: "built in",
  iron_kettle: "built in",
  alcove: "built in",
  ikebana: "owes take",
  shoji: "use",
  garden_view: "backdrop",
  paper_lantern: "out of reach",
  bonsai: "owes take",
  bonsai_stand: "built in",
  water_basin: "owes use",
  water_spout: "owes use",
} satisfies Readonly<Record<keyof typeof MODELS, Answer>>;
