import { LANE, PIN } from "@t3-office/protocol/bowling";
import { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { APPROACH, CAPPING, MASK, PAIR_WIDTH } from "./hall.ts";
import { TIMBER, TONE } from "./palette.ts";

const FLAT: Vec = [-Math.PI / 2, 0, 0];
const BOARDS = 39;
const BOARD = (LANE.halfWidth * 2) / BOARDS;
const JOINTS = [0, 3.4, 9.8, LANE.deckEnd] as const;
const PROUD = 0.0012;

function boards(a: Carver, from: number, to: number, count: number, width: number, tone: number, height = 0): void {
  for (let i = 0; i < count; i += 1) {
    const shade = blend(tone, a.random() < 0.5 ? TIMBER.walnut : TONE.cream, 0.02 + a.random() * 0.1);
    a.quad(width + 0.0004, to - from, [(i - (count - 1) / 2) * width, (from + to) / 2, height], shade, { turn: FLAT });
  }
}

function dart(a: Carver, x: number, y: number, size: number): void {
  a.plate([[-size * 0.32, 0], [size * 0.32, 0], [0, size]], PROUD, [x, y, 0], TIMBER.dark);
}

function trough(a: Carver, x: number, from: number, to: number, depth: number, isRound: boolean): void {
  const half = (LANE.halfReach - LANE.halfWidth) / 2;
  const bends = isRound ? 8 : 1;
  const rim = (i: number): readonly [number, number] => {
    if (!isRound) return [i ? half : -half, -depth];
    const angle = Math.PI * (i / bends);
    return [-Math.cos(angle) * half, -Math.sin(angle) * depth];
  };
  for (let i = 0; i < bends; i += 1) {
    const [[x0, z0], [x1, z1]] = [rim(i), rim(i + 1)];
    a.quad(Math.hypot(x1 - x0, z1 - z0) + 0.001, to - from, [x + (x0 + x1) / 2, (from + to) / 2, (z0 + z1) / 2], isRound ? 0x59616d : 0x474d58, { turn: [-Math.PI / 2, -Math.atan2(z1 - z0, x1 - x0), 0] });
  }
}

function lane(): Carver {
  const a = new Carver(1301, 0.15);
  JOINTS.slice(1).forEach((to, i) => boards(a, JOINTS[i]!, to, BOARDS, BOARD, i === 1 ? TIMBER.pine : TIMBER.maple));
  a.box([LANE.halfWidth * 2, 0.034, PROUD], [0, 0, PROUD / 2], TONE.ink);
  for (let i = -3; i <= 3; i += 1) dart(a, i * BOARD * 5, 3 + (3 - Math.abs(i)) * 0.24, 0.13);
  for (const i of [-14, -11, -8, -5, 5, 8, 11, 14]) a.cylinder(0.009, PROUD, [i * BOARD, 1.5, 0], TIMBER.dark, 0, 8);
  for (const side of [-1, 1]) {
    const x = side * (LANE.halfReach + LANE.halfWidth) / 2;
    trough(a, x, 0, LANE.headPin - 0.5, 0.075, true);
    trough(a, x, LANE.headPin - 0.5, LANE.deckEnd, LANE.gutterDepth, false);
    a.quad(LANE.deckEnd, 0.05, [side * LANE.halfWidth, LANE.deckEnd / 2, -0.025], TIMBER.honey, { turn: [0, 0, Math.PI / 2] });
  }
  a.quad(LANE.halfWidth * 2, -LANE.pitFloor, [0, LANE.deckEnd, LANE.pitFloor / 2], TIMBER.walnut);
  a.quad(LANE.halfReach * 2, LANE.cushion - LANE.deckEnd + 0.1, [0, (LANE.cushion + LANE.deckEnd) / 2, LANE.pitFloor], TONE.rubber, { turn: FLAT });
  const curtain = MASK.foot + 0.1 - LANE.pitFloor;
  for (let i = 0; i < 12; i += 1) a.quad(LANE.halfReach / 6 + 0.02, curtain, [((i + 0.5) / 6 - 1) * LANE.halfReach, LANE.cushion + (i % 2) * 0.03, LANE.pitFloor + curtain / 2], i % 2 ? 0x5a2430 : 0x74303a);
  return a;
}

function capping(): Carver {
  const a = new Carver(1302, 0.2);
  const reach = LANE.headPin - 0.55;
  a.box([CAPPING, reach, 0.07], [0, reach / 2, 0.012], TIMBER.walnut, 0.018);
  a.box([0.05, reach - 0.16, 0.012], [0, reach / 2, 0.05], TONE.mustard, 0, { glow: true });
  return a;
}

function kickback(): Carver {
  const a = new Carver(1303, 0.3);
  const [from, to] = [LANE.headPin - 0.55, LANE.cushion + 0.2];
  a.box([CAPPING, to - from, 1.1], [0, (from + to) / 2, 0.3], TONE.night, 0.02);
  for (const side of [-1, 1]) a.box([0.008, to - from - 0.12, 0.5], [side * (CAPPING / 2 + 0.002), (from + to) / 2, 0.16], 0x566176);
  return a;
}

function approach(width: number): () => Carver {
  return () => {
    const a = new Carver(1304, 0.15);
    const count = Math.round(width / 0.055);
    boards(a, -APPROACH, 0, count, width / count, TIMBER.maple);
    for (const lane of [-1, 1]) {
      const x = lane * (LANE.halfReach + CAPPING / 2);
      for (const y of [-0.12, -2.4, -3.1]) for (let i = -3; i <= 3; i += 1) a.cylinder(0.011, PROUD, [x + i * BOARD * 5, y, 0], TIMBER.dark, 0, 8);
    }
    a.box([width, 0.05, PROUD], [0, -APPROACH + 0.025, PROUD / 2], TIMBER.walnut);
    return a;
  };
}

function pin(): Carver {
  const a = new Carver(1305, 0.1);
  const at = (height: number): number => {
    const above = PIN.profile.findIndex(([h]) => h >= height);
    const [[h0, r0], [h1, r1]] = [PIN.profile[Math.max(0, above - 1)]!, PIN.profile[Math.max(1, above)]!];
    return r0 + ((r1 - r0) * (height - h0)) / (h1 - h0);
  };
  a.lathe(PIN.profile.map(([height, radius]) => [radius, height - PIN.centre] as const), [0, 0, 0], TONE.pin, 20, { smooth: 70 });
  for (const height of [0.262, 0.287]) {
    a.lathe([[at(height - 0.0065) + 0.0008, 0], [at(height) + 0.0011, 0.0065], [at(height + 0.0065) + 0.0008, 0.013]], [0, 0, height - 0.0065 - PIN.centre], 0xc93a32, 20, { isOpen: true, smooth: 70 });
  }
  return a;
}

function mask(width: number): () => Carver {
  return () => {
    const a = new Carver(1306, 0.2);
    const [w, h] = [width / 2, MASK.height];
    a.box([width, 0.16, h], [0, 0.1, h / 2], TONE.night, 0.01);
    const lit = (outline: readonly (readonly [number, number])[], layer: number, color: number) => a.plate(outline, 0.008, [0, 0.02 - layer * 0.009, 0], color, 0, { turn: [Math.PI / 2, 0, 0], glow: true });
    const strip = (heights: (share: number) => number, layer: number, color: number) => {
      const spots = 40;
      const top = Array.from({ length: spots + 1 }, (_, i) => [-w + (width * i) / spots, heights(i / spots)] as const);
      for (let i = 0; i < spots; i += 1) lit([[top[i]![0], 0.02], [top[i + 1]![0], 0.02], top[i + 1]!, top[i]!], layer, color);
    };
    const bands = [0x24365f, 0x3b4a7c, 0x8a5a83, 0xd9706a, 0xf0a052];
    bands.forEach((color, i) => {
      const [low, high] = [h - 0.02 - (i + 1) * 0.21, h - 0.02 - i * 0.21];
      lit([[-w, low], [w, low], [w, high], [-w, high]], 0, color);
    });
    const round = (x: number, z: number, radius: number, layer: number, color: number) => lit(Array.from({ length: 28 }, (_, i) => [x + Math.cos((i / 28) * Math.PI * 2) * radius, z + Math.sin((i / 28) * Math.PI * 2) * radius] as const), layer, color);
    round(-0.7, 0.42, 0.4, 1, 0xf6b45c);
    round(-0.7, 0.42, 0.32, 2, 0xffd98a);
    strip((s) => 0.4 + 0.12 * Math.sin(s * 9.4 + 0.6) + 0.07 * Math.sin(s * 21), 3, 0x7a4a72);
    strip((s) => 0.27 + 0.09 * Math.sin(s * 12.1 + 2.2) + 0.05 * Math.sin(s * 30), 4, 0x46406f);
    for (let i = 0; i < 26; i += 1) {
      const [x, wide, tall] = [-w + (i + 0.5) * (width / 26), 0.12 + a.random() * 0.1, 0.12 + a.random() * 0.2];
      lit([[x - wide / 2, 0.02], [x + wide / 2, 0.02], [x + wide / 2, tall], [x, tall + wide * 0.42], [x - wide / 2, tall]], 5, 0x232c50);
      if (a.random() < 0.7) lit([[x - 0.018, tall * 0.5], [x + 0.018, tall * 0.5], [x + 0.018, tall * 0.5 + 0.045], [x - 0.018, tall * 0.5 + 0.045]], 6, 0xffd98a);
    }
    for (const z of [0, h]) a.box([width + 0.04, 0.22, 0.05], [0, 0.06, z], TIMBER.walnut, 0.012);
    return a;
  };
}

export const LANE_MODELS = {
  lane,
  capping,
  kickback,
  approach: approach(PAIR_WIDTH),
  pin,
  mask: mask(MASK.width),
} as const;
