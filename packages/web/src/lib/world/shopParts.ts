import { Carver } from "./carver.ts";
import { along, BRASS, CREAM, IRON, OAK, SIDES, STEEL, TOYS, UP, WALNUT } from "./shopJoinery.ts";
import { bicycleWheel } from "./shopProps.ts";

const ENVELOPES = [0xc8443c, 0x3f7f8c, 0xe0b04a, 0x5a7f4c] as const;
const PUFFS = [[-0.07, -0.05, 0], [0.06, 0.04, 0.02], [0.01, -0.09, 0.05], [-0.05, 0.08, 0.04], [0.08, -0.06, 0.06]] as const;
const WAGONS = [0, 0.62, 1.2] as const;
const RAILS = 0.42;

export const SHOP_PARTS = {
  "till_counter#drawer": () => {
    const a = new Carver(801, 0.2);
    a.box([0.32, 0.022, 0.07], [0, -0.008, 0], IRON, 0.006);
    a.box([0.1, 0.012, 0.012], [0, -0.024, 0.008], STEEL, 0.004);
    a.box([0.3, 0.19, 0.01], [0, 0.095, -0.028], WALNUT);
    for (const x of [-0.15, -0.03, 0.05, 0.15]) a.box([0.008, 0.19, 0.045], [x, 0.095, -0.005], WALNUT);
    for (const [x, y, color] of [[0.02, 0.04, BRASS], [0.01, 0.09, BRASS], [0.09, 0.05, STEEL], [0.11, 0.1, STEEL], [0.09, 0.14, BRASS]] as const) a.cylinder(0.018, 0.014, [x, y, -0.022], color, 0, 9);
    for (const y of [0.05, 0.13]) a.box([0.1, 0.06, 0.012], [-0.09, y, -0.016], y < 0.1 ? 0x7fa37a : 0xc98a7a, 0.002);
    return a;
  },
  "wheel_wall#wheel": () => {
    const a = new Carver(802, 0);
    a.ring(0.27, 0.022, [0, 0, 0], IRON, 18, 5, [UP, 0, 0]);
    for (let k = 0; k < 6; k += 1) a.box([0.007, 0.007, 0.5], [0, 0, 0], STEEL, 0, { turn: [0, (k * Math.PI) / 6, 0] });
    a.cylinder(0.022, 0.05, [0, 0.025, 0], STEEL, 0.004, 8, { turn: [UP, 0, 0] });
    a.box([0.07, 0.014, 0.028], [0, -0.006, 0.18], 0xf08a3c, 0.004);
    return a;
  },
  "repair_stand#wheel": () => {
    const a = new Carver(803, 0);
    bicycleWheel(a, [0, 0, 0]);
    a.box([0.08, 0.016, 0.03], [0, -0.006, 0.2], 0xf08a3c, 0.004);
    return a;
  },
  "repair_stand#pedals": () => {
    const a = new Carver(804, 0);
    for (const side of SIDES) {
      a.box([0.022, 0.014, 0.18], [0, side * 0.04, side * 0.08], STEEL, 0.004);
      a.box([0.09, 0.07, 0.022], [0, side * 0.085, side * 0.17], IRON, 0.005);
    }
    return a;
  },
  "window_records#disc": () => {
    const a = new Carver(805, 0);
    a.cylinder(0.15, 0.01, [0, 0, 0], 0x17181c, 0, 20);
    a.cylinder(0.052, 0.012, [0, 0, 0], 0xb83c38, 0, 12);
    a.box([0.06, 0.014, 0.003], [0, 0.03, 0.012], CREAM);
    a.box([0.012, 0.012, 0.003], [0.02, -0.03, 0.012], CREAM);
    return a;
  },
  "guitar_bench#fork": () => {
    const a = new Carver(806, 0);
    a.cylinder(0.006, 0.05, [0, 0, 0], STEEL, 0, 6);
    a.tube([[-0.016, 0, 0.17], [-0.016, 0, 0.07], [0, 0, 0.05], [0.016, 0, 0.07], [0.016, 0, 0.17]], 0.006, STEEL, 6);
    return a;
  },
  "guitar_wall_small#drawer": () => {
    const a = new Carver(807, 0.12);
    a.box([0.36, 0.02, 0.2], [0, 0, 0], OAK, 0.006);
    a.ball(0.014, [0, -0.017, 0], BRASS, 1);
    a.box([0.32, 0.22, 0.01], [0, 0.12, -0.08], WALNUT);
    for (const side of SIDES) a.box([0.01, 0.22, 0.11], [side * 0.155, 0.12, -0.03], WALNUT);
    along(4, 0.26, (x, i) => a.box([0.05, 0.012, 0.12], [x, 0.06 + (i % 2) * 0.05, -0.02], ENVELOPES[i]!, 0.003, { turn: [-0.15, 0, 0] }));
    return a;
  },
  "guitar_counter#arm": () => {
    const a = new Carver(808, 0);
    a.box([0.008, 0.006, 0.16], [0, 0, 0.08], STEEL);
    a.box([0.03, 0.012, 0.024], [0, -0.002, 0.115], BRASS, 0.003);
    return a;
  },
  "drum_kit#cymbal": () => {
    const a = new Carver(809, 0);
    a.lathe([[0.19, 0], [0.04, 0.03], [0, 0.04]], [0, 0, 0], 0xa8833c, 18, { turn: [0.16, 0, 0] });
    return a;
  },
  "grand_clock#pendulum": () => {
    const a = new Carver(810, 0);
    a.box([0.012, 0.01, 0.5], [0, 0, -0.25], BRASS);
    a.cylinder(0.066, 0.016, [0, 0.008, -0.5], BRASS, 0.004, 16, { turn: [UP, 0, 0] });
    return a;
  },
  "grand_clock#hour": () => {
    const a = new Carver(811, 0);
    a.box([0.018, 0.008, 0.11], [0, 0, 0.042], IRON);
    return a;
  },
  "grand_clock#minute": () => {
    const a = new Carver(812, 0);
    a.box([0.012, 0.008, 0.165], [0, 0, 0.068], IRON);
    a.cylinder(0.014, 0.012, [0, 0.004, 0], BRASS, 0, 8, { turn: [UP, 0, 0] });
    return a;
  },
  "window_train#train": () => {
    const a = new Carver(813, 0.3);
    for (const [i, turn] of WAGONS.entries()) {
      a.at([Math.cos(-turn - 0.6) * RAILS, Math.sin(-turn - 0.6) * RAILS, 0], [0, 0, -turn - 0.6 + UP], () => {
        a.box([0.24, 0.13, 0.05], [0, 0, 0.05], IRON);
        if (i) a.box([0.21, 0.13, 0.12], [0, 0, 0.13], TOYS[i]!, 0.015);
        else {
          a.cylinder(0.06, 0.15, [-0.05, 0, 0.14], TOYS[0], 0.01, 10, { turn: [0, UP, 0] });
          a.box([0.09, 0.13, 0.2], [-0.08, 0, 0.17], TOYS[0], 0.012);
          a.cylinder(0.022, 0.1, [0.06, 0, 0.18], BRASS, 0, 7);
        }
        for (const x of [-0.07, 0.07]) for (const y of SIDES) a.cylinder(0.035, 0.02, [x, y * 0.075, 0.035], BRASS, 0, 9, { turn: [UP, 0, 0] });
      });
    }
    return a;
  },
  "rope#rope": () => {
    const a = new Carver(814, 0);
    a.tube([[0, 0, 0], [0.15, 0, -0.16], [0.3, 0, -0.22], [0.45, 0, -0.16], [0.6, 0, 0]], 0.025, 0x9c2f38, 6);
    return a;
  },
  "popcorn#puffs": () => {
    const a = new Carver(815, 0.3);
    for (const [i, at] of PUFFS.entries()) a.ball(0.045, at, i % 2 ? 0xf0d488 : 0xf6e6b8, 1);
    return a;
  },
  "key_wall#key": () => {
    const a = new Carver(816, 0);
    a.box([0.02, 0.02, 0.07], [0, 0, -0.035], BRASS);
    a.cylinder(0.022, 0.015, [0, 0, -0.085], 0x9c3f38, 0, 8, { turn: [UP, 0, 0] });
    return a;
  },
  "gelato_case#scoop": () => {
    const a = new Carver(817, 0);
    a.cylinder(0.011, 0.13, [0, 0, 0.02], WALNUT, 0.003, 7);
    a.lathe([[0, -0.03], [0.026, -0.018], [0.036, 0.01], [0.03, 0.01], [0.02, -0.01], [0, -0.02]], [0, 0, 0], STEEL, 10, { smooth: 60 });
    return a;
  },
} satisfies Readonly<Record<string, () => Carver>>;
