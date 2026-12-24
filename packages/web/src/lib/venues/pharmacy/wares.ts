import { Carver } from "../../world/carver.ts";
import { GLOW_CODE, type Vec } from "../../world/sculptor.ts";
import { BRASS, disc, IRON, LIT, PAINTED, SIDES, TAU, turned, UP, WHITE } from "../../world/shopJoinery.ts";
import { CORK, GLASS, LABEL, MARBLE } from "./palette.ts";
import { FLASK, MORTAR } from "./sizes.ts";

function label(a: Carver, w: number, h: number, y: number, z: number): void {
  a.box([w, 0.006, h], [0, y, z], LABEL, 0.002);
  a.box([w * 0.6, 0.003, h * 0.14], [0, y - 0.004, z + h * 0.12], IRON);
  a.box([w * 0.36, 0.003, h * 0.1], [0, y - 0.004, z - h * 0.14], IRON);
}

export const WARES = {
  counter_jar: () => {
    const a = new Carver(9121, 0.08);
    a.good("jar", () => {
      turned(a, [[0.082, 0], [0.09, 0.012], [0.09, 0.19]], [0, 0, 0], WHITE, 16, PAINTED);
      turned(a, [[0.09, 0.19], [0.09, 0.245], [0.07, 0.262]], [0, 0, 0], GLASS, 16);
      a.lathe([[0.076, 0.258], [0.08, 0.27], [0.076, 0.285], [0.02, 0.3], [0.014, 0.31], [0.024, 0.33], [0, 0.345]], [0, 0, 0], BRASS, 16, { smooth: 50 });
      label(a, 0.09, 0.08, -0.089, 0.1);
    });
    return a;
  },
  marble_mortar: () => {
    const a = new Carver(9122, 0.1);
    const { rim, up } = MORTAR;
    a.lathe([[0.11, 0], [0.13, 0.02], [0.1, 0.055], [0.16, 0.12], [rim, up], [rim - 0.028, up + 0.004], [rim - 0.05, 0.16], [0.09, 0.105], [0, 0.095]], [0, 0, 0], MARBLE, 24, { smooth: 60 });
    turned(a, [[rim - 0.012, up - 0.05], [rim + 0.006, up - 0.045], [rim + 0.012, up - 0.018], [rim - 0.004, up - 0.014], [rim - 0.012, up - 0.05]], [0, 0, 0], BRASS, 24);
    return a;
  },
  mortar_powder: () => {
    const a = new Carver(9123, 0);
    a.lathe([[0.15, 0], [0.1, 0.04], [0.04, 0.062], [0, 0.066]], [0, 0, 0], WHITE, 16, { ...PAINTED, smooth: 60 });
    return a;
  },
  stone_pestle: () => {
    const a = new Carver(9124, 0.05);
    a.lathe([[0.02, 0], [0.05, 0.02], [0.052, 0.06], [0.026, 0.12], [0.021, 0.3], [0.034, 0.34], [0.03, 0.38], [0, 0.395]], [0, 0, 0], MARBLE, 14, { smooth: 60 });
    turned(a, [[0.022, 0.135], [0.029, 0.14], [0.029, 0.16], [0.022, 0.165]], [0, 0, 0], BRASS, 14);
    return a;
  },
  flask_stand: () => {
    const a = new Carver(9125, 0.06);
    const { foot, tall, radius } = FLASK;
    disc(a, radius + 0.03, 0.02, [0, 0, 0], BRASS, 20, 0.006);
    for (let i = 0; i < 3; i += 1) a.at([0, 0, 0], [0, 0, (i / 3) * TAU], () => a.tube([[radius + 0.012, 0, 0.01], [radius + 0.018, 0, foot + tall * 0.5], [radius + 0.004, 0, foot + tall * 0.55]], 0.007, BRASS, 6));
    turned(a, [[radius, -0.012], [radius + 0.014, -0.008], [radius + 0.014, 0.008], [radius, 0.012], [radius, -0.012]], [0, 0, foot + tall * 0.55], BRASS, 20);
    disc(a, radius, 0.012, [0, 0, foot - 0.012], BRASS, 20);
    a.lathe([[radius, foot + tall], [radius * 0.94, foot + tall + 0.03], [0.034, foot + tall + 0.08], [0.028, foot + tall + 0.12], [0.042, foot + tall + 0.13]], [0, 0, 0], GLASS, 20, { smooth: 60 });
    a.tube([[-radius - 0.01, 0, foot + 0.05], [-radius - 0.06, 0, foot + 0.03], [-radius - 0.075, 0, foot]], 0.011, BRASS, 7);
    return a;
  },
  flask_liquid: () => {
    const a = new Carver(9126, 0);
    a.cylinder(FLASK.radius, FLASK.tall, [0, 0, 0], WHITE, 0, 20, PAINTED);
    return a;
  },
  flask_glass: () => {
    const a = new Carver(9127, 0);
    turned(a, [[FLASK.radius, 0], [FLASK.radius, FLASK.tall]], [0, 0, 0], GLASS, 20);
    return a;
  },
  coil_drop: () => {
    const a = new Carver(9128, 0);
    a.ball(0.024, [0, 0, 0], WHITE, 2, PAINTED);
    return a;
  },
  phial: () => {
    const a = new Carver(9129, 0.04);
    a.good("flask", () => {
      a.cylinder(0.042, 0.082, [0, 0, 0], WHITE, 0.008, 10, PAINTED);
      turned(a, [[0.042, 0.08], [0.038, 0.098], [0.017, 0.112], [0.017, 0.13]], [0, 0, 0], GLASS, 10);
      a.cylinder(0.02, 0.024, [0, 0, 0.126], CORK, 0.004, 8);
    });
    return a;
  },
  shelf_jar: () => {
    const a = new Carver(9130, 0.06);
    a.good("jar", () => {
      a.cylinder(0.068, 0.19, [0, 0, 0], WHITE, 0.01, 12, PAINTED);
      a.box([0.07, 0.006, 0.07], [0, -0.066, 0.09], LABEL, 0.002);
      disc(a, 0.06, 0.03, [0, 0, 0.19], CORK, 12, 0.006);
    });
    return a;
  },
  show_globe: () => {
    const a = new Carver(9131, 0.06);
    a.good("flask", () => {
      a.lathe([[0.075, 0], [0.03, 0.04], [0.035, 0.06]], [0, 0, 0], BRASS, 16, { smooth: 60 });
      a.lathe([[0.035, 0.055], [0.12, 0.13], [0.15, 0.24], [0.13, 0.33]], [0, 0, 0], WHITE, 16, { ...PAINTED, smooth: 60 });
      turned(a, [[0.13, 0.33], [0.09, 0.39], [0.03, 0.44], [0.028, 0.5]], [0, 0, 0], GLASS, 16);
      a.lathe([[0.04, 0.5], [0.05, 0.55], [0.015, 0.61], [0, 0.66]], [0, 0, 0], BRASS, 12, { smooth: 60 });
    });
    return a;
  },
  brass_balance: () => {
    const a = new Carver(9132, 0.1);
    a.box([0.42, 0.2, 0.035], [0, 0, 0.018], 0x6f4a33, 0.01);
    turned(a, [[0.05, 0.035], [0.02, 0.06], [0.014, 0.3], [0.024, 0.32], [0, 0.35]], [0, 0, 0], BRASS, 12);
    a.tube([[-0.19, 0, 0.29], [0, 0, 0.32], [0.19, 0, 0.3]], 0.008, BRASS, 6);
    for (const [side, up] of [[-1, 0.12], [1, 0.13]] as const) {
      for (let i = 0; i < 3; i += 1) {
        const rim: Vec = [side * 0.19 + Math.cos((i / 3) * TAU) * 0.07, Math.sin((i / 3) * TAU) * 0.07, up];
        a.tube([[side * 0.19, 0, 0.295], rim], 0.0025, BRASS, 4);
      }
      a.lathe([[0.03, -0.022], [0.075, 0], [0.07, 0.003], [0, -0.012]], [side * 0.19, 0, up], BRASS, 16, { smooth: 60 });
    }
    return a;
  },
  bubble: () => {
    const a = new Carver(9141, 0);
    a.ball(0.05, [0, 0, 0], 0xcdeef8, 2, LIT);
    a.ball(0.014, [-0.018, -0.036, 0.026], WHITE, 1, LIT);
    return a;
  },
  ember: () => {
    const a = new Carver(9142, 0);
    a.ball(0.026, [0, 0, 0], 0xffa03c, 2, LIT);
    return a;
  },
  crescent: () => {
    const a = new Carver(9143, 0);
    const arc = (radius: number, from: number, aside: number, thick: number) => Array.from({ length: 15 }, (_, i): Vec => {
      const angle = from + (i / 14) * (TAU - from * 2);
      return [aside + Math.cos(angle) * radius, thick, Math.sin(angle) * radius];
    });
    const [outer, inner] = [(thick: number) => arc(0.13, 0.9, 0, thick), (thick: number) => arc(0.102, 1.5, 0.074, thick)];
    a.sheet([outer(-0.014), outer(0.014), inner(0.008), inner(-0.008), outer(-0.014)], [-0.08, 0, 0], () => ({ color: 0xffeeb0, code: GLOW_CODE }));
    return a;
  },
  blossom: () => {
    const a = new Carver(9144, 0.03);
    a.tube([[0, 0, 0], [0.006, 0, 0.09]], 0.005, 0x5f9a4c, 5);
    for (const side of SIDES) a.ball(0.02, [side * 0.028, 0, 0.022], 0x5f9a4c, 1, { stretch: [1.5, 0.7, 0.4] });
    for (let i = 0; i < 5; i += 1) a.ball(0.022, [Math.cos((i / 5) * TAU) * 0.028, Math.sin((i / 5) * TAU) * 0.028, 0.095], WHITE, 1, { ...PAINTED, stretch: [1, 1, 0.45] });
    a.ball(0.013, [0.004, 0, 0.102], 0xf7c948, 1);
    return a;
  },
  puff: () => {
    const a = new Carver(9145, 0);
    for (const [x, y, z, r] of [[0, 0, 0, 0.08], [0.075, 0.02, -0.01, 0.055], [-0.07, -0.02, -0.012, 0.06], [0.01, 0.06, 0.02, 0.055], [-0.01, -0.06, 0.015, 0.05]] as const) a.ball(r, [x, y, z], WHITE, 1, { ...PAINTED, smooth: 80 });
    return a;
  },
  star: () => {
    const a = new Carver(9146, 0);
    a.plate(Array.from({ length: 10 }, (_, i) => [Math.sin((i / 10) * TAU) * (i % 2 ? 0.027 : 0.06), Math.cos((i / 10) * TAU) * (i % 2 ? 0.027 : 0.06)] as const), 0.022, [0, 0.011, 0], 0xffd34d, 0, { ...LIT, turn: [UP, 0, 0] });
    return a;
  },
  music_note: () => {
    const a = new Carver(9147, 0);
    a.ball(0.026, [0, 0, 0], 0x2f8f78, 1, { stretch: [1.25, 0.6, 0.9] });
    a.box([0.008, 0.008, 0.13], [0.026, 0, 0.065], 0x2f8f78);
    a.box([0.05, 0.008, 0.022], [0.048, 0, 0.12], 0x2f8f78, 0, { turn: [0, 0.5, 0] });
    return a;
  },
  flake: () => {
    const a = new Carver(9148, 0);
    for (let i = 0; i < 3; i += 1) a.box([0.045, 0.006, 0.009], [0, 0, 0], WHITE, 0, { ...LIT, turn: [0, (i / 3) * Math.PI, 0] });
    return a;
  },
} as const;
