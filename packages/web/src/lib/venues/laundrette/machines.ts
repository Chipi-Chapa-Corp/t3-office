import { Carver, type Finish } from "../../world/carver.ts";
import { CHROME_CODE, type Vec } from "../../world/sculptor.ts";
import { BRASS, IRON, LIT, SIDES, TAU, turned, UP } from "../../world/shopJoinery.ts";
import { DRUM, HINGE, PORTHOLE, SIGN, WASHERS, WASHERS_TOP, WHEEL } from "./sizes.ts";
import { CORAL, DRUM_STEEL, ENAMEL, HONEY, NAVY, PINE } from "./palette.ts";

const INWARD: Vec = [-UP, 0, 0];
const CHROME: Finish = { code: CHROME_CODE, smooth: 60 };
const ROUND = 32;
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
    for (const side of SIDES) a.box([0.03, 0.12, h], [side * (w / 2 - 0.008), 0.055, h / 2], NAVY);
    for (const z of [0.012, h - 0.012]) a.box([w, 0.12, 0.03], [0, 0.055, z], NAVY);
    pierced(a, w - 0.03, h - 0.03, PORTHOLE.radius + 0.015, PORTHOLE.up, 0, ENAMEL, 0.09);
    a.box([w - 0.03, 0.045, 0.17], [0, -0.01, h - 0.115], PINE, 0.018);
    a.at([-0.27, -0.035, h - 0.115], INWARD, () => a.lathe([[0.052, 0], [0.052, -0.008], [0.04, -0.03], [0, -0.032]], [0, 0, 0], ENAMEL, 18, { smooth: 40 }));
    a.box([0.008, 0.008, 0.034], [-0.27, -0.07, h - 0.096], CORAL);
    for (const [i, tone] of [CORAL, 0xf4c95a, 0x9fd8c0].entries()) a.cylinder(0.019, 0.02, [-0.12 + i * 0.062, -0.03, h - 0.115], tone, 0.005, 12, { turn: [UP, 0, 0] });
    a.box([0.25, 0.014, 0.1], [0.25, -0.036, h - 0.115], ENAMEL, 0.006);
    a.box([0.09, 0.02, 0.018], [0.25, -0.05, h - 0.1], IRON, 0.006);
    for (const x of SIDES) for (const z of [0.05, h - 0.24]) a.cylinder(0.011, 0.008, [x * (w / 2 - 0.05), -0.002, z], DRUM_STEEL, 0.002, 8, { turn: [UP, 0, 0] });
    a.at([0, 0.075, PORTHOLE.up], INWARD, () => a.lathe(closed([[PORTHOLE.radius + 0.004, 0], [PORTHOLE.radius + 0.03, 0.02], [PORTHOLE.radius + 0.03, 0]]), [0, 0, 0], 0x9fe6e0, ROUND, { isOpen: true, glow: true }));
    a.at([0, 0, PORTHOLE.up], INWARD, () => {
      a.lathe(closed([[PORTHOLE.radius + 0.03, 0.02], [PORTHOLE.radius + 0.035, -0.012], [PORTHOLE.radius + 0.015, -0.03], [PORTHOLE.radius - 0.004, -0.02], [PORTHOLE.radius - 0.004, 0.09]]), [0, 0, 0], 0xffffff, ROUND, { ...CHROME, isOpen: true });
    });
    return a;
  },
  washer_drum: () => {
    const a = new Carver(9012, 0);
    const { radius, depth } = DRUM;
    a.at([0, 0, 0], INWARD, () => {
      turned(a, closed([[radius - 0.05, 0], [radius, 0.05], [radius, depth], [0, depth + 0.02], [0, depth + 0.03], [radius + 0.012, depth + 0.012], [radius + 0.012, 0.045]]), [0, 0, 0], DRUM_STEEL, 28);
      a.lathe([[0.075, depth - 0.03], [0.05, depth - 0.05], [0, depth - 0.055]], [0, 0, 0], 0xffffff, 14, CHROME);
      for (let i = 0; i < 3; i += 1) a.at([0, 0, 0], [0, 0, (i / 3) * TAU], () => a.box([0.09, 0.07, depth - 0.12], [radius - 0.03, 0, depth / 2 + 0.02], 0xeef2f4, 0.02));
      for (let ring = 0; ring < 3; ring += 1) {
        const count = 9 + ring * 7;
        for (let i = 0; i < count; i += 1) {
          const angle = (i / count) * TAU;
          const r = 0.13 + ring * 0.085;
          a.quad(0.022, 0.022, [Math.cos(angle) * r, Math.sin(angle) * r, depth - 0.004], 0x57646c, { turn: [UP, 0, angle] });
        }
      }
    });
    return a;
  },
  washer_door: () => {
    const a = new Carver(9013, 0.06);
    const r = PORTHOLE.radius;
    a.at([HINGE, 0, 0], INWARD, () => {
      a.lathe(closed([[r - 0.055, 0.004], [r - 0.06, -0.03], [r - 0.03, -0.055], [r + 0.01, -0.045], [r + 0.02, -0.02], [r + 0.01, 0]]), [0, 0, 0], CORAL, 32, { smooth: 50, isOpen: true });
    });
    a.box([0.05, 0.05, 0.13], [0.02, -0.025, 0], DRUM_STEEL, 0.012);
    a.box([0.055, 0.04, 0.12], [r * 2 + 0.03, -0.06, 0], ENAMEL, 0.014);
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
    a.at([0, -0.005, up], INWARD, () => a.lathe(closed([[radius + 0.02, 0.02], [radius + 0.02, -0.03], [radius + 0.1, -0.03], [radius + 0.13, 0.02]]), [0, 0, 0], BRASS, 48, { smooth: 40, isOpen: true }));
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
