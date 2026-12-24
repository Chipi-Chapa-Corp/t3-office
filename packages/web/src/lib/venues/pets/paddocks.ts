import { Carver } from "../../world/carver.ts";
import { blend } from "../../world/sculptor.ts";
import { along, any, BLOOMS, BRASS, CREAM, IRON, LEAVES, OAK, SIDES, STEEL, TAU, UP, WALNUT } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";
import { CAGE, HURDLE, MEADOW, RUN, WHEEL } from "./sizes.ts";

const GRASS = [0x7fae52, 0x8fbc5c, 0x6f9f4a] as const;
const STRAW = [0xe2c27a, 0xf0d698, 0xcfa95c] as const;
const PICKETS = 0xfaf1e2;

function tufts(a: Carver, count: number, wide: number, deep: number, up: number): void {
  for (let i = 0; i < count; i += 1) {
    const [x, y] = [(a.random() - 0.5) * wide, (a.random() - 0.5) * deep];
    for (let blade = 0; blade < 3; blade += 1) a.leaf(0.05 + a.random() * 0.05, 0.012, [x, y, up], [UP - 0.4 + a.random() * 0.5, 0, a.random() * TAU], any(a, GRASS), 0x557f3c, 0);
    if (i % 5 === 0) a.ball(0.01, [x + 0.02, y, up + 0.06], any(a, BLOOMS), 1, { stretch: [1, 1, 0.6] });
  }
}

function pickets(a: Carver, long: number, high: number, up: number, count: number): void {
  along(count, long, (x) => a.box([0.05, 0.018, high], [x, 0, up + high / 2], PICKETS, 0.007));
  for (const share of [0.25, 0.75]) a.box([long, 0.014, 0.035], [0, 0.012, up + high * share], blend(PICKETS, OAK, 0.25), 0.004);
}

export const PADDOCKS = {
  meadow: () => {
    const a = new Carver(4501, 0.4);
    const [wide, deep] = [MEADOW.x1 - MEADOW.x0, MEADOW.z1 - MEADOW.z0];
    const { floor, wall, door } = MEADOW;
    const high = wall - floor;
    a.box([wide, deep, 0.1], [0, 0, floor - 0.06], OAK, 0.012);
    a.box([wide - 0.08, deep - 0.08, 0.02], [0, 0, floor - 0.01], GRASS[0]);
    for (const x of SIDES) for (const y of [-1, 0, 1]) a.box([0.09, 0.09, floor - 0.1], [x * (wide / 2 - 0.09), y * (deep / 2 - 0.12), (floor - 0.1) / 2], WALNUT, 0.012);
    a.box([wide - 0.2, deep - 0.3, 0.035], [0, 0, 0.16], WALNUT);
    for (const x of SIDES) a.at([x * (wide / 2 - 0.02), 0, 0], [0, 0, UP], () => pickets(a, deep, high, floor, 28));
    a.at([0, deep / 2 - 0.02, 0], [0, 0, 0], () => pickets(a, wide, high, floor, 9));
    const [from, to] = [-wide / 2, door.x - door.w / 2 - (MEADOW.x0 + MEADOW.x1) / 2];
    a.at([(from + to) / 2, -deep / 2 + 0.02, 0], [0, 0, 0], () => pickets(a, to - from, high, floor, 3));
    a.at([(to + door.w + wide / 2) / 2, -deep / 2 + 0.02, 0], [0, 0, 0], () => pickets(a, wide / 2 - to - door.w, high, floor, 3));
    tufts(a, 46, wide - 0.2, deep - 0.4, floor);
    return a;
  },
  meadow_ramp: () => {
    const a = new Carver(4502, 0.2);
    const { floor, ramp, door } = MEADOW;
    const [long, lean] = [Math.hypot(ramp, floor), Math.atan2(floor, ramp)];
    a.at([0, -ramp / 2, floor / 2], [lean, 0, 0], () => {
      a.box([door.w, long, 0.03], [0, 0, -0.02], OAK, 0.006);
      along(9, long, (y) => a.box([door.w - 0.04, 0.025, 0.018], [0, y, 0.002], WALNUT, 0.004));
    });
    return a;
  },
  meadow_gate: () => {
    const a = new Carver(4503, 0);
    const high = MEADOW.wall - MEADOW.floor;
    a.at([MEADOW.door.w / 2, 0, 0], [0, 0, 0], () => pickets(a, MEADOW.door.w - 0.02, high - 0.02, 0.01, 6));
    a.ball(0.018, [MEADOW.door.w - 0.05, -0.02, high * 0.75], BRASS, 1);
    return a;
  },
  hay_house: () => {
    const a = new Carver(4504, 0.2);
    for (const x of SIDES) a.box([0.02, 0.52, 0.2], [x * 0.2, 0, 0.1], WALNUT, 0.006);
    a.box([0.4, 0.02, 0.2], [0, 0.25, 0.1], WALNUT, 0.006);
    a.box([0.4, 0.02, 0.05], [0, -0.25, 0.185], WALNUT, 0.006);
    for (let i = 0; i < 64; i += 1) {
      const x = (a.random() - 0.5) * 0.36;
      const tilt = (a.random() - 0.5) * 0.7;
      a.tube([[x - 0.09, (a.random() - 0.5) * 0.5, 0.2 + a.random() * 0.05], [x + 0.09, (a.random() - 0.5) * 0.5 * tilt, 0.25 - Math.abs(x) * 0.3]], 0.0065, any(a, STRAW), 3);
    }
    a.ball(0.2, [0, 0, 0.2], STRAW[0], 2, { stretch: [1.05, 1.32, 0.3], rough: 0.12 });
    return a;
  },
  lawn: () => {
    const a = new Carver(4505, 0.1);
    a.box([1, 1.02, 0.03], [0, 0, 0.012], any(a, GRASS));
    tufts(a, 14, 0.94, 0.94, 0.026);
    return a;
  },
  fence: () => {
    const a = new Carver(4506, 0.2);
    pickets(a, 1, RUN.fence, 0, 9);
    a.box([0.07, 0.07, RUN.fence + 0.06], [-0.5, 0, (RUN.fence + 0.06) / 2], PICKETS, 0.012);
    a.ball(0.042, [-0.5, 0, RUN.fence + 0.08], 0xd9784e, 1);
    return a;
  },
  hurdle: () => {
    const a = new Carver(4507, 0.1);
    for (const y of SIDES) {
      a.box([0.06, 0.06, 0.58], [0, (y * HURDLE) / 2, 0.29], 0xffffff, 0.01, { paint: true });
      a.box([0.24, 0.07, 0.03], [0, (y * HURDLE) / 2, 0.035], CREAM, 0.008);
      a.ball(0.035, [0, (y * HURDLE) / 2, 0.6], CREAM, 1);
    }
    return a;
  },
  bar: () => {
    const a = new Carver(4508, 0);
    for (let i = 0; i < 5; i += 1) a.cylinder(0.014, HURDLE / 5, [0, (i / 5 - 0.5) * HURDLE + HURDLE / 5, 0], i % 2 ? 0xffffff : CREAM, 0, 8, { turn: [UP, 0, 0], paint: i % 2 === 1 });
    return a;
  },
  tunnel: () => {
    const a = new Carver(4509, 0.2);
    a.lathe([[0.2, 0], [0.2, 0.9], [0.165, 0.9], [0.165, 0]], [0, 0.45, 0.17], WALNUT, 14, { turn: [UP, 0, 0], isOpen: true, smooth: 40 });
    for (const y of SIDES) a.ring(0.183, 0.021, [0, y * 0.45, 0.17], 0xd9b98a, 16, 5, [UP, 0, 0]);
    for (let i = 0; i < 8; i += 1) a.ball(0.045, [(a.random() - 0.5) * 0.16, (a.random() - 0.5) * 0.8, 0.355], any(a, LEAVES), 1, { stretch: [1.2, 1, 0.45], rough: 0.2 });
    return a;
  },
  start_bell: () => {
    const a = new Carver(4510, 0.1);
    a.box([0.09, 0.09, 1.05], [0, 0, 0.525], OAK, 0.012);
    a.box([0.09, 0.3, 0.06], [0, -0.1, 1.05], OAK, 0.012);
    a.good("bell", () => {
      a.lathe([[0.078, 0], [0.066, 0.02], [0.05, 0.075], [0.03, 0.105], [0, 0.112]], [0, -0.19, 0.89], BRASS, 14, { smooth: 60 });
      a.ball(0.016, [0, -0.19, 0.885], IRON, 1);
    });
    return a;
  },
  cage: () => {
    const a = new Carver(4511, 0.2);
    const { w, d, h, top } = CAGE;
    a.box([w + 0.1, d + 0.1, 0.05], [0, 0, top - 0.055], OAK, 0.012);
    for (const x of SIDES) for (const y of SIDES) a.box([0.06, 0.06, top - 0.08], [x * (w / 2 - 0.02), y * (d / 2 - 0.02), (top - 0.08) / 2], WALNUT, 0.01);
    a.box([w + 0.02, d + 0.02, 0.09], [0, 0, top + 0.015], 0xd9784e, 0.02);
    a.box([w - 0.03, d - 0.03, 0.03], [0, 0, top + 0.05], STRAW[1]);
    for (let i = 0; i < 26; i += 1) a.box([0.03, 0.012, 0.006], [(a.random() - 0.5) * (w - 0.08), (a.random() - 0.5) * (d - 0.08), top + 0.068], any(a, STRAW), 0, { turn: [0, 0, a.random() * 3] });
    for (const up of [0.3, h]) a.tube([[-w / 2, -d / 2, top + up], [w / 2, -d / 2, top + up], [w / 2, d / 2, top + up], [-w / 2, d / 2, top + up]], 0.006, STEEL, 4, { isClosed: true });
    for (const y of SIDES) along(18, w, (x) => a.cylinder(0.0032, h - 0.05, [x, (y * d) / 2, top + 0.05], STEEL, 0, 4));
    for (const x of SIDES) along(11, d, (y) => a.cylinder(0.0032, h - 0.05, [(x * w) / 2, y, top + 0.05], STEEL, 0, 4));
    along(11, d, (y) => a.tube([[-w / 2, y, top + h], [w / 2, y, top + h]], 0.0032, STEEL, 4));
    a.lathe([[0.1, 0], [0.095, 0.05], [0.06, 0.09], [0, 0.1]], [-0.24, 0.1, top + 0.06], 0x7fa88c, 12, { smooth: 60 });
    a.ball(0.034, [-0.24, 0.02, top + 0.09], IRON, 1, { stretch: [1, 0.5, 1] });
    a.cylinder(0.012, 0.13, [WHEEL.x, d / 2, top + WHEEL.up], IRON, 0, 6, { turn: [UP, 0, 0] });
    return a;
  },
  wheel: () => {
    const a = new Carver(4512, 0);
    for (const y of [-0.05, 0.05]) a.ring(WHEEL.radius, 0.007, [0, y, 0], 0xf0c04c, 20, 5, [UP, 0, 0]);
    for (let i = 0; i < 20; i += 1) {
      const turn = (i / 20) * TAU;
      a.box([0.008, 0.1, 0.004], [Math.cos(turn) * WHEEL.radius, 0, Math.sin(turn) * WHEEL.radius], 0xf0c04c, 0, { turn: [0, UP - turn, 0] });
    }
    for (let i = 0; i < 4; i += 1) a.tube([[0, 0.055, 0], [Math.cos(i * UP) * WHEEL.radius, 0.055, Math.sin(i * UP) * WHEEL.radius]], 0.0055, 0xf0c04c, 4);
    return a;
  },
  tally_board: () => {
    const a = new Carver(4513, 0);
    a.box([0.95, 0.03, 0.62], [0, -0.015, 0], OAK, 0.01);
    a.box([0.87, 0.01, 0.54], [0, -0.03, 0], 0x2f3d3a);
    a.write("HOUDINI IS OUT", 0.062, [0, -0.04, 0.205], CREAM, [0, 0, 0], 0.0042);
    a.write("AGAIN", 0.062, [0, -0.04, 0.115], 0xf0c04c, [0, 0, 0], 0.0042);
    return a;
  },
  tally: () => {
    const a = new Carver(4514, 0);
    a.tube([[-0.002, 0, -0.03], [0.004, 0, 0.032]], 0.0042, CREAM, 4);
    return a;
  },
  crumbs: () => {
    const a = new Carver(4515, 0);
    for (let i = 0; i < 17; i += 1) {
      const [turn, far] = [a.random() * TAU, 0.08 + a.random() * 0.34];
      a.ball(0.0095, [Math.sin(turn) * far, Math.cos(turn) * far, 0.005], any(a, [0x3a332c, 0xe6d3a0, 0xc99a5a]), 1, { stretch: [0.6, 1.2, 0.5], turn: [0, 0, a.random() * 3] });
    }
    return a;
  },
  cushion: () => {
    const a = new Carver(4516, 0.1);
    a.good("cushion", () => a.box([0.46, 0.46, 0.12], [0, 0, 0.06], 0xffffff, 0.055, { paint: true }));
    a.ball(0.014, [0, 0, 0.12], CREAM, 1);
    return a;
  },
} satisfies Recipes;
