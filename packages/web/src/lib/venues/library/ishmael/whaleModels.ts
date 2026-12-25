import { Carver } from "../../../world/carver.ts";
import { blend, type Vec } from "../../../world/sculptor.ts";
import { EYE } from "./watch.ts";

const HIDE = { back: 0xdedbd0, belly: 0xf3efe2, scar: 0xa9a69c, mouth: 0xc9a49a } as const;
const TAU = Math.PI * 2;
const RING = 36;
const BETWEEN = 2;
const BODY: readonly (readonly [ahead: number, wide: number, tall: number, up: number])[] = [
  [10.9, 0.02, 0.02, 0.2], [10.85, 0.75, 0.9, 0.2], [10.5, 1.2, 1.5, 0.2], [9.4, 1.5, 1.95, 0.15], [7.4, 1.72, 2.1, 0.1],
  [5.2, 1.95, 2.15, 0], [2.6, 2.1, 2.1, -0.05], [0, 2, 1.95, -0.05], [-2.6, 1.65, 1.65, 0], [-5, 1.1, 1.2, 0.1], [-7, 0.6, 0.8, 0.15], [-8.4, 0.3, 0.55, 0.2],
];

type Slice = (typeof BODY)[number];

function smoothed(): Slice[] {
  const near = (i: number) => BODY[Math.max(0, Math.min(BODY.length - 1, i))]!;
  return BODY.flatMap((slice, i): Slice[] => {
    if (i === BODY.length - 1) return [slice];
    const [before, next, after] = [near(i - 1), near(i + 1), near(i + 2)];
    return Array.from({ length: BETWEEN }, (_, step): Slice => {
      const t = step / BETWEEN;
      const at = (axis: 0 | 1 | 2 | 3) => 0.5 * (2 * slice[axis] + (next[axis] - before[axis]) * t + (2 * before[axis] - 5 * slice[axis] + 4 * next[axis] - after[axis]) * t ** 2 + (3 * slice[axis] - before[axis] - 3 * next[axis] + after[axis]) * t ** 3);
      return [at(0), Math.max(0.02, at(1)), Math.max(0.02, at(2)), at(3)];
    });
  });
}

function body(): Carver {
  const a = new Carver(1501, 0);
  const rows = smoothed().map(([ahead, wide, tall, up]) =>
    Array.from({ length: RING + 1 }, (_, i): Vec => {
      const angle = (i / RING) * TAU;
      const knuckle = ahead < -1 && ahead > -7 && Math.sin(angle) > 0.95 ? 0.14 : 0;
      return [Math.cos(angle) * wide, ahead, up + Math.sin(angle) * tall + knuckle];
    }),
  );
  a.sheet(rows, [0, 0, 0], (row, column) => {
    const low = Math.sin(((column + 0.5) / RING) * TAU);
    return { color: blend(blend(HIDE.back, HIDE.belly, 0.5 - low), HIDE.scar, 0.06 + 0.05 * Math.sin(row * 1.7 + column * 0.9) * Math.sin(column * 0.55 - row * 0.4)) };
  }, 80);
  a.mirrored(() => {
    a.ball(1.5, [2.2, 1.6, -1.35], HIDE.back, 2, { stretch: [0.62, 1, 0.14], turn: [0.3, 0.55, 0.5], smooth: 80 });
    for (const [reach, thick, off] of [[0.27, 0.045, 0.03], [0.35, 0.03, 0.06], [0.42, 0.022, 0.09]] as const) a.ring(reach, thick, [EYE.across - off, EYE.ahead, EYE.up], blend(HIDE.scar, HIDE.back, reach), 22, 7, [0, Math.PI / 2, 0]);
    for (const [ahead, up, long] of [[6.3, -0.1, 0.9], [4.6, 0.3, 1.3], [5.1, -1.1, 0.8]] as const) {
      a.tube(Array.from({ length: 5 }, (_, i): Vec => [Math.sqrt(1 - ((up - i * 0.06) / 2.16) ** 2) * 1.95 - 0.02, ahead - (i / 4) * long, up - i * 0.06]), 0.03, HIDE.scar, 4);
    }
  });
  a.tube([[0, 10, -2.02], [0, 8.4, -2.2], [0, 6.2, -2.14], [0.05, 5.4, -2.08]], 0.22, HIDE.belly, 8, { smooth: 60 });
  a.at([0.6, 3.4, 2.02], [0.5, 0.35, 0], () => {
    a.tube([[0, 0, -0.3], [0, 0.1, 0.5], [0.16, 0.34, 1]], 0.03, 0x4a3a2c, 5);
    a.tube([[0.16, 0.34, 1], [0.7, -0.3, 0.5], [0.95, -1.4, 0], [1.3, -2.6, -0.7]], 0.022, 0xb59a6a, 5);
  });
  return a;
}

function tail(): Carver {
  const a = new Carver(1502, 0);
  a.lathe([[0.3, 0], [0.24, 0.6], [0.2, 1.3], [0, 1.5]], [0, 0.3, 0], HIDE.back, 12, { turn: [Math.PI / 2, 0, 0], stretch: [1, 1.7, 1], smooth: 70 });
  a.mirrored(() => {
    a.plate([[0, -0.55], [0.9, -0.85], [2.1, -1.75], [2.75, -2.55], [2.2, -2.45], [1.1, -2.15], [0.12, -1.72], [0, -1.8]], 0.16, [0, 0, -0.08], HIDE.back, 0.06);
  });
  return a;
}

function eye(): Carver {
  const a = new Carver(1503, 0);
  a.ball(0.23, [0, 0, 0], 0x2a1d18, 3, { smooth: 90 });
  a.at([0, -0.2, 0], [Math.PI / 2, 0, 0], () => {
    a.ring(0.075, 0.022, [0, 0, 0.012], 0xc98a45, 24, 7);
    for (let i = 0; i < 18; i += 1) a.tube([[Math.cos((i / 18) * TAU) * 0.058, Math.sin((i / 18) * TAU) * 0.058, 0.03], [Math.cos((i / 18) * TAU) * 0.092, Math.sin((i / 18) * TAU) * 0.092, 0.024]], 0.0035, i % 2 ? 0xe9b56c : 0x7a4d22, 4);
    a.ball(0.02, [0.05, 0.05, 0.045], 0xfff5dd, 1, { glow: true });
  });
  return a;
}

function spout(): Carver {
  const a = new Carver(1504, 0);
  for (let i = 0; i < 34; i += 1) {
    const share = i / 33;
    const angle = a.random() * TAU;
    const wide = share ** 1.6 * 1.5 * a.random();
    a.ball(0.1 + share * 0.34, [Math.cos(angle) * wide, Math.sin(angle) * wide + share * 1.1, share * 4.6], 0xc9d9e6, 1, { smooth: 80 });
  }
  return a;
}

export const WHALE_MODELS = { ish_whale: body, ish_tail: tail, ish_eye: eye, ish_spout: spout };
