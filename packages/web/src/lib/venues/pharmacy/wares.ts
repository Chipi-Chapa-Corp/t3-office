import { Carver } from "../../world/carver.ts";
import { blend, GLOW_CODE, type Vec } from "../../world/sculptor.ts";
import { BRASS, LIT, PAINTED, SIDES, TAU, turned, UP, WALNUT, WHITE } from "../../world/shopJoinery.ts";
import { flatAt, grain, hoop, knob, LIFT, paper, print, radiusOf, roundAt, spun, stroke } from "./handwork.ts";
import { INGREDIENTS, SIPS } from "./mixtures.ts";
import { CORK, GILT, GLASS, GLAZED, INK, LABEL, MARBLE, POLISHED, PORCELAIN, THICK_GLASS, VEIN } from "./palette.ts";
import { FLASK, MORTAR } from "./sizes.ts";

const JAR = [[0.078, 0.022], [0.0855, 0.034], [0.0865, 0.05], [0.0835, 0.08], [0.0825, 0.115], [0.0835, 0.15], [0.0865, 0.182], [0.086, 0.2], [0.079, 0.217], [0.067, 0.226]] as const;
const SHADED = 0xc9c9c9;
const LUG = Math.PI / 4;
const BOWL = [[0.112, 0], [0.13, 0.008], [0.132, 0.022], [0.118, 0.036], [0.112, 0.048], [0.128, 0.07], [0.158, 0.105], [0.183, 0.15], [0.197, 0.195], [0.203, 0.222]] as const;
const STEM = 0x5f9a4c;

function jarLabel(jar: number): Carver {
  const a = new Carver(9160 + jar, 0);
  const sheet = (lift: number) => roundAt(radiusOf(JAR, lift), 0.115);
  paper(a, [0.132, 0.084], sheet(LIFT), 0.116, { edge: 0.0035 });
  const lines = INGREDIENTS[jar]!.name.toUpperCase().replace("-", " ").split(" ");
  const size = lines.length > 2 ? 0.0155 : 0.0175;
  lines.forEach((line, row) => print(a, line, size, sheet(LIFT * 2), 0.116 + ((lines.length - 1) / 2 - row) * size * 1.5));
  for (const side of SIDES) stroke(a, [-0.045, -0.03, -0.015, 0, 0.015, 0.03, 0.045].map((x) => [x, 0.116 + side * 0.034] as const), 0.0013, GILT, sheet(LIFT * 2));
  return a;
}

function shelfLabel(a: Carver, radius: number, middle: number, width: number): void {
  paper(a, [width, 0.052], roundAt(() => radius, middle), middle, { edge: 0.003, frame: blend(LABEL, INK, 0.4) });
  const ink = roundAt(() => radius + LIFT, middle);
  for (const [z, half, thick] of [[0.01, 0.024, 0.0045], [-0.003, 0.017, 0.0026], [-0.012, 0.02, 0.0018]] as const) stroke(a, [[-half, middle + z], [0, middle + z], [half, middle + z]], thick, INK, ink);
}

export const WARES = {
  counter_jar: () => {
    const a = new Carver(9121, 0.08);
    a.good("jar", () => {
      turned(a, [[0, 0], [0.073, 0], [0.081, 0.004], [0.082, 0.013], [0.077, 0.021], [0.075, 0.024]], [0, 0, 0], PORCELAIN, 30, GLAZED);
      turned(a, JAR, [0, 0, 0], WHITE, 30, { ...PAINTED, foot: SHADED });
      const radiusAt = radiusOf(JAR, LIFT);
      for (const [low, high] of [[0.036, 0.041], [0.196, 0.201]] as const) turned(a, [[radiusAt(low), low], [radiusAt((low + high) / 2), (low + high) / 2], [radiusAt(high), high]], [0, 0, 0], GILT, 30, POLISHED);
      turned(a, [[0.068, 0.225], [0.0655, 0.231], [0.0655, 0.239]], [0, 0, 0], blend(PORCELAIN, INK, 0.35), 30, GLAZED);
      turned(a, [[0.066, 0.237], [0.0765, 0.239], [0.0785, 0.243], [0.0765, 0.248], [0.07, 0.251]], [0, 0, 0], PORCELAIN, 30, GLAZED);
      turned(a, [[0.07, 0.251], [0.066, 0.263], [0.053, 0.278], [0.034, 0.289], [0.013, 0.294]], [0, 0, 0], WHITE, 30, { ...PAINTED, foot: SHADED });
      turned(a, [[0.0135, 0.292], [0.0095, 0.3], [0.0115, 0.306], [0.02, 0.314], [0.0225, 0.324], [0.018, 0.334], [0.008, 0.341], [0, 0.343]], [0, 0, 0], GILT, 18, POLISHED);
    });
    return a;
  },
  jar_label_0: () => jarLabel(0),
  jar_label_1: () => jarLabel(1),
  jar_label_2: () => jarLabel(2),
  jar_label_3: () => jarLabel(3),
  jar_label_4: () => jarLabel(4),
  jar_label_5: () => jarLabel(5),
  jar_label_6: () => jarLabel(6),
  jar_label_7: () => jarLabel(7),
  jar_label_8: () => jarLabel(8),
  marble_mortar: () => {
    const a = new Carver(9122, 0.1);
    const { rim, up } = MORTAR;
    const worn = (share: number) => blend(MARBLE, VEIN, share);
    const outside = BOWL.map(([r, z], i) => [r, z, worn(0.6 - i * 0.07)] as const);
    const lip = ([[rim, 0.228], [rim + 0.002, up - 0.004], [rim - 0.006, up + 0.004], [rim - 0.022, up + 0.004], [rim - 0.031, up - 0.004]] as const).map(([r, z]) => [r, z, 0xf8f4ea] as const);
    const inside = ([[0.168, 0.19], [0.143, 0.146], [0.105, 0.112], [0.06, 0.097], [0, 0.095]] as const).map(([r, z], i) => [r, z, worn(0.15 + i * 0.15)] as const);
    spun(a, [[0, 0, MARBLE], ...outside, ...lip, ...inside], 44, GLAZED.code);
    for (let i = 0; i < 4; i += 1) a.at([0, 0, 0], [0, 0, LUG + (i / 4) * TAU], () => a.box([0.05, 0.062, 0.056], [rim - 0.002, 0, up - 0.03], MARBLE, 0.02, GLAZED));
    const sheet = roundAt(radiusOf(BOWL, LIFT), 0.12);
    for (let i = 0; i < 11; i += 1) {
      const [slant, long] = [(a.random() - 0.5) * 0.13, 0.1 + a.random() * 0.055];
      a.at([0, 0, 0], [0, 0, (i / 11) * TAU], () => {
        const line = Array.from({ length: 7 }, (_, k) => [(slant * k) / 6 + (a.random() - 0.5) * 0.02, 0.055 + (k / 6) * long] as const);
        stroke(a, line, 0.0022 + a.random() * 0.0025, VEIN, sheet);
        if (i % 2) stroke(a, line.slice(2, 5).map(([x, z], k) => [x + (k + 1) * 0.009, z] as const), 0.0016, VEIN, sheet);
      });
    }
    return a;
  },
  mortar_powder: () => {
    const a = new Carver(9123, 0);
    a.lathe([[0.15, 0], [0.136, 0.009], [0.112, 0.024], [0.088, 0.043], [0.062, 0.055], [0.03, 0.064], [0, 0.066]], [0, 0, 0], WHITE, 28, { ...PAINTED, smooth: 60, foot: SHADED });
    for (let i = 0; i < 9; i += 1) a.ball(0.006 + (i % 3) * 0.002, [Math.cos(i * 2.4) * (0.04 + i * 0.008), Math.sin(i * 2.4) * (0.04 + i * 0.008), 0.058 - i * 0.0048], SHADED, 1, PAINTED);
    return a;
  },
  stone_pestle: () => {
    const a = new Carver(9124, 0.05);
    turned(a, [[0, 0], [0.024, 0.003], [0.042, 0.014], [0.052, 0.034], [0.051, 0.056], [0.041, 0.078], [0.03, 0.098], [0.026, 0.118], [0.0265, 0.132]], [0, 0, 0], MARBLE, 24, { ...GLAZED, foot: blend(MARBLE, VEIN, 0.7) });
    turned(a, [[0.0265, 0.13], [0.0295, 0.133], [0.0302, 0.145], [0.0295, 0.158], [0.0255, 0.161]], [0, 0, 0], BRASS, 24, POLISHED);
    turned(a, [[0.0245, 0.16], [0.021, 0.2], [0.0205, 0.24], [0.023, 0.285], [0.027, 0.302], [0.022, 0.312], [0.0225, 0.318], [0.032, 0.335], [0.035, 0.356], [0.029, 0.378], [0.015, 0.392], [0, 0.395]], [0, 0, 0], WALNUT, 24, { ...GLAZED, foot: blend(WALNUT, INK, 0.3) });
    for (let i = 0; i < 6; i += 1) a.at([0, 0, 0], [0, 0, (i / 6) * TAU], () => stroke(a, [[0, 0.17], [0.003, 0.2], [0.001, 0.235], [0.004, 0.27]], 0.0016, blend(WALNUT, INK, 0.35), roundAt(radiusOf([[0.0245, 0.16], [0.021, 0.2], [0.0205, 0.24], [0.023, 0.285]], LIFT), 0.22)));
    return a;
  },
  flask_stand: () => {
    const a = new Carver(9125, 0.06);
    const { foot, tall, radius } = FLASK;
    turned(a, [[0, 0], [0.138, 0], [0.142, 0.005], [0.142, 0.015], [0.136, 0.021], [0.12, 0.024], [0, 0.024]], [0, 0, 0], WALNUT, 36, GLAZED);
    const ring = foot + tall * 0.55;
    for (let i = 0; i < 3; i += 1) a.at([0, 0, 0], [0, 0, (i / 3) * TAU + 0.5], () => {
      a.tube([[radius + 0.03, 0, 0.03], [radius + 0.018, 0, 0.055], [radius + 0.013, 0, foot + 0.04], [radius + 0.012, 0, ring]], 0.0055, BRASS, 8, POLISHED);
      a.ball(0.0125, [radius + 0.03, 0, 0.034], BRASS, 2, POLISHED);
      a.ball(0.0085, [radius + 0.013, 0, ring + 0.007], GILT, 2, POLISHED);
    });
    for (const [z, thick] of [[ring, 0.0065], [foot - 0.004, 0.0055]] as const) hoop(a, radius + 0.008, thick, z);
    for (const turn of [0, UP]) a.box([radius * 2, 0.008, 0.005], [0, 0, foot - 0.007], BRASS, 0.001, { ...POLISHED, turn: [0, 0, turn] });
    turned(a, [[radius - 0.02, -0.003], [radius - 0.004, 0], [radius + 0.0012, 0.008], [radius + 0.0012, 0.013]], [0, 0, foot], THICK_GLASS, 36, GLAZED);
    turned(a, [[0.029, 0.112], [0.036, 0.117], [0.0405, 0.124], [0.039, 0.131], [0.033, 0.132], [0.029, 0.126]], [0, 0, foot + tall], THICK_GLASS, 28, GLAZED);
    const glass = roundAt(() => radius + LIFT, foot + tall / 2);
    for (let i = 1; i <= SIPS * 2; i += 1) {
      const [z, isSip] = [foot + (tall * i) / (SIPS * 2), i % 2 === 0];
      stroke(a, (isSip ? [-0.024, -0.008, 0.008] : [-0.024, -0.012]).map((x) => [x, z - 0.002] as const), 0.0024, LABEL, glass);
      if (isSip) print(a, `${i / 2}`, 0.017, { ...glass, spotOf: (x, up) => glass.spotOf(x + 0.021, up) }, z - 0.002, LABEL);
    }
    a.at([-radius - 0.004, 0, foot + 0.045], [0, -UP, 0], () => {
      turned(a, [[0.016, -0.004], [0.017, 0.006], [0.0095, 0.009], [0.0095, 0.034], [0.0125, 0.037], [0.0125, 0.056], [0.0075, 0.06], [0, 0.061]], [0, 0, 0], BRASS, 16, POLISHED);
    });
    a.tube([[-radius - 0.05, 0, foot + 0.042], [-radius - 0.053, 0, foot + 0.02], [-radius - 0.055, 0, foot - 0.004]], 0.0068, BRASS, 10, POLISHED);
    a.cylinder(0.0045, 0.024, [-radius - 0.05, 0, foot + 0.05], BRASS, 0, 8, POLISHED);
    a.box([0.011, 0.05, 0.0075], [-radius - 0.05, 0, foot + 0.077], GILT, 0.003, { ...POLISHED, turn: [0, 0, 0.5] });
    return a;
  },
  flask_liquid: () => {
    const a = new Carver(9126, 0);
    turned(a, [[0, 0.004], [0.08, 0.004], [0.094, 0.016], [0.0965, 0.03], [0.0965, FLASK.tall]], [0, 0, 0], SHADED, 32, { ...PAINTED, foot: WHITE });
    turned(a, [[0.0965, FLASK.tall], [0.092, FLASK.tall - 0.003], [0, FLASK.tall - 0.003]], [0, 0, 0], WHITE, 32, PAINTED);
    return a;
  },
  coil_drop: () => {
    const a = new Carver(9128, 0);
    a.ball(0.024, [0, 0, 0], WHITE, 2, { ...PAINTED, foot: SHADED });
    a.ball(0.012, [-0.026, 0.004, -0.012], WHITE, 1, PAINTED);
    a.ball(0.007, [-0.044, -0.004, -0.017], WHITE, 1, PAINTED);
    return a;
  },
  phial: () => {
    const a = new Carver(9129, 0.04);
    a.good("flask", () => {
      turned(a, [[0, 0], [0.036, 0], [0.041, 0.004], [0.042, 0.011]], [0, 0, 0], THICK_GLASS, 16, GLAZED);
      turned(a, [[0.042, 0.011], [0.042, 0.078], [0.0405, 0.083]], [0, 0, 0], SHADED, 16, { ...PAINTED, foot: WHITE });
      turned(a, [[0.0405, 0.083], [0.036, 0.094], [0.025, 0.104], [0.0175, 0.111], [0.0165, 0.121]], [0, 0, 0], GLASS, 16, GLAZED);
      turned(a, [[0.0165, 0.121], [0.0215, 0.123], [0.0225, 0.1275], [0.0205, 0.131], [0.0155, 0.131]], [0, 0, 0], THICK_GLASS, 14, GLAZED);
      turned(a, [[0.0145, 0.128], [0.0165, 0.146], [0.015, 0.15], [0, 0.15]], [0, 0, 0], blend(CORK, WHITE, 0.15), 10, { foot: blend(CORK, INK, 0.25) });
      const sheet = roundAt(() => 0.042 + LIFT, 0.045);
      paper(a, [0.044, 0.032], sheet, 0.045, { edge: 0.0025, frame: blend(LABEL, INK, 0.45) });
      const ink = roundAt(() => 0.042 + LIFT * 2, 0.045);
      for (const [z, half] of [[0.05, 0.012], [0.041, 0.008]] as const) stroke(a, [[-half, z], [0, z], [half, z]], 0.0024, INK, ink);
    });
    return a;
  },
  shelf_jar: () => {
    const a = new Carver(9130, 0.06);
    a.good("jar", () => {
      turned(a, [[0, 0], [0.054, 0], [0.058, 0.004], [0.056, 0.012]], [0, 0, 0], PORCELAIN, 20, GLAZED);
      turned(a, [[0.056, 0.012], [0.064, 0.026], [0.066, 0.05], [0.066, 0.12], [0.063, 0.142], [0.05, 0.155]], [0, 0, 0], WHITE, 20, { ...PAINTED, foot: SHADED });
      turned(a, [[0.05, 0.155], [0.049, 0.163], [0.0575, 0.164], [0.0585, 0.17], [0.053, 0.174]], [0, 0, 0], PORCELAIN, 20, GLAZED);
      turned(a, [[0.053, 0.174], [0.044, 0.187], [0.02, 0.196], [0.0085, 0.198]], [0, 0, 0], WHITE, 20, { ...PAINTED, foot: SHADED });
      turned(a, [[0.008, 0.197], [0.0075, 0.202], [0.0145, 0.209], [0.0145, 0.216], [0, 0.222]], [0, 0, 0], GILT, 10, POLISHED);
      shelfLabel(a, 0.066 + LIFT, 0.086, 0.078);
    });
    return a;
  },
  shelf_bottle: () => {
    const a = new Carver(9149, 0.06);
    a.good("flask", () => {
      turned(a, [[0, 0], [0.047, 0], [0.052, 0.004], [0.053, 0.012]], [0, 0, 0], THICK_GLASS, 20, GLAZED);
      turned(a, [[0.053, 0.012], [0.053, 0.135], [0.0525, 0.14]], [0, 0, 0], SHADED, 20, { ...PAINTED, foot: WHITE });
      turned(a, [[0.0525, 0.14], [0.048, 0.157], [0.033, 0.172], [0.021, 0.182], [0.019, 0.202]], [0, 0, 0], GLASS, 20, GLAZED);
      turned(a, [[0.019, 0.202], [0.029, 0.204], [0.0305, 0.21], [0.027, 0.2145], [0.014, 0.2145]], [0, 0, 0], THICK_GLASS, 18, GLAZED);
      a.lathe([[0.014, 0.213], [0.012, 0.219], [0.023, 0.231], [0.023, 0.243], [0.012, 0.254], [0, 0.256]], [0, 0, 0], blend(GLASS, WHITE, 0.4), 8, { ...GLAZED, smooth: 5 });
      shelfLabel(a, 0.053 + LIFT, 0.076, 0.07);
    });
    return a;
  },
  show_globe: () => {
    const a = new Carver(9131, 0.06);
    a.good("flask", () => {
      turned(a, [[0, 0], [0.084, 0], [0.09, 0.005], [0.088, 0.014], [0.07, 0.02], [0.04, 0.03], [0.026, 0.043], [0.033, 0.054], [0.05, 0.062], [0.056, 0.072], [0.05, 0.08]], [0, 0, 0], BRASS, 32, POLISHED);
      turned(a, [[0.044, 0.074], [0.085, 0.094], [0.12, 0.135], [0.14, 0.188], [0.1455, 0.24], [0.14, 0.292], [0.123, 0.342], [0.097, 0.384], [0.066, 0.41]], [0, 0, 0], 0xa4acb0, 40, { ...PAINTED, foot: WHITE });
      const egg = radiusOf([[0.12, 0.135], [0.14, 0.188], [0.1455, 0.24], [0.14, 0.292], [0.123, 0.342], [0.097, 0.384]], LIFT);
      for (const turn of [0, Math.PI]) a.at([0, 0, 0], [0, 0, turn - 0.65], () => {
        stroke(a, [[0, 0.225], [0.001, 0.25], [0.002, 0.275], [0.002, 0.3], [0, 0.325], [-0.003, 0.345]], 0.014, 0xf4fbff, roundAt(egg, 0.24));
        stroke(a, [[0, 0.188], [0, 0.2]], 0.013, 0xf4fbff, roundAt(egg, 0.24));
      });
      for (let i = 0; i < 4; i += 1) a.at([0, 0, 0], [0, 0, (i / 4) * TAU + LUG], () => {
        a.tube([[0.05, 0, 0.066], [0.096, 0, 0.09], [0.131, 0, 0.136], [0.149, 0, 0.19], [0.156, 0, 0.228], [0.166, 0, 0.24], [0.172, 0, 0.23], [0.167, 0, 0.221]], 0.0048, BRASS, 7, POLISHED);
        a.ball(0.0095, [0.152, 0, 0.246], GILT, 2, { ...POLISHED, stretch: [0.8, 0.8, 1.5] });
      });
      turned(a, [[0.07, 0.402], [0.077, 0.406], [0.078, 0.414], [0.072, 0.421], [0.084, 0.436], [0.088, 0.446], [0.078, 0.448], [0.05, 0.44]], [0, 0, 0], BRASS, 32, POLISHED);
      for (let i = 0; i < 12; i += 1) a.at([0, 0, 0], [0, 0, (i / 12) * TAU], () => a.lathe([[0.011, 0], [0.008, 0.012], [0, 0.026]], [0.083, 0, 0.442], GILT, 5, { ...POLISHED, smooth: 80, turn: [0, 0.35, 0], stretch: [0.5, 1, 1] }));
      turned(a, [[0.05, 0.438], [0.034, 0.458], [0.029, 0.482], [0.031, 0.496]], [0, 0, 0], GLASS, 24, GLAZED);
      turned(a, [[0.03, 0.494], [0.041, 0.497], [0.043, 0.504], [0.038, 0.509], [0.022, 0.509]], [0, 0, 0], THICK_GLASS, 24, GLAZED);
      a.lathe([[0.02, 0.507], [0.017, 0.518], [0.044, 0.545], [0.05, 0.566], [0.037, 0.6], [0.014, 0.632], [0.017, 0.64], [0, 0.66]], [0, 0, 0], 0xdcf3ef, 8, { ...GLAZED, smooth: 4, foot: GLASS });
    });
    return a;
  },
  brass_balance: () => {
    const a = new Carver(9132, 0.1);
    a.box([0.44, 0.22, 0.012], [0, 0, 0.006], WALNUT, 0.004, GLAZED);
    a.box([0.42, 0.2, 0.04], [0, 0, 0.03], WALNUT, 0.006, GLAZED);
    a.box([0.13, 0.004, 0.024], [0, -0.1015, 0.029], blend(WALNUT, WHITE, 0.1), 0.001, GLAZED);
    knob(a, [0, -0.103, 0.029], 0.45);
    grain(a, [0.4, 0.19], [0, 0, 0.05], WALNUT, 7);
    turned(a, [[0.042, 0.05], [0.044, 0.054], [0.036, 0.06], [0.016, 0.066], [0.011, 0.08], [0.016, 0.09], [0.01, 0.1], [0.008, 0.2], [0.0105, 0.27], [0.016, 0.278], [0.013, 0.29], [0.008, 0.3]], [0, 0, 0], BRASS, 20, POLISHED);
    turned(a, [[0.006, 0.325], [0.014, 0.336], [0.012, 0.35], [0.004, 0.36], [0, 0.372]], [0, 0, 0], GILT, 14, POLISHED);
    for (const side of SIDES) a.tube([[0, 0, 0.312], [side * 0.06, 0, 0.33 - side * 0.002], [side * 0.14, 0, 0.315 - side * 0.004], [side * 0.19, 0, 0.3 - side * 0.005], [side * 0.196, 0, 0.306 - side * 0.005]], 0.0055, BRASS, 8, POLISHED);
    a.at([0, -0.012, 0.312], [UP, 0, 0], () => turned(a, [[0.013, 0], [0.013, 0.005], [0.005, 0.01], [0, 0.012]], [0, 0, 0], GILT, 14, POLISHED));
    a.box([0.0035, 0.002, 0.09], [0.002, -0.016, 0.262], INK, 0, { turn: [0, 0.03, 0] });
    paper(a, [0.066, 0.02], flatAt([0, -0.0115, 0.214]), 0, { edge: 0.002 });
    for (let i = -4; i <= 4; i += 1) stroke(a, [[i * 0.0065, 0.004], [i * 0.0065, i % 4 ? -0.001 : -0.005]], 0.0012, INK, flatAt([0, -0.0115 - LIFT, 0.214]));
    for (const [side, up] of [[-1, 0.12], [1, 0.11]] as const) {
      for (let i = 0; i < 3; i += 1) {
        const angle = (i / 3) * TAU + 0.4;
        a.tube([[side * 0.19, 0, up + 0.17], [side * 0.19 + Math.cos(angle) * 0.071, Math.sin(angle) * 0.071, up + 0.004]], 0.0016, GILT, 4, POLISHED);
      }
      turned(a, [[0, -0.016], [0.028, -0.015], [0.055, -0.007], [0.073, 0.004], [0.0755, 0.006], [0.073, 0.007], [0.055, -0.003], [0.028, -0.011], [0, -0.012]], [side * 0.19, 0, up], BRASS, 28, POLISHED);
    }
    a.lathe([[0.036, 0], [0.024, 0.012], [0.01, 0.019], [0, 0.021]], [-0.19, 0, 0.109], 0x7cc06a, 14, { smooth: 60 });
    for (const [x, size] of [[0.1, 1], [0.128, 0.8], [0.15, 0.62]] as const) turned(a, ([[0.013, 0], [0.013, 0.018], [0.005, 0.021], [0.004, 0.025], [0.008, 0.029], [0.006, 0.034], [0, 0.035]] as const).map(([r, z]) => [r * size, z * size] as const), [x, 0.055, 0.05], GILT, 14, POLISHED);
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
    a.tube([[0, 0, 0], [0.006, 0, 0.09]], 0.005, STEM, 5);
    for (const side of SIDES) a.ball(0.02, [side * 0.028, 0, 0.022], STEM, 1, { stretch: [1.5, 0.7, 0.4] });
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
