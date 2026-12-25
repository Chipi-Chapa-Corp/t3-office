import { Carver, type Finish } from "../../world/carver.ts";
import { paper } from "../../world/paper.ts";
import { curved, GLOSSY, INK, POLISHED, screw } from "../../world/pieces/fittings.ts";
import { blend, CHROME_CODE, type Vec } from "../../world/sculptor.ts";
import { BRASS, LIT, SIDES, TAU, turned, UP } from "../../world/shopJoinery.ts";
import { DRUM, HINGE, PORTHOLE, SIGN, WASHERS, WASHERS_TOP, WHEEL } from "./sizes.ts";
import { CORAL, DRUM_STEEL, ENAMEL, HONEY, NAVY, PINE, POWDERS } from "./palette.ts";

const INWARD: Vec = [-UP, 0, 0];
const CHROME: Finish = { code: CHROME_CODE, smooth: 60 };
const ROUND = 48;
const LIFT = 0.002;
const [RUBBER, HOLE] = [0x4b545c, 0x57646c] as const;
type Profile = readonly (readonly [radius: number, up: number])[];
const closed = (profile: Profile): Profile => [...profile, profile[0]!];

function pierced(a: Carver, w: number, h: number, hole: number, up: number, y: number, color: number, lip: number): void {
  const corners = SIDES.flatMap((x) => [-up, h - up].map((z) => (Math.atan2(z, (x * w) / 2) + TAU) % TAU));
  const angles = [...Array.from({ length: ROUND }, (_, i) => (i / ROUND) * TAU), ...corners].sort((p, q) => p - q);
  const full = [...angles, angles[0]!];
  const around = (radius: number, depth: number) => full.map((angle): Vec => [Math.cos(angle) * radius, depth, up + Math.sin(angle) * radius]);
  const edge = full.map((angle): Vec => {
    const [x, z] = [Math.cos(angle), Math.sin(angle)];
    const reach = Math.min(w / 2 / Math.max(1e-6, Math.abs(x)), (z > 0 ? h - up : up) / Math.max(1e-6, Math.abs(z)));
    return [x * reach, y, up + z * reach];
  });
  a.sheet([around(hole, y + lip), around(hole, y), edge], [0, y + 1, up], () => ({ color }));
}

export const MACHINES = {
  washer_front: () => {
    const a = new Carver(9011, 0.18);
    const { w, h } = WASHERS;
    const panel = h - 0.115;
    for (const side of SIDES) a.box([0.03, 0.12, h], [side * (w / 2 - 0.008), 0.055, h / 2], NAVY, 0.006);
    for (const z of [0.012, h - 0.012]) a.box([w, 0.12, 0.03], [0, 0.055, z], NAVY, 0.006);
    pierced(a, w - 0.03, h - 0.03, PORTHOLE.radius + 0.015, PORTHOLE.up, 0, ENAMEL, 0.09);
    a.at([0, 0, PORTHOLE.up], INWARD, () => {
      const r = PORTHOLE.radius;
      a.lathe(closed([[r + 0.034, 0.004], [r + 0.04, -0.009], [r + 0.052, -0.012], [r + 0.066, -0.009], [r + 0.072, 0.004]]), [0, 0, 0], blend(ENAMEL, 0xffffff, 0.35), ROUND, { ...GLOSSY, isOpen: true, smooth: 60 });
      a.lathe(closed([[r + 0.03, 0.02], [r + 0.035, -0.012], [r + 0.026, -0.025], [r + 0.012, -0.03], [r - 0.001, -0.026], [r - 0.004, -0.016], [r - 0.004, 0.034]]), [0, 0, 0], 0xffffff, ROUND, { ...CHROME, isOpen: true });
      a.lathe(closed([[r - 0.004, 0.03], [r - 0.03, 0.036], [r - 0.04, 0.047], [r - 0.034, 0.058], [r - 0.018, 0.062], [r - 0.024, 0.074], [r - 0.012, 0.09], [r + 0.004, 0.09]]), [0, 0, 0], RUBBER, ROUND, { isOpen: true, smooth: 60 });
    });
    a.at([0, 0.075, PORTHOLE.up], INWARD, () => a.lathe(closed([[PORTHOLE.radius + 0.004, 0], [PORTHOLE.radius + 0.03, 0.02], [PORTHOLE.radius + 0.03, 0]]), [0, 0, 0], 0x9fe6e0, ROUND, { isOpen: true, glow: true }));

    a.box([w - 0.03, 0.045, 0.17], [0, -0.01, panel], PINE, 0.014, GLOSSY);
    a.box([w - 0.07, 0.004, 0.0045], [0, -0.033, panel - 0.068], BRASS, 0.001, POLISHED);
    a.at([-0.3, -0.0325, panel], INWARD, () => {
      a.lathe([[0.056, 0.001], [0.056, -0.004], [0.052, -0.007], [0.046, -0.006]], [0, 0, 0], 0xffffff, 26, { ...CHROME, isOpen: true });
      a.lathe([[0.044, 0], [0.044, -0.009], [0.041, -0.024], [0.036, -0.028], [0, -0.029]], [0, 0, 0], ENAMEL, 26, { ...GLOSSY, smooth: 40 });
    });
    a.box([0.015, 0.014, 0.074], [-0.3, -0.066, panel], ENAMEL, 0.006, { ...GLOSSY, turn: [0, 0.5, 0] });
    a.box([0.005, 0.003, 0.026], [-0.3 + 0.011, -0.0738, panel + 0.0195], CORAL, 0.001, { turn: [0, 0.5, 0] });
    for (let i = 0; i < 11; i += 1) {
      const angle = -2.35 + (i / 10) * 4.7;
      a.quad(0.0035, i % 5 ? 0.007 : 0.012, [-0.3 + Math.sin(angle) * 0.066, -0.0345, panel + Math.cos(angle) * 0.066], i > 7 ? CORAL : ENAMEL, { turn: [0, angle, 0] });
    }
    a.print("SUDS 900", 0.021, [-0.105, -0.0345, panel - 0.036], ENAMEL, [0, 0, 0], 0.0014);
    for (const [i, tone] of [CORAL, 0xf4c95a, 0x9fd8c0].entries()) {
      const x = -0.165 + i * 0.06;
      a.at([x, -0.0325, panel + 0.022], INWARD, () => {
        a.lathe([[0.0205, 0.001], [0.0205, -0.005], [0.0165, -0.0065], [0.0145, -0.004]], [0, 0, 0], 0xffffff, 14, { ...CHROME, isOpen: true });
        a.lathe([[0.0155, -0.003], [0.0125, -0.009], [0.007, -0.0125], [0, -0.0135]], [0, 0, 0], tone, 14, { ...GLOSSY, smooth: 70, isOpen: true });
      });
    }
    a.quad(0.292, 0.118, [0.272, -0.0345, panel], INK);
    a.box([0.28, 0.02, 0.106], [0.272, -0.0385, panel], ENAMEL, 0.007, GLOSSY);
    a.box([0.104, 0.004, 0.026], [0.215, -0.0482, panel + 0.012], INK, 0.0015);
    a.box([0.112, 0.013, 0.009], [0.215, -0.0525, panel + 0.0275], 0xffffff, 0.003, POLISHED);
    a.print("SOAP", 0.02, [0.345, -0.0498, panel + 0.012], PINE, [0, 0, 0], 0.0016);
    for (const [i, tone] of POWDERS.entries()) a.box([0.017, 0.002, 0.006], [0.322 + i * 0.023, -0.0492, panel - 0.018], tone);

    a.box([0.15, 0.007, 0.062], [0.35, -0.0025, 0.066], blend(ENAMEL, 0xffffff, 0.35), 0.003, GLOSSY);
    a.box([0.034, 0.003, 0.008], [0.35, -0.0065, 0.08], INK, 0.001);
    for (const x of SIDES) for (const z of [0.05, h - 0.235]) if (x < 0 || z > 0.5) screw(a, [x * (w / 2 - 0.05), 0, z], undefined, DRUM_STEEL);
    return a;
  },
  washer_drum: () => {
    const a = new Carver(9012, 0);
    const { radius, depth } = DRUM;
    a.at([0, 0, 0], INWARD, () => {
      turned(a, closed([[radius - 0.05, 0], [radius - 0.012, 0.018], [radius, 0.05], [radius, depth * 0.5 - 0.012], [radius - 0.007, depth * 0.5 - 0.006], [radius - 0.007, depth * 0.5 + 0.006], [radius, depth * 0.5 + 0.012], [radius, depth - 0.02], [radius - 0.02, depth], [0, depth + 0.02], [0, depth + 0.03], [radius + 0.012, depth + 0.012], [radius + 0.012, 0.045]]), [0, 0, 0], DRUM_STEEL, 40);
      a.lathe([[0.092, depth - 0.004], [0.09, depth - 0.02], [0.074, depth - 0.036], [0.046, depth - 0.044], [0, depth - 0.046]], [0, 0, 0], 0xffffff, 24, CHROME);
      for (let i = 0; i < 3; i += 1) {
        const angle = (i / 3) * TAU;
        a.at([Math.cos(angle + 0.5) * 0.052, Math.sin(angle + 0.5) * 0.052, depth - 0.044], [UP * 2, 0, 0], () => a.cylinder(0.0085, 0.006, [0, 0, 0], DRUM_STEEL, 0.0015, 6, POLISHED));
        a.at([0, 0, 0], [0, 0, angle], () => {
          a.box([0.1, 0.088, depth - 0.13], [radius - 0.03, 0, depth / 2 + 0.02], 0xeef2f4, 0.034, { ...GLOSSY, smooth: 70 });
          for (const z of [0.16, 0.26, 0.36]) a.lathe([[0.0085, 0], [0, 0.0005]], [radius - 0.0812, 0, z], HOLE, 7, { isOpen: true, turn: [0, -UP, 0] });
        });
      }
      for (const [count, r] of [[9, 0.125], [16, 0.18], [22, 0.236], [28, 0.292]] as const) {
        for (let i = 0; i < count; i += 1) {
          const angle = ((i + (count % 4) / 4) / count) * TAU;
          a.lathe([[0.0095, 0], [0, 0.0004]], [Math.cos(angle) * r, Math.sin(angle) * r, depth + 0.02 * (1 - r / (radius - 0.02)) - LIFT], HOLE, 7, { isOpen: true, turn: [UP * 2, 0, 0] });
        }
      }
    });
    return a;
  },
  washer_door: () => {
    const a = new Carver(9013, 0.06);
    const r = PORTHOLE.radius;
    a.at([HINGE, 0, 0], INWARD, () => {
      a.lathe(closed([[r - 0.055, 0.004], [r - 0.06, -0.02], [r - 0.052, -0.044], [r - 0.034, -0.058], [r - 0.012, -0.061], [r + 0.008, -0.053], [r + 0.02, -0.034], [r + 0.02, -0.012], [r + 0.01, 0]]), [0, 0, 0], CORAL, ROUND, { ...GLOSSY, smooth: 70, isOpen: true });
      a.lathe(closed([[r - 0.054, -0.036], [r - 0.066, -0.032], [r - 0.071, -0.016], [r - 0.066, 0.002], [r - 0.056, 0.004]]), [0, 0, 0], 0xffffff, ROUND, { ...CHROME, isOpen: true });
    });
    for (const [from, to, reach, thick] of [[1.95, 2.75, r - 0.115, 0.017], [1.75, 1.86, r - 0.115, 0.017], [2.1, 2.5, r - 0.15, 0.008]] as const) {
      const edge = (radius: number) => Array.from({ length: 9 }, (_, i): Vec => {
        const angle = from + ((to - from) * i) / 8;
        return [HINGE + Math.cos(angle) * radius, -0.02, Math.sin(angle) * radius];
      });
      paper(a, [edge(reach), edge(reach + thick)], () => ({ color: 0xfbfeff, code: GLOSSY.code }));
    }
    a.box([0.046, 0.018, 0.156], [0.022, -0.012, 0], DRUM_STEEL, 0.005, POLISHED);
    for (const z of [-0.0545, 0, 0.0545]) a.cylinder(0.0125, 0.046, [0, -0.026, z - 0.023], z === 0 ? 0xffffff : DRUM_STEEL, 0.003, 12, POLISHED);
    const grip = r * 2 + 0.03;
    a.box([0.046, 0.022, 0.148], [grip, -0.045, 0], ENAMEL, 0.008, GLOSSY);
    a.tube(curved([[grip + 0.004, -0.05, -0.058], [grip + 0.006, -0.079, -0.05], [grip + 0.007, -0.088, 0], [grip + 0.006, -0.079, 0.05], [grip + 0.004, -0.05, 0.058]], 3), 0.0105, 0xffffff, 9, CHROME);
    return a;
  },
  washer_wall: () => {
    const a = new Carver(9014, 0.5);
    const { columns, w, depth, plinth } = WASHERS;
    const [wide, tall] = [columns * w, WASHERS_TOP];
    a.box([wide + 0.16, depth - 0.04, plinth], [0, depth / 2 + 0.02, plinth / 2], NAVY, 0.01);
    for (const side of SIDES) a.box([0.08, depth, tall + 0.1], [side * (wide / 2 + 0.04), depth / 2, (tall + 0.1) / 2], PINE, 0.02);
    a.box([wide + 0.24, depth + 0.05, 0.07], [0, depth / 2, tall + 0.09], HONEY, 0.02);
    a.box([wide, 0.03, 0.05], [0, 0.015, tall + 0.028], PINE);
    a.box([wide - 0.3, 0.05, SIGN.tall], [0, depth - 0.1, SIGN.up], ENAMEL, 0.03);
    a.write("SIT DOWN AND WATCH", 0.2, [0, depth - 0.14, SIGN.up], PINE, [0, 0, 0], 0.016);
    for (const x of [-1.95, 1.95]) a.tube([[x, depth - 0.1, tall + 0.1], [x, depth - 0.1, SIGN.up]], 0.045, BRASS, 8);
    return a;
  },
  dryer_house: () => {
    const a = new Carver(9015, 0.5);
    const { radius, up, house } = WHEEL;
    const [w, h] = [2.84, 2.68];
    pierced(a, w, h, radius + 0.02, up, 0, PINE, 0.14);
    for (const side of SIDES) a.box([0.06, house, h], [side * (w / 2), house / 2, h / 2], PINE, 0.015);
    a.box([w + 0.12, house, 0.08], [0, house / 2, h + 0.03], HONEY, 0.02);
    a.at([0, -0.005, up], INWARD, () => a.lathe(closed([[radius + 0.02, 0.02], [radius + 0.02, -0.03], [radius + 0.075, -0.03], [radius + 0.095, 0.02]]), [0, 0, 0], BRASS, 48, { smooth: 40, isOpen: true }));
    for (let i = 0; i < 24; i += 1) {
      const angle = ((i + 0.5) / 24) * TAU;
      if (Math.sin(angle) > -0.93) a.ball(0.026, [Math.cos(angle) * (radius + 0.07), -0.045, up + Math.sin(angle) * (radius + 0.07)], 0xffc774, 1, LIT);
    }
    a.box([0.9, 0.24, 0.07], [0, -0.13, 0.035], HONEY, 0.02);
    return a;
  },
  dryer_wheel: () => {
    const a = new Carver(9016, 0);
    const { radius, depth } = WHEEL;
    const treads = 24;
    for (let i = 0; i < treads; i += 1) a.at([0, 0, 0], [0, (i / treads) * TAU, 0], () => a.box([(TAU * radius) / treads - 0.018, depth - 0.14, 0.035], [0, depth / 2 + 0.02, -radius + 0.02], i % 4 ? HONEY : 0xe3b578));
    for (const y of [0.05, depth - 0.02]) a.at([0, y, 0], INWARD, () => a.lathe(closed([[radius - 0.05, -0.02], [radius - 0.05, 0.02], [radius + 0.008, 0.02], [radius + 0.008, -0.02]]), [0, 0, 0], BRASS, 36, { smooth: 40, isOpen: true }));
    a.at([0, depth, 0], INWARD, () => {
      a.lathe([[radius, 0], [0, 0.01]], [0, 0, 0], 0x8c3a2c, 40);
      for (const [r, count, size] of [[0.35, 8, 0.05], [0.62, 14, 0.055], [0.9, 20, 0.05]] as const) for (let i = 0; i < count; i += 1) a.cylinder(size, 0.012, [Math.cos((i / count) * TAU) * r, Math.sin((i / count) * TAU) * r, -0.016], 0xffa24a, 0, 6, LIT);
      a.cylinder(0.14, 0.05, [0, 0, -0.05], BRASS, 0.02, 20);
    });
    return a;
  },
} as const;
