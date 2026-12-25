import { Carver } from "../carver.ts";
import type { Skin } from "../mesh.ts";
import { blend, GLOW_CODE, type Vec } from "../sculptor.ts";
import { any, SIDES, TAU, UP } from "../shopJoinery.ts";
import { ribbon } from "./joinery.ts";

const RUNE: Skin = { color: 0xff7a2a, code: GLOW_CODE };
const [BARK, ROOT, PITCH, FORGED, RIVET] = [0x6d5138, 0x57402c, 0x3f2f22, 0x444b55, 0x7f8791] as const;
const STONES = [0x7a7d7e, 0x6a6d6e, 0x888b8a] as const;
const [MOSS, LICHEN] = [0x5d7a38, 0x8a9a55] as const;
const MIDDLE = 1.36;
const RADIUS = 1.025;
const BANDS = 6;

type Glyph = readonly (readonly (readonly [number, number])[])[];

const FUTHARK: readonly Glyph[] = [
  [[[-0.2, -0.5], [-0.2, 0.5]], [[-0.2, 0.45], [0.25, 0.15]], [[-0.2, 0.15], [0.25, -0.15]]],
  [[[-0.2, -0.5], [-0.2, 0.5]], [[-0.2, 0.3], [0.2, 0], [-0.2, -0.3]]],
  [[[0, -0.5], [0, 0.5]], [[-0.25, 0.2], [0, 0.5], [0.25, 0.2]]],
  [[[-0.25, -0.5], [-0.25, 0.5], [0.25, 0.1], [0.25, -0.5]]],
  [[[0.2, 0.5], [-0.2, 0.15], [0.2, -0.15], [-0.2, -0.5]]],
  [[[-0.25, -0.5], [0.25, 0.5]], [[-0.25, 0.5], [0.25, -0.5]]],
  [[[-0.25, -0.5], [0.12, 0.08], [0, 0.3], [-0.12, 0.08], [0.25, -0.5]]],
  [[[-0.22, -0.5], [-0.22, 0.5], [0.22, 0.2], [-0.22, 0], [0.22, -0.5]]],
];

function rune(a: Carver, glyph: number, size: number, width: number, at: Vec, turn: Vec = [0, 0, 0]): void {
  a.at(at, turn, () => {
    for (const stroke of FUTHARK[glyph % FUTHARK.length]!) ribbon(a, stroke.map(([x, z]) => [x * size, z * size] as const), width, RUNE);
  });
}

function strand(a: Carver, phase: number, coil: number, thick: number, twists: number, color: number): void {
  const [around, sides] = [27, 6];
  const rows = Array.from({ length: around + 1 }, (_, i) => {
    const angle = (i / around) * TAU;
    const lead = angle * twists + phase;
    const swell = thick * (0.92 + 0.08 * Math.sin(angle * 3 + phase * 2));
    return Array.from({ length: sides + 1 }, (__, k): Vec => {
      const spin = (k / sides) * TAU + lead;
      const reach = RADIUS + Math.cos(lead) * coil + Math.cos(spin) * swell;
      return [Math.cos(angle) * reach, Math.sin(lead) * coil + Math.sin(spin) * swell, MIDDLE + Math.sin(angle) * reach];
    });
  });
  a.sheet(rows, [0, 0, MIDDLE], () => ({ color }), 130);
}

function band(a: Carver, i: number): void {
  const angle = UP + ((i + 0.5) / BANDS) * TAU;
  a.at([Math.cos(angle) * RADIUS, 0, MIDDLE + Math.sin(angle) * RADIUS], [0, UP - angle, 0], () => {
    a.at([-0.07, 0, 0], [0, UP, 0], () => a.at([0, 0, 0], [0, 0, TAU / 16], () => a.lathe([[0.158, 0], [0.168, 0.07], [0.158, 0.14]], [0, 0, 0], FORGED, 8, { isOpen: true, smooth: 80 })));
    rune(a, i, 0.105, 0.018, [0, -0.171, 0]);
    for (const x of [-0.052, 0.052]) for (const z of [-0.045, 0.045]) a.quad(0.013, 0.013, [x, -0.168, z], RIVET);
  });
}

export function valheimPortal(): Carver {
  const a = new Carver(900, 0);
  strand(a, 0, 0.064, 0.082, 3, BARK);
  strand(a, Math.PI, 0.064, 0.082, 3, ROOT);
  for (let i = 0; i < BANDS; i += 1) band(a, i);
  a.at([0, 0, 0.085], [0, UP, 0], () => a.lathe([[0.1, -0.95], [0.115, -0.93], [0.105, 0], [0.115, 0.93], [0.1, 0.95]], [0, 0, 0], ROOT, 8, { smooth: 60 }));
  for (const y of SIDES) {
    a.at([0, y * 0.235, 0.09], [0, UP, y * 0.03], () => {
      a.lathe([[0.1, -0.8], [0.112, -0.78], [0.1, 0.1], [0.108, 0.8], [0.095, 0.82]], [0, 0, 0], BARK, 8, { smooth: 60, isOpen: true });
      for (const [end, z] of [[-1, -0.8], [1, 0.82]] as const) a.lathe([[0.1, 0], [0.0001, 0.002]], [0, 0, z], 0xa98a5f, 8, { isOpen: true, turn: [end < 0 ? Math.PI : 0, 0, 0] });
    });
  }
  a.mirrored(() => {
    a.at([1.16, 0.03, 0], [0, 0.1, 0], () => {
      a.lathe([[0.1, -0.05], [0.085, 0.5], [0.075, 1.25], [0.03, 1.62], [0.0001, 1.7]], [0, 0, 0], ROOT, 8, { smooth: 60, isOpen: true, foot: PITCH });
      a.lathe([[0.093, 0], [0.098, 0.012], [0.088, 0.07]], [0, 0, 0.95], FORGED, 8, { isOpen: true, smooth: 90 });
    });
  });
  for (const [x, y, size] of [[-1.2, -0.24, 0.17], [-1.02, 0.3, 0.14], [1.24, -0.2, 0.15], [1.05, 0.3, 0.17]] as const) {
    a.ball(size, [x, y, size * 0.4], any(a, STONES), 1, { stretch: [1.2, 1, 0.8], rough: 0.14 });
  }
  return a;
}

const FACE = { foot: 0.2, lean: 0.045 } as const;

function slab(a: Carver): void {
  const levels = [[-0.05, 0.44], [0.24, 0.45], [0.7, 0.44], [1.1, 0.42], [1.46, 0.405], [1.7, 0.345], [1.86, 0.25], [1.96, 0.12]] as const;
  const outline = [[-0.86, -1], [-1, -0.35], [-0.95, 0.55], [-0.55, 1], [0.5, 1.05], [0.96, 0.5], [1, -0.4], [0.86, -1]] as const;
  const isFace = (k: number) => k === 0 || k === outline.length - 1;
  const rows = levels.map(([z, wide], row) => outline.map(([x, y], k): Vec => {
    const [deep, chip] = [FACE.foot - FACE.lean * z, a.random() - 0.5];
    const back = Math.max(-1, y) * deep * (row === levels.length - 1 ? 0.8 : 1);
    return [x * wide * (isFace(k) ? 0.94 : 1) + chip * (isFace(k) ? 0.024 : 0.04), isFace(k) ? -deep : back + chip * 0.03, z + (isFace(k) ? 0 : chip * 0.05)];
  }));
  const tone = (row: number, k: number) => blend(STONES[(k * 2 + (row > 2 ? 1 : 0)) % 3]!, MOSS, row === 0 ? 0.2 : row === 1 ? 0.08 : 0);
  a.sheet(rows, [0, 0, 0.9], (row, k) => ({ color: tone(row, k) }), 30);
  a.sheet(rows.map((row) => [row[0]!, row.at(-1)!]), [0, 0, 0.9], (row) => ({ color: blend(STONES[2], MOSS, Math.max(0, 0.16 - row * 0.08)) }), 30);
  const crest = rows.at(-1)!;
  a.sheet([crest.slice(0, 4), crest.slice(4).toReversed()], [0, 0, 0.9], () => ({ color: STONES[2] }), 30);
}

const archAt = (t: number, inset: number): readonly [number, number] => {
  const [half, spring, foot] = [0.34 - inset, 1.27, 0.42];
  const leg = (spring - foot) / (2 * (spring - foot) + Math.PI * 0.42);
  if (t < leg) return [-half, foot + (spring - foot) * (t / leg)];
  if (t > 1 - leg) return [half, foot + (spring - foot) * ((1 - t) / leg)];
  const angle = Math.PI * (1 - (t - leg) / (1 - 2 * leg));
  return [Math.cos(angle) * half, spring + Math.sin(angle) * (0.4 - inset)];
};

export function valheimRunestone(): Carver {
  const a = new Carver(901, 0);
  slab(a);
  a.at([0, -FACE.foot - 0.006, 0], [-Math.atan(FACE.lean), 0, 0], () => {
    for (const inset of [0, 0.105]) ribbon(a, Array.from({ length: 21 }, (_, i) => archAt(i / 20, inset)), 0.015, RUNE);
    for (let i = 0; i < 13; i += 1) {
      const t = (i + 0.5) / 13;
      const [[x, z], [fromX, fromZ], [toX, toZ]] = [archAt(t, 0.0525), archAt(t - 0.01, 0.0525), archAt(t + 0.01, 0.0525)];
      rune(a, i * 3 + 1, 0.07, 0.012, [x, 0, z], [0, -Math.atan2(toZ - fromZ, toX - fromX), 0]);
    }
    for (let i = 0; i < 4; i += 1) {
      a.at([0, 0, 1.16], [0, (i * Math.PI) / 4, 0], () => {
        ribbon(a, [[0, -0.2], [0, 0.2]], 0.017, RUNE);
        for (const end of SIDES) ribbon(a, [[-0.042, end * 0.2], [0, end * 0.155], [0.042, end * 0.2]], 0.014, RUNE);
      });
    }
    for (const [i, x] of [-0.13, 0, 0.13].entries()) rune(a, i * 2, 0.15, 0.02, [x, 0, 0.72]);
  });
  for (const [x, y, z, size, color] of [[-0.42, -0.14, 0.02, 0.1, MOSS], [0.4, -0.15, 0.01, 0.12, STONES[1]], [0.45, 0.1, 0.02, 0.1, MOSS], [-0.46, 0.12, 0.02, 0.13, STONES[0]], [0.12, -0.24, 0, 0.07, LICHEN], [0.03, 0.05, 1.955, 0.07, MOSS]] as const) {
    a.ball(size, [x, y, z], color, 1, { stretch: [1.35, 1, 0.55], rough: 0.12 });
  }
  return a;
}
