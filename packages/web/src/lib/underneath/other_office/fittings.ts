import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { DECK, LIFT } from "./shiftPlan.ts";

const [IRON, IRON_LIT, BRASS, RUST, ENAMEL] = [0x2c3037, 0x474d57, 0xa8833f, 0x74452c, 0xcfc8b4] as const;
const [WOOD, WOOD_DARK, PAPER, INK, CLOTH] = [0x6b4a30, 0x3d2a1d, 0xdcd2b8, 0x1d1b1a, 0x5d2529] as const;
const [LAMP, WHITE, COFFEE] = [0xffc36b, 0xffffff, 0x2b1609] as const;
const UP = Math.PI / 2;
const SIDES = [-1, 1] as const;
const PAINTED = { paint: true } as const;
const LIT = { glow: true } as const;
export const GATE = { wide: 6.08, high: 2.5 } as const;
export const CLOCK_RADIUS = 0.55;
export const FLAP = { wide: 0.34, high: 0.5 } as const;

function shoe(a: Carver, side: number): void {
  const sole: [number, number][] = [[-0.045, -0.15], [0.035, -0.15], [0.045, -0.06], [0.036, 0], [0.056, 0.09], [0.03, 0.165], [-0.02, 0.17], [-0.05, 0.1], [-0.036, 0]];
  a.at([side * 0.115, 0, 0.004], [0, 0, -side * 0.1], () => a.plate(sole.map(([x, y]) => [x * side, y]), 0.008, [0, 0, 0], WHITE, 0, PAINTED));
}

function typewriter(a: Carver): void {
  a.box([0.4, 0.34, 0.09], [0, 0, 0.05], INK, 0.025);
  a.box([0.36, 0.12, 0.09], [0, 0.09, 0.13], INK, 0.03);
  a.tube([[-0.25, 0.1, 0.2], [0.25, 0.1, 0.2]], 0.028, 0x3a3835, 10);
  for (const side of SIDES) a.cylinder(0.035, 0.03, [side * 0.25 - 0.015, 0.1, 0.2], BRASS, 0.004, 10, { turn: [0, UP, 0] });
  a.box([0.21, 0.003, 0.24], [0, 0.13, 0.31], PAPER, 0, { turn: [-0.22, 0, 0] });
  for (let row = 0; row < 4; row += 1) for (let key = 0; key < 10; key += 1) a.cylinder(0.0115, 0.02, [-0.15 + key * 0.033 + row * 0.008, -0.05 - row * 0.034, 0.1 - row * 0.008], ENAMEL, 0, 7);
}

export const FITTINGS = {
  gate: () => {
    const a = new Carver(4201, 0.3);
    const half = GATE.wide / 2;
    for (let x = -half + 0.16; x < half; x += 0.38) a.cylinder(0.022, GATE.high, [x, 0, 0], IRON_LIT, 0, 7);
    for (const z of [0.05, 0.9, 1.7, GATE.high - 0.05]) a.box([GATE.wide - 0.05, 0.05, 0.05], [0, 0, z], IRON, 0.008);
    a.box([GATE.wide - 0.05, 0.09, 0.12], [0, 0, 0.06], IRON, 0.02);
    a.ring(0.34, 0.03, [0, -0.02, 1.3], BRASS, 20, 6, [UP, 0, 0]);
    a.tube([[0, -0.03, 1.02], [0, -0.03, 1.58]], 0.022, BRASS, 6);
    a.tube([[-0.18, -0.03, 1.3], [0.18, -0.03, 1.3]], 0.022, BRASS, 6);
    return a;
  },
  gate_slot: () => {
    const a = new Carver(4202, 0.4);
    a.box([GATE.wide, 0.5, 0.55], [0, 0, 2.95], IRON, 0.04);
    a.cylinder(0.2, GATE.wide - 0.4, [-GATE.wide / 2 + 0.2, 0, 2.72], RUST, 0.02, 12, { turn: [0, UP, 0] });
    for (const side of SIDES) a.box([0.12, 0.26, 2.8], [side * (GATE.wide / 2 - 0.05), 0, 1.4], IRON, 0.02);
    return a;
  },
  lift_cage: () => {
    const a = new Carver(4203, 0.4);
    const [w, d] = [LIFT.wide / 2, LIFT.deep];
    a.box([LIFT.wide, d, 0.06], [0, d / 2, -0.03], IRON);
    a.box([LIFT.wide, 0.05, 2.3], [0, d, 1.15], WOOD_DARK);
    for (const side of SIDES) {
      a.box([0.05, d, 0.95], [side * w, d / 2, 0.475], WOOD_DARK);
      a.box([0.06, d, 0.06], [side * w, d / 2, 0.98], BRASS, 0.01);
      for (let y = 0.2; y < d; y += 0.3) a.cylinder(0.012, 1.25, [side * w, y, 1], BRASS, 0, 6);
      a.box([0.11, 0.11, 2.4], [side * w, 0, 1.2], IRON, 0.015);
    }
    a.box([LIFT.wide + 0.1, d, 0.1], [0, d / 2, 2.35], WOOD_DARK, 0.02);
    a.cylinder(0.16, 0.05, [0, d / 2, 2.26], LAMP, 0.01, 14, LIT);
    a.lathe([[0.3, 0], [0.3, 0.03], [0.27, 0.05]], [0, -0.04, 2.62], BRASS, 20, { turn: [UP, 0, 0], stretch: [1, 1, 1] });
    for (let i = 0; i < 7; i += 1) {
      const angle = Math.PI * (1 - i / 6);
      a.box([0.012, 0.012, 0.05], [Math.cos(angle) * 0.22, -0.1, 2.62 + Math.sin(angle) * 0.22], INK, 0, { turn: [0, UP - angle, 0] });
    }
    a.tube([[0, -0.11, 2.62], [0.2, -0.11, 2.66]], 0.01, CLOTH, 5);
    for (const x of [-0.05, 0.05]) a.tube([[x, d / 2, 2.4], [x, d / 2, 3.6]], 0.018, IRON, 6);
    return a;
  },
  prints: () => {
    const a = new Carver(4204, 0.05);
    a.lathe([[0.42, 0], [0.42, 0.004], [0.385, 0.006]], [0, 0, 0], BRASS, 26);
    a.cylinder(0.375, 0.002, [0, 0, 0.004], IRON, 0, 26);
    return a;
  },
  prints_glow: () => {
    const a = new Carver(4205, 0.05);
    for (const side of SIDES) shoe(a, side);
    return a;
  },
  urn: () => {
    const a = new Carver(4206, 0.3);
    a.box([1, 0.56, 0.04], [0, 0, 0.8], WOOD, 0.012);
    a.box([0.94, 0.5, 0.03], [0, 0, 0.24], WOOD, 0.01);
    for (const x of SIDES) for (const y of SIDES) {
      a.cylinder(0.018, 0.74, [x * 0.45, y * 0.23, 0.08], IRON_LIT, 0, 7);
      a.cylinder(0.05, 0.03, [x * 0.45 - 0.015, y * 0.23, 0.05], INK, 0.005, 10, { turn: [0, UP, 0] });
    }
    a.lathe([[0.17, 0], [0.19, 0.03], [0.17, 0.07], [0.185, 0.12], [0.2, 0.36], [0.17, 0.46], [0.07, 0.53], [0.03, 0.55], [0.045, 0.59], [0, 0.62]], [-0.22, 0.02, 0.82], BRASS, 18, { smooth: 60 });
    a.tube([[-0.22, -0.16, 0.95], [-0.22, -0.27, 0.95], [-0.22, -0.29, 0.92]], 0.018, BRASS, 7);
    a.box([0.09, 0.02, 0.02], [-0.22, -0.23, 0.985], CLOTH, 0.006);
    for (let i = 0; i < 4; i += 1) a.lathe([[0.03, 0], [0.066, 0.012]], [0.2, 0.08, 0.82 + i * 0.013], ENAMEL, 14, { isOpen: true });
    a.box([0.3, 0.004, 0.18], [0.24, -0.27, 0.68], PAPER, 0, { turn: [0.05, 0.03, 0] });
    a.write("ONE CUP", 0.05, [0.24, -0.276, 0.7], INK, [0.05, 0.03, 0], 0.004);
    a.write("EACH", 0.05, [0.24, -0.276, 0.63], INK, [0.05, 0.03, 0], 0.004);
    return a;
  },
  cup: () => {
    const a = new Carver(4207, 0.05);
    a.lathe([[0.026, 0], [0.04, 0.02], [0.045, 0.085]], [0, 0, 0], ENAMEL, 12, { smooth: 60, isOpen: true });
    a.cylinder(0.041, 0.004, [0, 0, 0.066], COFFEE, 0, 12);
    a.ring(0.024, 0.006, [0.054, 0, 0.045], ENAMEL, 9, 5, [UP, 0, 0]);
    return a;
  },
  saucer: () => {
    const a = new Carver(4208, 0.05);
    a.lathe([[0.03, 0], [0.075, 0.014], [0.07, 0.016], [0.03, 0.006]], [0, 0, 0], ENAMEL, 16);
    return a;
  },
  crank_post: () => {
    const a = new Carver(4209, 0.3);
    a.box([0.34, 0.4, 0.07], [0, 0, 0.035], IRON, 0.015);
    for (const side of SIDES) a.box([0.05, 0.34, 0.92], [side * 0.13, 0, 0.5], IRON_LIT, 0.015, { taper: 0.6 });
    a.cylinder(0.12, 0.2, [-0.1, 0, 0.88], RUST, 0.015, 14, { turn: [0, UP, 0] });
    for (let i = 0; i < 5; i += 1) a.ring(0.128, 0.012, [-0.07 + i * 0.035, 0, 0.88], 0x8d8a80, 14, 5, [0, UP, 0]);
    return a;
  },
  crank_arm: () => {
    const a = new Carver(4210, 0.2);
    a.cylinder(0.035, 0.12, [0, 0, 0], IRON, 0.006, 10, { turn: [0, UP, 0] });
    a.box([0.03, 0.045, 0.34], [0.1, 0, 0.15], IRON_LIT, 0.008);
    a.cylinder(0.024, 0.16, [0.1, 0, 0.3], WOOD, 0.008, 10, { turn: [0, UP, 0] });
    return a;
  },
  deck: () => {
    const a = new Carver(4211, 0.3);
    for (let i = 0; i < 9; i += 1) a.box([DECK.long / 9 - 0.012, DECK.wide, 0.05], [-DECK.long / 2 + (i + 0.5) * (DECK.long / 9), 0, -0.025], i % 3 === 1 ? WOOD_DARK : WOOD, 0.006);
    for (const y of SIDES) {
      a.box([DECK.long, 0.07, 0.1], [0, y * (DECK.wide / 2 - 0.05), -0.1], IRON, 0.01);
      for (const x of SIDES) a.tube([[x * 0.95, y * 1.05, 0], [x * 0.95, y * 1.05, 0.95]], 0.02, IRON_LIT, 7);
      a.tube([[-0.95, y * 1.05, 0.93], [0.95, y * 1.05, 0.93]], 0.022, BRASS, 7);
      for (const x of SIDES) a.tube([[x * 0.95, y * 1.05, 0.93], [x * 0.35, y * 0.3, 2.62]], 0.012, 0x8d8a80, 5);
    }
    a.cylinder(0.09, 0.8, [-0.4, 0, 2.66], IRON, 0.01, 10, { turn: [0, UP, 0] });
    return a;
  },
  cable: () => {
    const a = new Carver(4212, 0.05);
    for (const y of [-0.06, 0.06]) a.tube([[-0.5, y, 0], [0.5, y, 0]], 0.014, 0x8d8a80, 5);
    return a;
  },
  plank: () => {
    const a = new Carver(4213, 0.2);
    for (const y of [-0.34, 0, 0.34]) a.box([1, 0.32, 0.05], [0, y, -0.025], y === 0 ? WOOD : WOOD_DARK, 0.006);
    return a;
  },
  typing_table: () => {
    const a = new Carver(4214, 0.3);
    a.box([1.05, 0.56, 0.035], [0, 0, 0.985], WOOD, 0.01);
    for (const x of SIDES) for (const y of SIDES) a.box([0.05, 0.05, 0.97], [x * 0.48, y * 0.24, 0.485], WOOD_DARK, 0.008);
    a.box([0.96, 0.03, 0.12], [0, 0.24, 0.9], WOOD_DARK);
    a.at([0, 0, 1], [0, 0, 0], () => typewriter(a));
    return a;
  },
  typewriter: () => {
    const a = new Carver(4215, 0.2);
    typewriter(a);
    return a;
  },
  desk_lamp: () => {
    const a = new Carver(4216, 0.2);
    a.cylinder(0.1, 0.025, [0, 0, 0], BRASS, 0.008, 18);
    a.tube([[0, 0, 0.02], [0, 0.02, 0.24], [0, -0.03, 0.38], [0, -0.12, 0.42]], 0.011, BRASS, 7);
    a.lathe([[0.13, 0], [0.12, 0.05], [0.05, 0.11], [0.025, 0.13]], [0, -0.13, 0.33], 0x2d5a42, 18, { smooth: 60, isOpen: true });
    a.ball(0.045, [0, -0.13, 0.355], LAMP, 2, LIT);
    return a;
  },
  old_desk: () => {
    const a = new Carver(4219, 0.3);
    a.box([1.9, 0.95, 0.045], [0, 0, 0.737], WOOD, 0.012);
    a.box([1.5, 0.6, 0.004], [0, -0.05, 0.761], 0x2f4a3b);
    for (const x of SIDES) {
      a.box([0.46, 0.85, 0.7], [x * 0.68, 0, 0.36], WOOD_DARK, 0.012);
      for (let drawer = 0; drawer < 3; drawer += 1) {
        a.box([0.4, 0.02, 0.19], [x * 0.68, -0.43, 0.15 + drawer * 0.215], WOOD, 0.008);
        a.ball(0.016, [x * 0.68, -0.45, 0.15 + drawer * 0.215], BRASS, 1);
      }
    }
    a.box([0.95, 0.03, 0.55], [0, 0.4, 0.44], WOOD_DARK);
    a.box([0.2, 0.012, 0.1], [-0.68, -0.438, 0.655], ENAMEL, 0.006);
    a.write("385", 0.066, [-0.68, -0.446, 0.655], INK, [0, 0, 0], 0.007);
    for (let i = 0; i < 9; i += 1) a.box([0.21, 0.29, 0.006], [0.66 + a.random() * 0.03, 0.1 + a.random() * 0.03, 0.765 + i * 0.006], PAPER, 0, { turn: [0, 0, (a.random() - 0.5) * 0.3] });
    return a;
  },
  old_chair: () => {
    const a = new Carver(4244, 0.3);
    a.cylinder(0.235, 0.05, [0, 0, 0.425], WOOD, 0.015, 18);
    for (let i = 0; i < 4; i += 1) {
      const angle = Math.PI / 4 + (i * Math.PI) / 2;
      a.tube([[Math.cos(angle) * 0.18, Math.sin(angle) * 0.18, 0.43], [Math.cos(angle) * 0.24, Math.sin(angle) * 0.24, 0]], 0.02, WOOD_DARK, 7);
    }
    a.tube(Array.from({ length: 9 }, (_, i): Vec => [Math.cos((i / 8) * Math.PI) * 0.22, -0.08 - Math.sin((i / 8) * Math.PI) * 0.15, 0.62 + Math.sin((i / 8) * Math.PI) * 0.3]), 0.018, WOOD_DARK, 7);
    for (const x of [-0.12, 0, 0.12]) a.tube([[x, -0.17, 0.45], [x * 0.9, -0.215, 0.86]], 0.011, WOOD, 6);
    return a;
  },
  pendant: () => {
    const a = new Carver(4217, 0.2);
    a.tube([[0, 0, 0.12], [0, 0, 1.2]], 0.008, INK, 5);
    a.lathe([[0.2, 0], [0.17, 0.05], [0.05, 0.1], [0.02, 0.14]], [0, 0, 0], IRON, 16, { isOpen: true, smooth: 60 });
    a.ball(0.05, [0, 0, 0.02], WHITE, 2, PAINTED);
    return a;
  },
  staff_board: () => {
    const a = new Carver(4218, 0.2);
    a.box([2.1, 0.12, 0.74], [0, 0, 0], IRON, 0.02);
    a.box([2.16, 0.14, 0.05], [0, 0, 0.38], BRASS, 0.012);
    a.write("STAFF ON SHIFT", 0.125, [-0.2, -0.066, 0.03], ENAMEL, [0, 0, 0], 0.008);
    for (const x of SIDES) a.tube([[x * 0.9, 0, 0.38], [x * 0.9, 0, 1.1]], 0.014, IRON, 6);
    return a;
  },
  ...Object.fromEntries([1, 2, 3, 4, 5].map((count) => [`flap_${count}`, () => {
    const a = new Carver(4220 + count, 0.05);
    a.box([FLAP.wide, 0.03, FLAP.high], [0, 0, 0], INK, 0.012);
    a.write(String(count), 0.36, [0, -0.02, 0], count === 5 ? 0xff5b45 : ENAMEL, [0, 0, 0], 0.017, count === 5 ? LIT : {});
    a.box([FLAP.wide, 0.034, 0.006], [0, 0, 0], 0x000000);
    return a;
  }])) as Record<`flap_${1 | 2 | 3 | 4 | 5}`, () => Carver>,
  clock_face: () => {
    const a = new Carver(4230, 0.2);
    a.lathe([[CLOCK_RADIUS + 0.05, 0], [CLOCK_RADIUS + 0.05, 0.08], [CLOCK_RADIUS, 0.1], [CLOCK_RADIUS, 0.07], [0, 0.07]], [0, 0, 0], ENAMEL, 28, { turn: [UP, 0, 0] });
    a.ring(CLOCK_RADIUS + 0.03, 0.03, [0, -0.09, 0], IRON, 28, 6, [UP, 0, 0]);
    for (let i = 0; i < 16; i += 1) {
      const angle = (i / 16) * Math.PI * 2;
      const isBar = i % 4 === 0;
      a.box([isBar ? 0.04 : 0.018, 0.01, isBar ? 0.12 : 0.07], [Math.sin(angle) * (CLOCK_RADIUS - 0.09), -0.076, Math.cos(angle) * (CLOCK_RADIUS - 0.09)], INK, 0, { turn: [0, angle, 0] });
    }
    return a;
  },
  clock_hand: () => {
    const a = new Carver(4231, 0.05);
    a.box([0.022, 0.012, CLOCK_RADIUS * 0.95], [0, -0.092, CLOCK_RADIUS * 0.3], 0xa52b22, 0.003);
    a.cylinder(0.035, 0.02, [0, -0.085, 0], INK, 0.004, 12, { turn: [UP, 0, 0] });
    return a;
  },
  dust: () => {
    const a = new Carver(4240, 0);
    for (let i = 0; i < 26; i += 1) a.ball(0.006 + a.random() * 0.014, [(a.random() - 0.5) * 0.35, (a.random() - 0.5) * 0.35, a.random() * 1.1], 0x8b7358, 1);
    return a;
  },
  ticket: () => {
    const a = new Carver(4241, 0.05);
    a.box([0.17, 0.004, 0.09], [0, 0, 0], PAPER, 0.001);
    a.write("TICKET", 0.02, [0, -0.003, 0.018], CLOTH, [0, 0, 0], 0.0022);
    a.write("0000001", 0.022, [0, -0.003, -0.018], INK, [0, 0, 0], 0.0022);
    return a;
  },
  mop: () => {
    const a = new Carver(4242, 0.2);
    a.tube([[0, 0, 0.12], [0, 0.32, 1.45]], 0.014, WOOD, 7);
    for (let i = 0; i < 14; i += 1) {
      const angle = (i / 14) * Math.PI * 2;
      a.tube([[0, 0, 0.14], [Math.cos(angle) * 0.07, Math.sin(angle) * 0.07, 0.07], [Math.cos(angle) * 0.13, Math.sin(angle) * 0.13, 0.012]] satisfies Vec[], 0.012, 0xa9a290, 4);
    }
    return a;
  },
} satisfies Recipes;
