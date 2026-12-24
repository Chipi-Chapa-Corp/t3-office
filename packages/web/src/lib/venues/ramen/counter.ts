import { Carver } from "../../world/carver.ts";
import { blend, CHROME_CODE, LACQUER_CODE, LAMP_CODES, type Vec } from "../../world/sculptor.ts";
import { any, BRASS, IRON } from "../../world/shopJoinery.ts";
import { GLOSSY } from "../kitchen/ingredients.ts";
import { every, sweep, trackAround } from "../kitchen/sweep.ts";
import { COUNTER, STOOL_HEIGHT, STOOL_RING } from "./sizes.ts";

const TAU = Math.PI * 2;
const HINOKI = [0xc9965c, 0xbf8b50, 0xd3a36a] as const;
const HINOKI_EDGE = 0xa06c3a;
const CHARRED = [0x37302e, 0x2d2829, 0x423734, 0x322b2b] as const;
export const GLAZE = [0x24486a, 0x2c5a7c, 0x1f3f60, 0x35688a, 0x285270] as const;
const STEEL = 0xc3c9cc;
const RED = 0xb5382a;
const WORKTOP = 0.3;
const FROM_THE_STREET: Vec = [0, -1000, 0];

export function fingerTiles(a: Carver, track: ReturnType<typeof trackAround>, [low, high]: readonly [number, number], rows: number, step: number): void {
  const height = (high - low) / rows;
  every(track, step, ([x, y], turn, i) => {
    for (let row = 0; row < rows; row += 1) {
      const color = blend(any(a, GLAZE), 0x4f93a8, a.random() ** 4);
      a.quad(step * 0.86, height * 0.93, [x + Math.sin(turn) * 0.008, y - Math.cos(turn) * 0.008, low + (row + 0.5) * height], color, { code: LACQUER_CODE, turn: [(a.random() - 0.5) * 0.09, 0, turn + (a.random() - 0.5) * 0.12 + (i % 2) * 0.02] });
    }
  });
}

export const counter = (): Carver => {
  const a = new Carver(1301, 0.45);
  const { corners, radius, top, depth, ledge } = COUNTER;
  const track = trackAround(corners, radius, false, 6);
  const boards = [0, 0.15, 0.31, depth] as const;
  sweep(a, track, [[-0.12, 0.1], [-0.12, top - 0.05]], () => ({ color: 0x1f1b1c }));
  sweep(a, track, [[-0.05, 0], [-0.05, 0.12], [-0.13, 0.12]], () => ({ color: 0x241f20 }));
  every(track, 0.15, ([x, y], turn) => {
    const out = -0.092 - a.random() * 0.014;
    a.quad(0.138, top - 0.18, [x + Math.sin(turn) * out, y - Math.cos(turn) * out, 0.12 + (top - 0.18) / 2], any(a, CHARRED), { turn: [0, 0, turn] });
  });
  for (let board = 0; board < 3; board += 1) {
    const [from, to] = [-boards[board]!, -boards[board + 1]!];
    const tone = HINOKI[board]!;
    const profile = board === 0
      ? [[-0.1, top - 0.058], [-0.018, top - 0.058], [0, top - 0.04], [0, top - 0.016], [-0.016, top], [to + 0.002, top], [to + 0.002, top - 0.004]] as const
      : [[from, top - 0.004], [from - 0.002, top], [to + 0.002, top], [to + 0.002, top - 0.004]] as const;
    sweep(a, track, profile, (row, column) => ({ color: board === 0 && column < 3 ? HINOKI_EDGE : blend(tone, HINOKI[(board + row) % 3]!, 0.35), code: LACQUER_CODE }), 50);
  }
  sweep(a, track, [[-ledge.from, top], [-ledge.from, ledge.top - 0.03]], () => ({ color: 0x18304a }));
  every(track, 0.088, ([x, y], turn) => {
    const out = -ledge.from + 0.006;
    a.quad(0.08, ledge.top - top - 0.036, [x + Math.sin(turn) * out, y - Math.cos(turn) * out, (ledge.top + top) / 2 - 0.013], any(a, GLAZE), { code: LACQUER_CODE, turn: [0, 0, turn + (a.random() - 0.5) * 0.14] });
  });
  sweep(a, track, [[-ledge.from + 0.03, ledge.top - 0.032], [-ledge.from + 0.03, ledge.top - 0.006], [-ledge.from + 0.022, ledge.top], [-ledge.to - 0.022, ledge.top], [-ledge.to - 0.03, ledge.top - 0.006], [-ledge.to - 0.03, ledge.top - 0.032], [-ledge.from + 0.03, ledge.top - 0.032]], (_, column) => ({ color: column === 2 ? HINOKI[1] : HINOKI_EDGE, code: LACQUER_CODE }), 50);
  sweep(a, track, [[-ledge.to, ledge.top - 0.03], [-ledge.to, 0.9], [-ledge.to - WORKTOP, 0.9], [-ledge.to - WORKTOP - 0.01, 0.86]], () => ({ color: STEEL, code: LACQUER_CODE }), 30, FROM_THE_STREET);
  sweep(a, track, [[-ledge.to - WORKTOP, 0.88], [-ledge.to - WORKTOP, 0.08]], () => ({ color: 0x8f979c }), 30, FROM_THE_STREET);
  every(track, 0.62, ([x, y], turn) => {
    const inner = -ledge.to - WORKTOP - 0.012;
    a.box([0.57, 0.014, 0.66], [x + Math.sin(turn) * inner, y - Math.cos(turn) * inner, 0.46], 0xa3b0b4, 0, { turn: [0, 0, turn] });
    a.box([0.3, 0.02, 0.018], [x + Math.sin(turn) * (inner - 0.016), y - Math.cos(turn) * (inner - 0.016), 0.72], 0xe3e7e8, 0, { turn: [0, 0, turn], code: CHROME_CODE });
  });
  const rail = track.stations.map(({ at: [x, y], out: [ox, oy] }): Vec => [x + ox * 0.1, y + oy * 0.1, 0.21]);
  a.tube(rail, 0.021, BRASS, 6, { code: CHROME_CODE });
  every(track, 1.1, ([x, y], turn) => a.box([0.018, 0.2, 0.018], [x + Math.sin(turn) * 0, y, 0.21], BRASS, 0, { turn: [0, 0, turn] }));
  const [endX, endY] = corners[0];
  a.box([0.96, 0.045, top - 0.02], [endX + 0.5, endY + 0.02, (top - 0.02) / 2], 0x2d2829, 0.01);
  a.box([0.5, 0.05, 0.075], [endX + 0.225, endY + 0.02, top - 0.035], HINOKI[1], 0.012, GLOSSY);
  a.box([0.34, 0.06, 0.05], [endX + 0.58, endY + 0.02, ledge.top - 0.02], HINOKI[1], 0.012, GLOSSY);
  return a;
};

export const stool = (): Carver => {
  const a = new Carver(1302, 0.3);
  const legs = 4;
  for (let i = 0; i < legs; i += 1) {
    const turn = (i / legs) * Math.PI * 2 + Math.PI / 4;
    const [x, y] = [Math.cos(turn), Math.sin(turn)];
    a.tube([[x * 0.2, y * 0.2, 0], [x * 0.165, y * 0.165, 0.32], [x * 0.115, y * 0.115, STOOL_HEIGHT - 0.075]], 0.019, 0x8a5a34, 7, { foot: 0x5f3b22 });
  }
  a.ring(0.172, 0.012, [0, 0, STOOL_RING - 0.012], BRASS, 20, 6);
  a.lathe([[0.1, 0], [0.17, 0.008], [0.182, 0.024], [0.176, 0.036]], [0, 0, STOOL_HEIGHT - 0.085], 0xb07a45, 22, { ...GLOSSY, isOpen: true });
  a.lathe([[0.172, 0], [0.19, 0.016], [0.186, 0.036], [0.15, 0.052], [0.05, 0.056], [0, 0.053]], [0, 0, STOOL_HEIGHT - 0.054], RED, 24, { smooth: 70, isOpen: true });
  a.ring(0.187, 0.0055, [0, 0, STOOL_HEIGHT - 0.026], 0x7e2219, 24, 5);
  a.ball(0.014, [0, 0, STOOL_HEIGHT], 0x7e2219, 1, { stretch: [1, 1, 0.5] });
  return a;
};

export const LANTERN = { warm: 4, moon: 8 } as const;
const TABLEWARE = 0.12;

const condimentTray = (): Carver => {
  const a = new Carver(1303, TABLEWARE);
  a.box([0.34, 0.13, 0.014], [0, 0, 0.007], 0x4a2f22, 0.005, GLOSSY);
  return a;
};

const chopstickJar = (): Carver => {
  const a = new Carver(1307, TABLEWARE);
  a.good("chopsticks", () => {
    a.lathe([[0.03, 0], [0.036, 0.004], [0.038, 0.1], [0.034, 0.104]], [0, 0, 0], 0x5c3a26, 12, { ...GLOSSY, isOpen: true });
    for (let i = 0; i < 8; i += 1) {
      const [x, y] = [Math.cos(i * 2.4), Math.sin(i * 2.4)];
      a.tube([[x * 0.012, y * 0.012, 0.016], [x * 0.029, y * 0.029, 0.2 + (i % 3) * 0.008]], 0.0036, i % 4 === 0 ? RED : 0xd9a866, 4);
    }
  });
  return a;
};

const sauceBottle = (): Carver => {
  const a = new Carver(1308, TABLEWARE);
  a.good("sauce", () => {
    a.lathe([[0.029, 0], [0.032, 0.007], [0.032, 0.09], [0.016, 0.12], [0.014, 0.136]], [0, 0, 0], 0xffffff, 14, { smooth: 80, paint: true, isOpen: true });
    a.lathe([[0.019, 0], [0.02, 0.014], [0.011, 0.026], [0, 0.0275]], [0, 0, 0.1335], RED, 12, { ...GLOSSY, isOpen: true });
    a.box([0.036, 0.002, 0.044], [0, -0.0315, 0.05], 0xf4ead2);
  });
  return a;
};

const chiliPot = (): Carver => {
  const a = new Carver(1309, TABLEWARE);
  a.good("chili", () => {
    a.lathe([[0.022, 0], [0.036, 0.012], [0.037, 0.04], [0.031, 0.046], [0.03, 0.036]], [0, 0, 0], 0xf0e6d2, 14, { ...GLOSSY, isOpen: true });
    a.lathe([[0.031, 0], [0.018, 0.014], [0, 0.017]], [0, 0, 0.036], 0xa92318, 12, { ...GLOSSY, isOpen: true });
    a.tube([[0.008, 0.004, 0.046], [0.028, 0.03, 0.106]], 0.003, 0xd9a866, 4);
  });
  return a;
};

const pepperShaker = (): Carver => {
  const a = new Carver(1310, TABLEWARE);
  a.good("shaker", () => a.lathe([[0.02, 0], [0.025, 0.05], [0.02, 0.062], [0.01, 0.07], [0, 0.071]], [0, 0, 0], 0xd8c9a4, 12, { ...GLOSSY, isOpen: true }));
  return a;
};

const placeMat = (): Carver => {
  const a = new Carver(1304, 0.1);
  a.box([0.4, 0.28, 0.006], [0, 0, 0.003], 0x35483f, 0, GLOSSY);
  for (let i = 0; i < 9; i += 1) a.quad(0.396, 0.006, [0, -0.12 + i * 0.03, 0.0066], 0x4b6154, { turn: [-Math.PI / 2, 0, 0] });
  for (const y of [-0.139, 0.139]) a.box([0.41, 0.012, 0.014], [0, y, 0.007], 0x22302a, 0.003, GLOSSY);
  a.box([0.05, 0.02, 0.012], [0.165, -0.085, 0.012], 0xf3e6cd, 0.004, GLOSSY);
  return a;
};

const chopsticks = (): Carver => {
  const a = new Carver(1311, 0.05);
  for (const y of [-0.004, 0.006]) a.tube([[y, -0.115, 0.008], [y * 2.2, 0.112, 0]], 0.0034, 0xb8402c, 5, GLOSSY);
  return a;
};

const spoon = (): Carver => {
  const a = new Carver(1305, 0.05);
  a.good("spoon", () => {
    a.ball(0.03, [0, 0, 0.012], 0xb23a2a, 2, { ...GLOSSY, stretch: [0.85, 1.25, 0.34] });
    a.ball(0.026, [0, 0, 0.0165], 0xf3e6cd, 2, { ...GLOSSY, stretch: [0.84, 1.25, 0.28] });
    a.tube([[0, 0.032, 0.014], [0, 0.07, 0.024], [0, 0.115, 0.036]], 0.0075, 0xb23a2a, 7, GLOSSY);
  });
  return a;
};

export const lantern = (): Carver => {
  const a = new Carver(1306, 0);
  a.box([0.01, 0.01, 0.42], [0, 0, -0.21], IRON);
  const ribs = 9;
  const profile = Array.from({ length: ribs * 2 + 1 }, (_, i): [number, number] => {
    const t = i / (ribs * 2);
    return [0.082 + 0.082 * Math.sin(Math.PI * (0.06 + t * 0.88)) ** 0.62 - (i % 2 ? 0 : 0.0065), t * 0.38];
  });
  a.lathe(profile, [0, 0, -0.84], 0xe2482c, 18, { smooth: 20, code: LAMP_CODES.left, foot: 0xf47a3a, isOpen: true });
  for (let i = 0; i < 4; i += 1) a.lathe([[0.062, 0], [0.05, 0.009], [0, 0.013]], [Math.sin((i / 4) * TAU) * 0.157, -Math.cos((i / 4) * TAU) * 0.157, -0.65], 0xf0cfa0, 10, { code: LAMP_CODES.right, turn: [Math.PI / 2, 0, (i / 4) * TAU], isOpen: true });
  for (const z of [-0.868, -0.468]) a.cylinder(0.098, 0.03, [0, 0, z], 0x1f1a1a, 0.005, 16, GLOSSY);
  a.box([0.014, 0.014, 0.13], [0, 0, -0.93], 0xd9a03f, 0.004);
  return a;
};

export const TABLE = {
  place_mat: placeMat,
  chopsticks,
  spoon,
  condiment_tray: condimentTray,
  chopstick_jar: chopstickJar,
  sauce_bottle: sauceBottle,
  chili_pot: chiliPot,
  pepper_shaker: pepperShaker,
} as const;
