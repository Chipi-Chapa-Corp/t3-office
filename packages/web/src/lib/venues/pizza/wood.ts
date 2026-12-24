import { Carver } from "../../world/carver.ts";
import { blend, PAINT_CODE, type Vec } from "../../world/sculptor.ts";
import { any, BRASS, IRON } from "../../world/shopJoinery.ts";

const TAU = Math.PI * 2;
const SIDES = 14;
const HEART = 0xeacb98;
const RINGS = [1, 0.86, 0.84, 0.62, 0.6, 0.36, 0.34, 0.08] as const;
export const LOG = { length: 0.5, radius: 0.075 } as const;

const outline = (share: number, y: number): Vec[] => Array.from({ length: SIDES + 1 }, (_, i) => {
  const angle = (i / SIDES) * TAU;
  const away = LOG.radius * share * (1 + 0.06 * Math.sin(angle * 2 + 0.6) + 0.045 * Math.sin(angle * 5));
  return [Math.cos(angle) * away, y, Math.sin(angle) * away];
});

export const log = (): Carver => {
  const a = new Carver(1624, 0.15);
  const { length, radius } = LOG;
  a.sheet([outline(0.93, 0), outline(1, 0.012), outline(1.02, length * 0.4), outline(0.98, length - 0.012), outline(0.92, length)], [0, length / 2, 0], (line, column) => ({ color: blend(0xffffff, 0x6e6058, (column % 3 === 0 ? 0.5 : 0.1) + (line === 0 ? 0.25 : 0) + a.random() * 0.25), code: PAINT_CODE }), 50);
  for (const [y, toward] of [[0, 1000], [length, -1000]] as const) a.sheet(RINGS.map((share) => outline(share * 0.93, y)), [0, toward, 0], (line) => ({ color: line === 0 ? 0xb98d5c : blend(HEART, 0xb07f4b, line % 2 ? 0.75 : a.random() * 0.12) }), 20);
  a.quad(0.0045, radius * 0.75, [0.012, -0.001, radius * 0.42], 0x6d4a2e, { turn: [0, 0.3, 0] });
  return a;
};

export const woodRack = (): Carver => {
  const a = new Carver(1625, 0.4);
  const [wide, tall, deep] = [0.96, 1.5, 0.4];
  for (const x of [-wide / 2, wide / 2]) {
    a.box([0.045, 0.022, tall], [x, -deep / 2 + 0.011, tall / 2], IRON, 0.006);
    a.box([0.045, 0.022, tall], [x, deep / 2 - 0.011, tall / 2], IRON, 0.006);
    for (const z of [0.05, 0.5, 1, tall - 0.02]) a.box([0.03, deep, 0.022], [x, 0, z], IRON, 0.005);
    for (const z of [0.05, tall - 0.02]) a.cylinder(0.009, 0.006, [x, -deep / 2 - 0.004, z], BRASS, 0, 8, { turn: [Math.PI / 2, 0, 0] });
  }
  for (const y of [-deep / 2 + 0.03, 0, deep / 2 - 0.03]) a.box([wide, 0.03, 0.022], [0, y, 0.05], IRON, 0.005);
  a.box([wide + 0.05, deep + 0.03, 0.035], [0, 0, tall], 0x5c3f2c, 0.01);
  for (let i = 0; i < 4; i += 1) a.box([0.03 + a.random() * 0.05, 0.02, 0.008], [(a.random() - 0.5) * 0.8, (a.random() - 0.5) * 0.3, 0.006], any(a, [0x8a6846, 0xc79a66]), 0, { turn: [0, 0, a.random() * 3] });
  return a;
};
