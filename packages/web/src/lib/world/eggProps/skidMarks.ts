import { Carver } from "../carver.ts";
import type { Vec } from "../sculptor.ts";
import { LIT, SIDES, UP } from "../shopJoinery.ts";
import { inscribe } from "./joinery.ts";

const [CHAR, SCORCH] = [0x14110f, 0x2c2520] as const;
const [HEART, TONGUE, EMBER] = [0xffc04a, 0xf4681c, 0xe8560f] as const;
const TRACK = 0.75;
const [HEAD, TAIL] = [-1.4, 3.2] as const;
const FIRES = [[2.38, 2.7], [2.78, 3.16]] as const;
const STEPS = 14;
const LICKS = 8;

function track(a: Carver, side: number): void {
  const rows = Array.from({ length: STEPS + 1 }, (_, i) => {
    const y = HEAD + ((TAIL - HEAD) * i) / STEPS;
    const ragged = (): number => (i === 0 || i === STEPS ? 0.018 : 0.054 + a.random() * 0.026);
    const [left, right] = [ragged(), ragged()];
    return [[-left * 1.35, 0.004], [-left, 0.006], [right, 0.006], [right * 1.35, 0.004]].map(([x, z]): Vec => [side * TRACK + x!, y, z!]);
  });
  a.sheet(rows, [side * TRACK, 1, -1], (_, k) => ({ color: k === 1 ? CHAR : SCORCH }), 180);
}

function fire(a: Carver, side: number, [from, to]: readonly [number, number]): void {
  const rows = Array.from({ length: LICKS + 1 }, (_, i) => {
    const swell = Math.sin((Math.PI * i) / LICKS);
    const high = 0.006 + swell * (i % 2 === 1 ? 0.085 + a.random() * 0.05 : 0.03);
    const wide = 0.008 + swell * 0.026;
    const y = from + ((to - from) * (i + (a.random() - 0.5) * 0.5)) / LICKS;
    const x = side * TRACK + (a.random() - 0.5) * 0.03;
    const sway = (a.random() - 0.5) * 0.05;
    return [[-wide, 0.004], [-wide * 0.8, high * 0.4], [sway, high], [wide * 0.8, high * 0.4], [wide, 0.004]].map(([out, z], k): Vec => [x + out!, k === 2 ? y + high * 0.3 : y, z!]);
  });
  a.sheet(rows, [side * TRACK, (from + to) / 2, 0], (_, k) => ({ color: k === 0 || k === 3 ? HEART : TONGUE, ...LIT }), 180);
}

function embers(a: Carver, side: number): void {
  for (const [, y] of FIRES) {
    a.lathe([[0.013, 0], [0.0001, 0.009]], [side * TRACK - 0.045 + a.random() * 0.02, y - 0.1 + a.random() * 0.06, 0.006], EMBER, 5, { ...LIT, isOpen: true, smooth: 130 });
  }
}

function droppedPlate(a: Carver): void {
  a.at([0.24, 2.86, 0.009], [0.035, 0.02, Math.PI + 0.42], () => {
    a.box([0.31, 0.155, 0.008], [0, 0, 0], 0xf6f3ea, 0.002);
    a.at([0, 0, 0.0065], [-UP, 0, 0], () => {
      a.quad(0.25, 0.014, [0, 0, 0.055], 0xd9581e);
      inscribe(a, "OUTATIME", 0.042, [0, 0, -0.008], { color: 0x2b4384 }, 0.008);
    });
  });
}

export function skidMarks(): Carver {
  const a = new Carver(906, 0);
  for (const side of SIDES) {
    track(a, side);
    for (const stretch of FIRES) fire(a, side, stretch);
    embers(a, side);
  }
  droppedPlate(a);
  return a;
}
