import { Carver } from "./carver.ts";
import { BRASS, CREAM, disc, IRON, LIT, SIDES, STEEL, UP, WALNUT, WHITE } from "./shopJoinery.ts";

const TARDIS_BLUE = 0x103568;
const TARDIS_DARK = 0x0b254a;
const SWAMP_WOOD = 0x6f553b;
const SWAMP_ROOF = 0x4e3c29;
const SHREK_GREEN = 0x6aa336;
const STEEL_BODY = 0xc5cdd6;
const STEEL_DARK = 0x79838f;
const FLUX_CYAN = 0x4df4ff;
const FLUX_GOLD = 0xffdd57;
const NEON_PINK = 0xff5fa2;
const CRIMSON = 0xd92626;
const GOLD = 0xf4c430;
const FIRE_ORANGE = 0xff7b24;
const MATRIX_RED = 0xe82a2a;
const MATRIX_BLUE = 0x267dff;
const CRYSTAL_BLUE = 0x5ce1ff;
const DOGE_GOLD = 0xe5b75a;
const STONKS_GREEN = 0x2fd668;
const AMOGUS_RED = 0xd62e2e;
const SOUL_TEAL = 0x3ef2e6;
const RUNE_ORANGE = 0xff6e1f;
const BRICK_RED = 0x9e4232;
const PINE_GREEN = 0x29593a;
const HAT_BROWN = 0x563924;

export const TOWN_EASTER_EGG_PROPS = {
  delorean: () => {
    const a = new Carver(881, 0);
    a.box([1.84, 4.18, 0.36], [0, 0, 0.38], STEEL_BODY, 0.04);
    a.box([1.74, 1.56, 0.24], [0, 1.32, 0.56], STEEL_BODY, 0.03, { turn: [-0.14, 0, 0] });
    a.box([1.68, 1.48, 0.44], [0, -0.1, 0.86], STEEL_BODY, 0.05, { taper: 0.82 });
    a.box([1.46, 0.84, 0.36], [0, 0.5, 0.82], 0x232a36, 0.02, { turn: [-0.46, 0, 0], glass: true });
    for (let i = 0; i < 6; i += 1) a.box([1.32, 0.14, 0.04], [0, -0.92 - i * 0.19, 0.9 - i * 0.055], IRON, 0.008, { turn: [0.22, 0, 0] });
    a.box([1.88, 0.26, 0.24], [0, 2.02, 0.36], IRON, 0.03);
    a.box([1.88, 0.22, 0.28], [0, -2.02, 0.38], IRON, 0.03);
    for (const side of SIDES) {
      a.box([0.32, 0.08, 0.12], [side * 0.62, 2.13, 0.44], 0xfff3c4, 0.01, LIT);
      a.box([0.44, 0.08, 0.14], [side * 0.56, -2.13, 0.48], 0xff3b2f, 0.01, LIT);
      a.box([0.08, 2.9, 0.08], [side * 0.94, -0.15, 0.5], FLUX_CYAN, 0.01, LIT);
      a.box([0.28, 0.36, 0.34], [side * 0.46, -1.96, 0.72], STEEL_DARK, 0.03);
      a.cylinder(0.11, 0.14, [side * 0.46, -2.12, 0.72], FLUX_CYAN, 0.01, 10, { turn: [UP, 0, 0], glow: true });
      for (const y of [-1.26, 1.24]) {
        a.cylinder(0.32, 0.22, [side * 0.86, y, 0.32], IRON, 0.03, 12, { turn: [0, UP, 0] });
        a.cylinder(0.18, 0.24, [side * 0.86, y, 0.32], STEEL_DARK, 0.01, 10, { turn: [0, UP, 0] });
      }
    }
    a.at([-0.92, -0.05, 1.06], [0, -0.78, 0], () => {
      a.box([0.92, 1.18, 0.07], [-0.46, 0, 0], STEEL_BODY, 0.02);
      a.box([0.62, 0.92, 0.04], [-0.52, 0, 0.03], 0x222c3a, 0.01, { glass: true });
    });
    a.box([0.24, 0.08, 0.32], [0, -0.42, 0.82], IRON, 0.01);
    a.tube([[-0.07, -0.37, 0.92], [0, -0.37, 0.82], [0.07, -0.37, 0.92]], 0.014, FLUX_GOLD, 5, LIT);
    a.tube([[0, -0.37, 0.82], [0, -0.37, 0.7]], 0.014, FLUX_GOLD, 5, LIT);
    a.box([0.44, 0.03, 0.16], [0, -2.15, 0.36], WHITE, 0.005);
    a.write("OUTATIME", 0.065, [0, -2.17, 0.36], 0xd9581e, [0, 0, Math.PI], 0.007);
    return a;
  },
  tardis: () => {
    const a = new Carver(882, 0);
    a.box([1.22, 1.22, 0.12], [0, 0, 0.06], TARDIS_DARK, 0.02);
    a.box([1.06, 1.06, 2.26], [0, 0, 1.24], TARDIS_BLUE, 0.02);
    for (const x of SIDES) for (const y of SIDES) a.box([0.14, 0.14, 2.38], [x * 0.52, y * 0.52, 1.3], TARDIS_DARK, 0.015);
    for (let side = 0; side < 4; side += 1) {
      a.at([0, 0, 0], [0, 0, (side * Math.PI) / 2], () => {
        a.box([0.96, 0.06, 0.18], [0, -0.56, 2.38], IRON);
        if (side % 2 === 0) a.write("POLICE", 0.08, [0, -0.6, 2.38], WHITE, [0, 0, 0], 0.008, LIT);
        for (const px of [-0.23, 0.23]) {
          a.box([0.34, 0.04, 0.42], [px, -0.535, 1.94], 0xeaf6ff, 0, LIT);
          for (const pz of [0.5, 0.98, 1.44]) a.box([0.32, 0.03, 0.36], [px, -0.53, pz], TARDIS_DARK);
        }
      });
    }
    a.box([0.24, 0.04, 0.3], [-0.23, -0.545, 1.44], WHITE, 0.005);
    a.cylinder(0.055, 0.03, [0.23, -0.555, 1.44], WHITE, 0, 10, { turn: [UP, 0, 0] });
    a.box([1.14, 1.14, 0.12], [0, 0, 2.52], TARDIS_BLUE, 0.02);
    a.box([0.84, 0.84, 0.14], [0, 0, 2.65], TARDIS_BLUE, 0.02, { taper: 0.72 });
    a.cylinder(0.085, 0.22, [0, 0, 2.72], 0xdff6ff, 0.01, 10, LIT);
    a.cylinder(0.11, 0.04, [0, 0, 2.94], TARDIS_DARK, 0.008, 10);
    return a;
  },
  shrek_outhouse: () => {
    const a = new Carver(883, 0);
    a.box([1.26, 1.26, 0.1], [0, 0, 0.05], SWAMP_ROOF, 0.015);
    a.box([1.12, 1.12, 2.15], [0, 0, 1.16], SWAMP_WOOD, 0.02, { turn: [0, 0.04, 0.03] });
    a.box([0.86, 0.08, 1.88], [0, -0.56, 1.04], 0x7c6043, 0.015, { turn: [0, 0.03, 0.02] });
    a.cylinder(0.16, 0.04, [0.02, -0.61, 1.56], 0x1c140e, 0, 12, { turn: [UP, 0, 0] });
    a.cylinder(0.13, 0.05, [0.08, -0.615, 1.58], 0x7c6043, 0, 12, { turn: [UP, 0, 0] });
    a.box([1.48, 1.46, 0.14], [0, 0.02, 2.3], SWAMP_ROOF, 0.02, { turn: [0.16, 0.04, 0.03] });
    a.cylinder(0.045, 1.15, [0.95, -0.45, 0], SWAMP_ROOF, 0.008, 7);
    a.box([0.74, 0.05, 0.42], [0.95, -0.45, 1.02], 0x9c7b54, 0.01, { turn: [0, -0.06, -0.18] });
    a.write("OGRE", 0.13, [0.95, -0.485, 1.02], SHREK_GREEN, [0, -0.06, -0.18], 0.012);
    return a;
  },
  monolith_2001: () => {
    const a = new Carver(884, 0);
    a.box([1.16, 0.29, 2.61], [0, 0, 1.305], 0x0b0c10, 0.006);
    return a;
  },
  dark_souls_bonfire: () => {
    const a = new Carver(885, 0);
    disc(a, 0.56, 0.06, [0, 0, 0], 0x3b3532, 12, 0.015);
    for (let i = 0; i < 8; i += 1) {
      const ang = (i / 8) * Math.PI * 2;
      a.ball(0.14, [Math.cos(ang) * 0.48, Math.sin(ang) * 0.48, 0.09], i % 2 ? 0x57524c : 0x45413c, 1, { stretch: [1.1, 0.9, 0.7] });
    }
    for (const [x, y, z, r, c] of [[0, 0, 0.14, 0.22, FIRE_ORANGE], [0.12, -0.08, 0.18, 0.12, GOLD], [-0.1, 0.1, 0.2, 0.1, 0xff4518]] as const) {
      a.ball(r, [x, y, z], c, 1, LIT);
    }
    a.at([0.04, 0, 0.14], [0.18, -0.14, 0.2], () => {
      a.tube([[0, 0, 0], [0.04, 0.02, 0.32], [-0.04, -0.02, 0.64], [0.02, 0.01, 0.96], [0, 0, 1.18]], 0.024, STEEL_DARK, 6);
      a.box([0.34, 0.05, 0.05], [0, 0, 1.06], IRON, 0.01);
      a.cylinder(0.022, 0.24, [0, 0, 1.08], 0x5b3b24, 0.005, 7);
      a.ball(0.045, [0, 0, 1.34], BRASS, 1);
    });
    return a;
  },
  companion_cube: () => {
    const a = new Carver(886, 0);
    a.box([0.66, 0.66, 0.66], [0, 0, 0.33], 0x5b6069, 0.04);
    for (const x of SIDES) for (const y of SIDES) for (const z of SIDES) a.box([0.22, 0.22, 0.22], [x * 0.24, y * 0.24, 0.33 + z * 0.24], 0xd9dde2);
    for (let side = 0; side < 4; side += 1) {
      a.at([0, 0, 0.33], [0, 0, (side * Math.PI) / 2], () => {
        a.cylinder(0.14, 0.03, [0, -0.34, 0], WHITE, 0, 10, { turn: [UP, 0, 0] });
        a.ball(0.055, [-0.036, -0.355, 0.02], NEON_PINK, 1, LIT);
        a.ball(0.055, [0.036, -0.355, 0.02], NEON_PINK, 1, LIT);
        a.box([0.09, 0.03, 0.09], [0, -0.352, -0.015], NEON_PINK, 0, { turn: [0, Math.PI / 4, 0], glow: true });
      });
    }
    a.cylinder(0.14, 0.03, [0, 0, 0.65], WHITE, 0.006, 12);
    a.ball(0.06, [0, 0, 0.675], NEON_PINK, 1, LIT);
    return a;
  },
  red_balloon_grate: () => {
    const a = new Carver(887, 0);
    a.box([0.74, 0.44, 0.05], [0, 0, 0.025], IRON, 0.01);
    for (let i = -3; i <= 3; i += 1) a.box([0.04, 0.36, 0.06], [i * 0.095, 0, 0.03], 0x16181e);
    for (const x of [-0.09, 0.09]) a.ball(0.022, [x, 0.02, 0.04], 0xffe066, 1, LIT);
    a.tube([[0, 0, 0.04], [0.05, -0.04, 0.55], [-0.03, 0.03, 1.05], [0, 0, 1.48]], 0.007, WHITE, 4);
    a.ball(0.22, [0, 0, 1.72], CRIMSON, 2, { stretch: [0.92, 0.92, 1.16] });
    a.cylinder(0.025, 0.03, [0, 0, 1.48], CRIMSON, 0, 6);
    return a;
  },
  forrest_gump_case: () => {
    const a = new Carver(888, 0);
    a.box([0.62, 0.24, 0.44], [0, 0, 0.22], 0x7b4c2d, 0.03);
    for (const x of [-0.22, 0.22]) a.box([0.05, 0.26, 0.45], [x, 0, 0.22], 0x52311b, 0.008);
    for (const x of [-0.14, 0.14]) a.box([0.045, 0.04, 0.045], [x, -0.125, 0.42], BRASS, 0.005);
    a.tube([[-0.08, 0, 0.44], [-0.08, 0, 0.51], [0.08, 0, 0.51], [0.08, 0, 0.44]], 0.015, 0x452815, 5);
    a.box([0.28, 0.22, 0.08], [0.08, 0, 0.48], CREAM, 0.01, { turn: [0, 0, 0.22] });
    a.box([0.29, 0.035, 0.086], [0.08, 0, 0.48], CRIMSON, 0, { turn: [0, 0, 0.22] });
    a.box([0.035, 0.23, 0.086], [0.08, 0, 0.48], CRIMSON, 0, { turn: [0, 0, 0.22] });
    return a;
  },
  sad_keanu_snack: () => {
    const a = new Carver(889, 0);
    a.box([0.34, 0.24, 0.03], [0, 0, 0.015], 0xd9c29c, 0.005);
    a.box([0.16, 0.1, 0.07], [-0.04, 0, 0.06], 0xe2b26e, 0.018);
    a.box([0.15, 0.09, 0.02], [-0.04, 0, 0.06], 0x4da844);
    a.cylinder(0.042, 0.12, [0.1, 0.03, 0.03], WHITE, 0.005, 8);
    a.cylinder(0.046, 0.02, [0.1, 0.03, 0.15], IRON, 0.004, 8);
    return a;
  },
  change_my_mind_desk: () => {
    const a = new Carver(890, 0);
    a.box([1.36, 0.68, 0.05], [0, 0, 0.74], 0xe4dfd3, 0.012);
    for (const x of [-0.6, 0.6]) for (const y of [-0.26, 0.26]) a.cylinder(0.02, 0.73, [x, y, 0], STEEL_DARK, 0, 6);
    a.box([1.32, 0.03, 0.56], [0, -0.34, 0.46], WHITE);
    a.write("CHANGE MY", 0.1, [0, -0.365, 0.57], IRON, [0, 0, 0], 0.009);
    a.write("MIND", 0.115, [0, -0.365, 0.37], IRON, [0, 0, 0], 0.01);
    a.cylinder(0.048, 0.12, [0.34, -0.08, 0.765], CRIMSON, 0, 8);
    a.cylinder(0.04, 0.02, [0.34, -0.08, 0.875], 0x3a2416, 0, 8);
    return a;
  },
  twin_peaks_sign: () => {
    const a = new Carver(897, 0);
    for (const s of SIDES) a.cylinder(0.055, 2.2, [s * 0.68, 0, 0], SWAMP_ROOF, 0, 6);
    a.box([1.72, 0.1, 0.96], [0, 0, 1.62], 0x6b472c);
    a.box([1.56, 0.12, 0.16], [0, 0, 2.16], PINE_GREEN);
    a.box([1.1, 0.12, 0.14], [0, 0, 2.28], PINE_GREEN);
    a.write("TWIN PEAKS", 0.13, [0, -0.07, 1.72], 0x76f0a5, [0, 0, 0], 0.011, LIT);
    a.write("51201", 0.09, [0, -0.07, 1.38], CREAM, [0, 0, 0], 0.008);
    return a;
  },
  platform_934: () => {
    const a = new Carver(898, 0);
    a.box([1.28, 0.66, 2.52], [0, 0.24, 1.26], BRICK_RED, 0.02);
    a.box([1.34, 0.72, 0.14], [0, 0.24, 2.52], 0x7c756c, 0.015);
    a.box([0.74, 0.05, 0.34], [0, -0.11, 2.02], WHITE, 0.01);
    a.write("9 3/4", 0.14, [0, -0.145, 2.02], IRON, [0, 0, 0], 0.013);
    a.box([0.66, 0.72, 0.06], [0, -0.44, 0.26], STEEL_DARK, 0.01);
    for (const s of SIDES) {
      a.cylinder(0.08, 0.04, [s * 0.28, -0.68, 0.08], IRON, 0.008, 8, { turn: [0, UP, 0] });
      a.cylinder(0.02, 0.78, [s * 0.3, -0.78, 0.26], STEEL, 0, 6);
    }
    a.cylinder(0.022, 0.64, [0, -0.78, 1.02], CRIMSON, 0.004, 6, { turn: [0, UP, 0] });
    a.box([0.52, 0.44, 0.32], [0, -0.34, 0.45], 0x6e3a20, 0.02);
    a.box([0.46, 0.34, 0.24], [0, -0.26, 0.73], 0x942727, 0.02);
    a.cylinder(0.16, 0.34, [0.06, -0.28, 0.85], BRASS, 0.008, 10);
    a.ball(0.08, [0.06, -0.28, 1.0], WHITE, 1);
    a.ball(0.055, [0.06, -0.28, 1.09], WHITE, 1);
    return a;
  },
  deadlock_urn: () => {
    const a = new Carver(899, 0);
    disc(a, 0.54, 0.16, [0, 0, 0], 0x2b313a, 10, 0.02);
    disc(a, 0.44, 0.1, [0, 0, 0.16], 0x3b4450, 10, 0.015);
    a.cylinder(0.32, 0.56, [0, 0, 0.26], 0x252c36, 0.015, 8);
    disc(a, 0.38, 0.06, [0, 0, 0.82], BRASS, 10, 0.01);
    a.lathe([[0.12, 0], [0.22, 0.18], [0.24, 0.36], [0.16, 0.5], [0.2, 0.58], [0.13, 0.58]], [0, 0, 0.88], GOLD, 12);
    for (const s of SIDES) a.tube([[s * 0.2, 0, 1.06], [s * 0.33, 0, 1.2], [s * 0.22, 0, 1.38]], 0.024, BRASS, 6);
    a.ball(0.15, [0, 0, 1.54], SOUL_TEAL, 2, LIT);
    a.ring(0.28, 0.02, [0, 0, 1.52], SOUL_TEAL, 14, 5, [0.4, 0.3, 0]);
    a.write("URN", 0.085, [0, -0.34, 0.54], SOUL_TEAL, [0, 0, 0], 0.008, LIT);
    return a;
  },
  valheim_portal: () => {
    const a = new Carver(900, 0);
    a.box([2.24, 0.54, 0.24], [0, 0, 0.12], 0x4b4a46, 0.03);
    a.ring(1.06, 0.16, [0, 0, 1.36], SWAMP_WOOD, 14, 6, [UP, 0, 0]);
    a.ring(0.92, 0.055, [0, -0.1, 1.36], RUNE_ORANGE, 14, 4, [UP, 0, 0]);
    for (let i = 0; i < 6; i += 1) {
      const ang = (i / 6) * Math.PI * 2;
      a.ball(0.055, [Math.cos(ang) * 1.05, -0.16, 1.36 + Math.sin(ang) * 1.05], RUNE_ORANGE, 1, LIT);
    }
    return a;
  },
  valheim_runestone: () => {
    const a = new Carver(901, 0);
    a.box([0.84, 0.36, 1.92], [0, 0, 0.96], 0x585c5a, 0.06, { taper: 0.68 });
    a.box([0.52, 0.4, 0.18], [0, 0, 1.94], 0x464a48, 0.04, { taper: 0.4 });
    a.tube([[0, -0.18, 0.56], [0, -0.16, 1.52]], 0.02, RUNE_ORANGE, 5, LIT);
    a.tube([[-0.18, -0.17, 1.24], [0.18, -0.17, 0.92]], 0.018, RUNE_ORANGE, 5, LIT);
    a.tube([[0.18, -0.17, 1.24], [-0.18, -0.17, 0.92]], 0.018, RUNE_ORANGE, 5, LIT);
    a.ring(0.14, 0.018, [0, -0.17, 1.36], RUNE_ORANGE, 10, 4, [UP, 0, 0]);
    return a;
  },
} satisfies Readonly<Record<string, () => Carver>>;

export const SHOP_EASTER_EGG_PROPS = {
  matrix_pills: () => {
    const a = new Carver(891, 0);
    a.cylinder(0.24, 0.82, [0, 0, 0], IRON, 0.015, 10);
    disc(a, 0.26, 0.03, [0, 0, 0.82], STEEL, 14, 0.008);
    a.cylinder(0.042, 0.14, [-0.1, 0, 0.89], MATRIX_RED, 0.038, 10, { turn: [0, UP, 0.25], glow: true });
    a.cylinder(0.042, 0.14, [0.1, 0, 0.89], MATRIX_BLUE, 0.038, 10, { turn: [0, UP, -0.25], glow: true });
    return a;
  },
  pulp_briefcase: () => {
    const a = new Carver(892, 0);
    a.box([0.62, 0.44, 0.78], [0, 0, 0.39], WALNUT, 0.02);
    a.box([0.46, 0.34, 0.11], [-0.04, 0, 0.835], 0x1a1715, 0.015);
    a.box([0.46, 0.34, 0.06], [-0.04, 0.1, 0.99], 0x1a1715, 0.015, { turn: [0.68, 0, 0] });
    a.box([0.38, 0.24, 0.08], [-0.04, -0.01, 0.89], GOLD, 0.02, LIT);
    a.ring(0.055, 0.014, [0.22, -0.08, 0.86], GOLD, 12, 6, [UP * 0.4, 0, 0]);
    a.lathe([[0.003, 0], [0.055, 0.055], [0.012, 0.085], [0.008, 0.125]], [0.22, 0.11, 0.79], STEEL, 10);
    return a;
  },
  twin_peaks_shrine: () => {
    const a = new Carver(893, 0);
    a.box([0.74, 0.56, 0.03], [0, 0, 0.015], WHITE);
    for (let i = -2; i <= 2; i += 1) a.box([0.1, 0.52, 0.035], [i * 0.14, 0, 0.018], IRON, 0, { turn: [0, 0, i % 2 ? 0.35 : -0.35] });
    for (let i = -3; i <= 3; i += 1) a.cylinder(0.06, 1.9, [i * 0.1, 0.24, 0.03], 0x991f28, 0.01, 7);
    a.cylinder(0.18, 0.68, [0, -0.02, 0.03], WALNUT, 0.01, 10);
    disc(a, 0.22, 0.03, [0, -0.02, 0.71], CREAM, 12);
    a.plate([[-0.08, -0.06], [0.09, -0.03], [-0.02, 0.09]], 0.05, [-0.05, -0.02, 0.74], 0xb82934, 0.005);
    a.cylinder(0.04, 0.09, [0.08, -0.05, 0.74], WHITE, 0.005, 8);
    a.cylinder(0.033, 0.015, [0.08, -0.05, 0.82], 0x24160e, 0, 8);
    return a;
  },
  this_is_fine_dog: () => {
    const a = new Carver(894, 0);
    a.cylinder(0.24, 0.68, [0, 0, 0], WALNUT, 0.015, 10);
    disc(a, 0.3, 0.03, [0, 0, 0.68], CREAM, 12);
    a.ball(0.11, [0, 0.04, 0.84], DOGE_GOLD, 2, { stretch: [0.85, 0.9, 1.1] });
    a.ball(0.08, [0, 0.02, 0.98], DOGE_GOLD, 2);
    a.box([0.14, 0.14, 0.02], [0, 0.02, 1.06], IRON, 0.005);
    a.cylinder(0.05, 0.065, [0, 0.02, 1.07], IRON, 0.01, 8);
    a.cylinder(0.038, 0.08, [-0.11, -0.1, 0.71], WHITE, 0.005, 8);
    for (const [x, y, z, r] of [[-0.22, -0.06, 0.76, 0.065], [0.22, -0.05, 0.77, 0.07], [0.16, 0.14, 0.76, 0.06], [-0.15, 0.16, 0.75, 0.055]] as const) {
      a.ball(r, [x, y, z], FIRE_ORANGE, 1, { stretch: [0.7, 0.7, 1.5], glow: true });
    }
    return a;
  },
  stonks_board: () => {
    const a = new Carver(895, 0);
    a.box([0.56, 0.32, 0.78], [0, 0, 0.39], WALNUT, 0.02);
    a.box([0.52, 0.04, 0.42], [0, 0.08, 1.0], 0x162235, 0.01);
    a.tube([[-0.2, 0.05, 0.85], [-0.08, 0.05, 0.94], [0, 0.05, 0.9], [0.18, 0.05, 1.14]], 0.018, STONKS_GREEN, 5, LIT);
    a.write("STONKS", 0.06, [0, 0.05, 1.14], STONKS_GREEN, [0, 0, 0], 0.006, LIT);
    a.cylinder(0.075, 0.18, [-0.16, -0.06, 0.78], CRYSTAL_BLUE, 0.015, 8, LIT);
    a.box([0.16, 0.12, 0.1], [0.14, -0.06, 0.83], 0x2f5f9e, 0.01);
    a.write("42", 0.055, [0.14, -0.125, 0.83], GOLD, [0, 0, 0], 0.006, LIT);
    return a;
  },
  doge_shrine: () => {
    const a = new Carver(896, 0);
    a.cylinder(0.24, 0.72, [0, 0, 0], 0x3b304f, 0.015, 10);
    disc(a, 0.26, 0.03, [0, 0, 0.72], GOLD, 12);
    a.ball(0.12, [0, 0, 0.88], DOGE_GOLD, 2, { stretch: [0.95, 0.9, 1.05] });
    for (const s of SIDES) a.box([0.05, 0.03, 0.09], [s * 0.085, 0, 0.99], DOGE_GOLD, 0.01, { turn: [0, s * 0.25, 0] });
    for (const s of SIDES) a.ball(0.018, [s * 0.042, -0.105, 0.9], IRON, 1);
    a.ball(0.022, [0, -0.12, 0.86], IRON, 1);
    a.ball(0.08, [0.18, -0.04, 0.83], AMOGUS_RED, 2, { stretch: [0.85, 0.85, 1.25] });
    a.box([0.08, 0.035, 0.05], [0.18, -0.105, 0.86], CRYSTAL_BLUE, 0.012, LIT);
    return a;
  },
  sorting_hat_stand: () => {
    const a = new Carver(902, 0);
    a.cylinder(0.24, 0.78, [0, 0, 0], WALNUT, 0.015, 10);
    disc(a, 0.28, 0.03, [0, 0, 0.78], CRIMSON, 12);
    disc(a, 0.25, 0.04, [0, 0, 0.82], HAT_BROWN, 12, 0.015);
    a.lathe([[0.18, 0], [0.15, 0.14], [0.11, 0.26], [0.06, 0.38], [0.015, 0.48]], [0, 0, 0.85], HAT_BROWN, 10, { turn: [0.18, 0.12, 0] });
    a.tube([[0.22, 0.08, 0.04], [0.22, 0.08, 1.32]], 0.018, 0x6b3e1f, 6);
    a.lathe([[0.09, 0], [0.06, 0.26], [0.02, 0.34]], [0.22, 0.08, 0.04], 0xd9a84e, 8);
    return a;
  },
  twin_peaks_log: () => {
    const a = new Carver(903, 0);
    a.cylinder(0.22, 0.74, [0, 0, 0], WALNUT, 0.015, 10);
    disc(a, 0.26, 0.03, [0, 0, 0.74], PINE_GREEN, 12);
    a.cylinder(0.11, 0.44, [0, 0, 0.88], 0x5c3e26, 0.02, 10, { turn: [0, UP, 0.18] });
    a.cylinder(0.085, 0.45, [0, 0, 0.88], 0xd9b98b, 0.01, 10, { turn: [0, UP, 0.18] });
    a.ball(0.04, [0, -0.08, 1.02], 0x76f0a5, 1, LIT);
    return a;
  },
  deadlock_trooper: () => {
    const a = new Carver(904, 0);
    disc(a, 0.24, 0.06, [0, 0, 0], 0x2b313a, 10, 0.01);
    a.cylinder(0.14, 0.56, [0, 0, 0.06], CREAM, 0.025, 10);
    a.ball(0.06, [0, 0, 0.69], FIRE_ORANGE, 1, { stretch: [0.7, 0.7, 1.6], glow: true });
    a.ball(0.035, [0, 0, 0.73], GOLD, 1, LIT);
    for (const s of SIDES) a.ball(0.02, [s * 0.055, -0.13, 0.46], SOUL_TEAL, 1, LIT);
    a.box([0.08, 0.36, 0.07], [0.16, -0.14, 0.34], STEEL_DARK, 0.015);
    a.box([0.04, 0.16, 0.04], [0.16, -0.34, 0.34], SOUL_TEAL, 0.008, LIT);
    return a;
  },
} satisfies Readonly<Record<string, () => Carver>>;
