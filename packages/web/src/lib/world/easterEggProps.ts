import { Carver } from "./carver.ts";
import { deadlockUrn } from "./eggProps/altar.ts";
import { darkSoulsBonfire } from "./eggProps/bonfire.ts";
import { monolith2001 } from "./eggProps/monolith.ts";
import { valheimPortal, valheimRunestone } from "./eggProps/norse.ts";
import { shrekOuthouse } from "./eggProps/outhouse.ts";
import { payphone } from "./eggProps/payphone.ts";
import { tardis } from "./eggProps/policeBox.ts";
import { changeMyMindDesk, forrestGumpCase, sadKeanuSnack } from "./eggProps/roadside.ts";
import { skidMarks } from "./eggProps/skidMarks.ts";
import { platform934 } from "./eggProps/station.ts";
import { stormDrain } from "./eggProps/stormDrain.ts";
import { delorean } from "./eggProps/timeMachine.ts";
import { twinPeaksSign } from "./eggProps/townSign.ts";
import { companionCube } from "./eggProps/weightedCube.ts";
import { CREAM, disc, IRON, LIT, SIDES, STEEL, UP, WALNUT, WHITE } from "./shopJoinery.ts";

const STEEL_DARK = 0x79838f;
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
const PINE_GREEN = 0x29593a;
const HAT_BROWN = 0x563924;

export const TOWN_EASTER_EGG_PROPS = {
  delorean,
  tardis,
  shrek_outhouse: shrekOuthouse,
  monolith_2001: monolith2001,
  dark_souls_bonfire: darkSoulsBonfire,
  companion_cube: companionCube,
  red_balloon_grate: stormDrain,
  forrest_gump_case: forrestGumpCase,
  sad_keanu_snack: sadKeanuSnack,
  change_my_mind_desk: changeMyMindDesk,
  twin_peaks_sign: twinPeaksSign,
  platform_934: platform934,
  deadlock_urn: deadlockUrn,
  valheim_portal: valheimPortal,
  valheim_runestone: valheimRunestone,
  payphone,
  skid_marks: skidMarks,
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
