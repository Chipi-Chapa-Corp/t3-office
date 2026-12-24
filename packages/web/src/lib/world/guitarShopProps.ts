import { CORNER_STANDS, GUITARS_ON, HOOK, type HungGuitar, PLINTH, SLATS, STAND_FOOT, WINDOW_STANDS } from "../guitar/rack.ts";
import { Carver } from "./carver.ts";
import { along, any, BRASS, counter, CREAM, IRON, OAK, PAINTED, plinths, SIDES, STEEL, stool, UP, WALNUT } from "./shopJoinery.ts";

const CLOTH = 0x8d7f6a;
const TOLEX = [0x2f2b2d, 0x5a4636, 0x36424a] as const;
const HANDLE = 0x1b191b;
const PACKETS = [0xc8443c, 0x3f7f8c, 0xe0b04a, 0x5a7f4c, 0x7a5a8c] as const;

function slats(a: Carver): void {
  a.box([1.3, 0.04, 2.1], [0, 0.18, 1.05], WALNUT);
  for (let i = 0; i < 10; i += 1) a.box([1.3, 0.02, 0.185], [0, 0.15, 0.13 + i * 0.205], OAK, 0.004);
}

function hooks(a: Carver, goods: readonly HungGuitar[], height: (good: HungGuitar) => number): void {
  for (const good of goods) {
    const [x, z] = [good.at[0], height(good)];
    a.box([0.07, 0.016, 0.07], [x, -SLATS - 0.008, z + 0.02], WALNUT, 0.004);
    for (const side of SIDES) a.tube([[x + side * 0.012, -SLATS - 0.012, z + 0.012], [x + side * 0.03, -SLATS - 0.05, z + 0.01], [x + side * 0.029, -SLATS - 0.12, z + 0.016]], 0.006, HANDLE, 5);
  }
}

function amplifier(a: Carver, x: number, y: number, w: number, h: number, color: number, z = 0): void {
  a.at([x, y, z], [0, 0, 0], () => a.good("amplifier", () => {
    a.box([w, 0.24, h], [0, 0, h / 2 + 0.012], color, 0.014);
    a.box([w - 0.05, 0.012, h * 0.66], [0, -0.121, h * 0.38], CLOTH, 0.004);
    a.box([w - 0.05, 0.014, h * 0.14], [0, -0.121, h * 0.84], BRASS, 0.003);
    along(5, w * 0.62, (dx) => a.cylinder(0.011, 0.014, [dx, -0.128, h * 0.84], HANDLE, 0, 8, { turn: [UP, 0, 0] }));
    a.ball(0.007, [w * 0.4, -0.13, h * 0.84], 0xff6a4a, 1, { glow: true });
    a.tube([[-w * 0.18, 0, h + 0.01], [-w * 0.14, 0, h + 0.04], [w * 0.14, 0, h + 0.04], [w * 0.18, 0, h + 0.01]], 0.01, HANDLE, 5);
  }));
}

function floorStand(a: Carver, x: number, y: number, z = 0): void {
  a.tube([[x, y + 0.12, z + 0.02], [x, y + 0.05, z + 0.3], [x, y + 0.06, z + 0.62]], 0.011, IRON, 6);
  for (const side of SIDES) {
    a.tube([[x, y + 0.08, z + 0.17], [x + side * 0.17, y - 0.08, z + 0.012]], 0.01, IRON, 5);
    a.tube([[x, y + 0.05, z + 0.16], [x + side * 0.09, y + 0.04, z + 0.155], [x + side * 0.09, y - 0.1, z + 0.155], [x + side * 0.09, y - 0.105, z + 0.18]], 0.009, HANDLE, 5);
  }
}

function posters(a: Carver, y: number): void {
  for (const [x, z, ground, ink] of [[-0.36, 0.62, 0xc65a3c, 0xf1dcae], [0.32, 0.66, 0x33566a, 0xe0a44a]] as const) {
    a.box([0.38, 0.008, 0.52], [x, y, z], ground);
    a.cylinder(0.11, 0.006, [x, y - 0.003, z + 0.05], ink, 0, 18, { turn: [UP, 0, 0] });
    a.box([0.26, 0.012, 0.03], [x, y, z - 0.15], ink);
    a.box([0.18, 0.012, 0.02], [x, y, z - 0.2], ink);
  }
}

const wall = (seed: number, name: keyof typeof GUITARS_ON, hook: (good: HungGuitar) => number, below: (a: Carver) => void) => () => {
  const a = new Carver(seed, 0.12);
  slats(a);
  hooks(a, GUITARS_ON[name]!, hook);
  below(a);
  return a;
};

const isUpperRow = ({ at }: HungGuitar) => at[1] > 1.3;

export const GUITAR_SHOP_PROPS = {
  guitar_wall_acoustic: wall(701, "guitar_wall_acoustic", () => HOOK.high, (a) => {
    a.box([1.24, 0.34, 0.05], [0, -0.01, 0.62], OAK, 0.01);
    a.box([1.24, 0.32, 0.06], [0, 0, 0.05], WALNUT);
    for (const x of [-0.6, 0, 0.6]) a.box([0.04, 0.32, 0.6], [x, 0, 0.32], WALNUT);
    for (const x of [-0.3, 0.3]) for (const z of [0.18, 0.44]) a.good("suitcase", () => {
      a.box([0.52, 0.3, 0.22], [x, 0.01, z], any(a, [0x3a2f2c, 0x5a3f2d]), 0.03);
      for (const side of SIDES) a.box([0.03, 0.02, 0.05], [x + side * 0.15, -0.145, z], BRASS, 0.004);
    });
  }),
  guitar_wall_electric: wall(702, "guitar_wall_electric", () => HOOK.middle, (a) => {
    amplifier(a, -0.34, 0, 0.56, 0.5, TOLEX[0]);
    amplifier(a, 0.3, 0.01, 0.46, 0.4, TOLEX[1]);
    amplifier(a, 0.3, 0.01, 0.34, 0.28, TOLEX[2], 0.42);
  }),
  guitar_wall_low: wall(703, "guitar_wall_low", () => HOOK.high, (a) => {
    amplifier(a, 0, 0, 0.72, 0.72, TOLEX[0]);
    for (const side of SIDES) a.good("picture", () => a.box([0.2, 0.03, 0.3], [side * 0.52, 0.12, 0.45], side < 0 ? 0xd9c08a : 0x7a2f2c, 0.004));
  }),
  guitar_wall_small: wall(704, "guitar_wall_small", (good) => (isUpperRow(good) ? HOOK.high : HOOK.low), (a) => {
    a.box([1.24, 0.32, 0.86], [0, 0, 0.43], WALNUT, 0.01);
    for (const x of [-0.41, 0, 0.41]) {
      for (const z of [0.2, 0.46, 0.7]) {
        a.box([0.36, 0.02, 0.2], [x, -0.165, z], OAK, 0.006);
        a.ball(0.014, [x, -0.182, z], BRASS, 1);
      }
    }
    a.box([1.28, 0.36, 0.03], [0, -0.01, 0.875], OAK, 0.008);
    along(7, 1.1, (x) => a.good("strings", () => a.box([0.09, 0.05, 0.12], [x, 0.04, 0.95], any(a, PACKETS), 0.004)));
  }),
  guitar_bench: () => {
    const a = new Carver(705, 0.3);
    slats(a);
    posters(a, 0.13);
    a.box([1.26, 0.4, 0.06], [0, -0.01, 0.88], OAK, 0.01);
    for (const side of SIDES) for (const y of [-0.16, 0.12]) a.box([0.07, 0.07, 0.85], [side * 0.57, y, 0.425], WALNUT);
    a.box([1.1, 0.3, 0.04], [0, 0, 0.24], WALNUT);
    along(3, 0.96, (x, i) => a.good("box", () => a.box([0.26, 0.24, 0.16], [x, 0, 0.34], [0x6b7d86, 0x9a5a3c, 0x55684f][i]!, 0.012)));
    a.box([0.34, 0.26, 0.04], [-0.26, -0.02, 0.93], 0x39434a, 0.01);
    a.good("pencil_cup", () => {
      a.cylinder(0.05, 0.1, [0.36, 0.06, 0.91], CREAM, 0.004, 12);
      for (let i = 0; i < 5; i += 1) a.tube([[0.36 + (i - 2) * 0.014, 0.06, 0.95], [0.36 + (i - 2) * 0.03, 0.07, 1.09 + (i % 2) * 0.03]], 0.006, any(a, [0xb8322d, 0xe0b04a, STEEL]), 5);
    });
    along(8, 1.1, (x, i) => {
      a.good("tool", () => {
        a.box([0.022, 0.014, 0.16 + (i % 3) * 0.04], [x, 0.12, 1.62], i % 2 ? STEEL : 0xb06a35);
        a.box([0.034, 0.02, 0.09], [x, 0.12, 1.74 + (i % 3) * 0.02], i % 2 ? 0x8c3f38 : 0x2f5d58, 0.006);
      });
    });
    a.tube([[0.54, 0.1, 0.91], [0.5, 0.08, 1.2], [0.3, -0.02, 1.34]], 0.011, IRON, 6);
    a.lathe([[0.075, 0], [0.03, 0.09], [0, 0.095]], [0.28, -0.03, 1.27], 0x2f5d58, 12, { turn: [0.4, 0.4, 0] });
    a.ball(0.022, [0.275, -0.035, 1.275], 0xffe2a8, 1, { glow: true });
    return a;
  },
  guitar_counter: () => {
    const a = new Carver(706, 0.35);
    counter(a, 1.9);
    a.at([0.62, 0, 0.99], [0, 0, 0], () => {
      a.box([0.3, 0.26, 0.09], [0, 0.02, 0.045], IRON, 0.015);
      a.box([0.27, 0.025, 0.2], [0, 0.07, 0.2], IRON, 0.01, { turn: [-0.3, 0, 0] });
      a.box([0.23, 0.01, 0.15], [0, 0.052, 0.2], 0xbfe0c8, 0, { glow: true, turn: [-0.3, 0, 0] });
    });
    for (let row = 0; row < 2; row += 1) {
      a.box([0.8, 0.012, 0.012], [-0.36, 0.12, 1.24 + row * 0.2], STEEL);
      along(7, 0.76, (x, i) => a.good("strings", () => a.box([0.085, 0.012, 0.11], [x - 0.36, 0.105, 1.18 + row * 0.2], PACKETS[(i + row * 2) % PACKETS.length]!, 0.003)));
    }
    for (const x of [-0.76, 0.04]) a.box([0.016, 0.016, 0.5], [x, 0.12, 1.24], STEEL);
    a.cylinder(0.085, 0.03, [0.2, -0.14, 0.99], WALNUT, 0.006, 16);
    for (let i = 0; i < 14; i += 1) {
      const turn = i * 2.4;
      a.good("plectrum", () => a.box([0.022, 0.018, 0.003], [0.2 + Math.cos(turn) * 0.012 * Math.sqrt(i), -0.14 + Math.sin(turn) * 0.012 * Math.sqrt(i), 1.022 + (i % 3) * 0.002], any(a, PACKETS), 0, { turn: [0.1, 0.1, turn] }), [0.1, 0.1, turn]);
    }
    a.good("paper", () => a.box([0.2, 0.14, 0.004], [-0.3, -0.16, 0.994], CREAM));
    return a;
  },
  window_guitars: () => {
    const a = new Carver(707, 0.3);
    plinths(a, [PLINTH], WALNUT);
    for (const x of WINDOW_STANDS) floorStand(a, x, -0.02, PLINTH + 0.018);
    return a;
  },
  guitar_corner: () => {
    const a = new Carver(708, 0.3);
    a.box([1.5, 1.05, 0.012], [0, 0, 0.007], 0x7a2f2c);
    a.box([1.36, 0.91, 0.014], [0, 0, 0.007], 0xc79a5a);
    a.box([1.26, 0.81, 0.016], [0, 0, 0.007], 0x2f4a55);
    for (const x of [-0.38, 0, 0.38]) a.box([0.2, 0.2, 0.018], [x, 0, 0.007], 0xc65a3c, 0, { turn: [0, 0, UP / 2] });
    for (const [x, ahead] of CORNER_STANDS) floorStand(a, x, -ahead + 0.02);
    amplifier(a, 0.46, 0.26, 0.5, 0.46, TOLEX[1]);
    stool(a, 0.4, -0.3, 0x8c3f38);
    return a;
  },
  drum_kit: () => {
    const a = new Carver(709, 0.3);
    const [shell, skin] = [0x8f2b2a, 0xb9ad96];
    a.box([1.3, 0.95, 0.012], [0, 0.04, 0.007], 0x3b3438);
    a.cylinder(0.28, 0.32, [0, 0.16, 0.3], shell, 0.012, 20, { turn: [UP, 0, 0] });
    a.ring(0.272, 0.014, [0, -0.162, 0.3], STEEL, 20, 5, [UP, 0, 0]);
    a.cylinder(0.25, 0.01, [0, -0.162, 0.3], skin, 0, 20, { turn: [UP, 0, 0] });
    for (const [x, y, z, r, h] of [[-0.2, 0.05, 0.62, 0.15, 0.16], [0.18, 0.05, 0.62, 0.16, 0.18], [0.46, 0.18, 0.28, 0.2, 0.26], [-0.46, 0.14, 0.5, 0.17, 0.1]] as const) {
      a.cylinder(r, h, [x, y, z], shell, 0.008, 16);
      a.cylinder(r + 0.006, 0.014, [x, y, z + h - 0.008], STEEL, 0, 16);
      a.cylinder(r - 0.008, 0.008, [x, y, z + h + 0.004], skin, 0, 16);
      for (let i = 0; i < 3; i += 1) if (z < 0.6) a.tube([[x, y, z], [x + Math.cos(i * 2.1) * 0.2, y + Math.sin(i * 2.1) * 0.2, 0.01]], 0.009, STEEL, 5);
    }
    for (const [x, z] of [[-0.42, 0.9], [0.46, 0.96]] as const) {
      a.cylinder(0.012, z, [x, 0.22, 0], STEEL, 0, 5);
      a.lathe([[0.19, 0], [0.04, 0.03], [0, 0.04]], [x, 0.22, z], 0xa8833c, 18, { turn: [0.16, 0, 0] });
    }
    return a;
  },
} satisfies Readonly<Record<string, () => Carver>>;
