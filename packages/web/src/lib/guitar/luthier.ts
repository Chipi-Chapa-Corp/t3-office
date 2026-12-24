import { Carver } from "../world/carver.ts";
import { blend } from "../world/sculptor.ts";
import { fretAt, GUITAR_MODELS, type GuitarModel, NECK_RISE, nutOf } from "./models.ts";

const UP = Math.PI / 2;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const IVORY = 0xf2e6cd;
const BLACK = 0x1d1a1c;
const CHROME = 0xc3c8cd;
const GOLD = 0xcfa24a;
const WOOD = { spruce: 0xe3b368, cedar: 0xb8733c, koa: 0xb06a35, painted: 0xffffff, burst: 0xd98a34 } as const;
const NECK_WOOD = 0x8a5533;
const BOARD = 0.006;
const HEAD_DROP = 0.016;
const SMOOTHING = 2;
const INLAID = [3, 5, 7, 9, 12, 15, 17] as const;

type Spot = readonly [number, number];

function rounded(points: readonly Spot[]): Spot[] {
  const at = (i: number) => points[(i + points.length) % points.length]!;
  return points.flatMap((_, i) => {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return Array.from({ length: SMOOTHING }, (__, k): Spot => {
      const t = k / SMOOTHING;
      const blended = (axis: 0 | 1) => 0.5 * (2 * b[axis] + (c[axis] - a[axis]) * t + (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t * t + (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * t ** 3);
      return [blended(0), blended(1)];
    });
  });
}

function shrunk(points: readonly Spot[], by: number): Spot[] {
  return points.map(([x, y], i) => {
    const [before, after] = [points[(i + points.length - 1) % points.length]!, points[(i + 1) % points.length]!];
    const [dx, dy] = [after[0] - before[0], after[1] - before[1]];
    const length = Math.hypot(dx, dy);
    return [x + (dy / length) * by, y - (dx / length) * by];
  });
}

function drawBody(a: Carver, { outline, depth, face, side }: GuitarModel): void {
  const edge = rounded(outline).toReversed();
  const isPainted = face === "painted";
  const isSolid = depth < 0.05;
  a.plate(edge, depth, [0, 0, -depth], side, isSolid ? 0.009 : 0.004, isPainted ? { paint: true, smooth: 60 } : { smooth: 60 });
  if (isPainted) return;
  const inner = (by: number) => shrunk(edge, -by);
  if (!isSolid) a.plate(inner(0.001), 0.0035, [0, 0, -0.0025], IVORY);
  a.plate(inner(isSolid ? 0.012 : 0.005), 0.0026, [0, 0, -0.001], face === "burst" ? blend(side, 0xb5482a, 0.55) : WOOD[face]);
  if (face !== "burst") return;
  a.plate(inner(0.028), 0.0024, [0, 0, 0], blend(WOOD.burst, 0xb5482a, 0.55));
  a.plate(inner(0.05), 0.0024, [0, 0, 0.0006], WOOD.burst);
}

function drawNeck(a: Carver, model: GuitarModel): void {
  const { neck: [atNut, atBody], frets, fretboard, joint, fittings } = model;
  const nut = nutOf(model);
  const end = fretAt(model, frets + 0.6);
  const widthAt = (x: number) => atNut + ((atBody - atNut) * (nut - x)) / (nut - end);
  const tapered = (from: number, to: number, extra = 0): Spot[] => [[from, -widthAt(from) - extra], [to, -widthAt(to) - extra], [to, widthAt(to) + extra], [from, widthAt(from) + extra]];
  a.plate(tapered(joint - 0.012, nut + 0.004, -0.002), NECK_RISE + 0.014, [0, 0, -0.018], NECK_WOOD, 0.006);
  a.plate(tapered(end, nut), BOARD, [0, 0, NECK_RISE - BOARD], fretboard, 0.001);
  a.box([0.006, widthAt(nut) * 2, BOARD + 0.004], [nut + 0.002, 0, NECK_RISE - BOARD / 2 + 0.001], IVORY);
  for (let fret = 1; fret <= frets; fret += 1) {
    const x = fretAt(model, fret);
    a.trim.box([0.0022, widthAt(x) * 1.96, 0.0018], [x, 0, NECK_RISE + 0.0004], CHROME);
  }
  if (fittings === "flat top" && model.voice === "classical") return;
  for (const fret of INLAID) {
    if (fret >= frets) continue;
    const x = (fretAt(model, fret) + fretAt(model, fret - 1)) / 2;
    const dots = fret === 12 ? [-0.4, 0.4] : [0];
    for (const spread of dots) a.trim.cylinder(0.0032, 0.0008, [x, spread * widthAt(x), NECK_RISE], fretboard === 0xd8b27a ? BLACK : IVORY, 0, 6);
  }
}

function drawHead(a: Carver, model: GuitarModel): void {
  const { head: [length, half], neck: [atNut], pegs: [left, right], fittings, voice } = model;
  const nut = nutOf(model);
  const isInline = right === 0;
  const isSlotted = voice === "classical";
  const wood = isInline ? 0xd8b27a : fittings === "arch top" ? BLACK : 0x4d2c1d;
  const outline: Spot[] = isInline
    ? [[0, -atNut], [length * 0.2, -half * 0.62], [length * 0.86, -half * 0.5], [length, -half * 0.12], [length * 0.96, half * 0.72], [length * 0.8, half * 1.12], [length * 0.14, half * 1.02], [0, atNut]]
    : [[0, -atNut], [length * 0.16, -half], [length * 0.94, -half * 1.12], [length, -half * 0.5], [length * 0.975, 0], [length, half * 0.5], [length * 0.94, half * 1.12], [length * 0.16, half], [0, atNut]];
  a.at([nut + 0.002, 0, NECK_RISE - HEAD_DROP], [0, 0.12, 0], () => {
    a.plate(outline, 0.014, [0, 0, -0.004], wood, 0.0015);
    if (isSlotted) for (const side of SIDES) a.box([length * 0.62, 0.011, 0.0008], [length * 0.54, side * half * 0.46, 0.0102], BLACK);
    for (const [count, side] of [[left, 1], [right, -1]] as const) {
      for (let i = 0; i < count; i += 1) {
        const x = length * (0.24 + (0.62 * (i + 0.2)) / Math.max(count - 0.6, 1));
        const y = side * half * (isInline ? 0.62 : 0.6);
        if (!isSlotted) a.trim.cylinder(0.0036, 0.011, [x, y, 0.009], CHROME, 0, 7);
        a.trim.cylinder(0.0022, 0.02, [x, side * half * 0.98, 0.002], CHROME, 0, 5, { turn: [-side * UP, 0, 0] });
        a.trim.ball(0.0085, [x, side * (half + 0.021), 0.002], fittings === "flat top" ? IVORY : CHROME, 1, { stretch: [1, 0.75, 0.55] });
      }
    }
  });
}

function drawStrings(a: Carver, model: GuitarModel): void {
  const { bridge, neck: [atNut, atBody], pegs: [left, right], head: [length, half], voice } = model;
  const count = left + right;
  const nut = nutOf(model);
  const isNylon = voice === "classical" || voice === "ukulele";
  for (let i = 0; i < count; i += 1) {
    const share = (i / (count - 1)) * 2 - 1;
    const thick = isNylon ? 0.0011 : (voice === "bass" ? 0.0017 : 0.0012) - (i / count) * 0.0005;
    const isLeft = right === 0 || i < left;
    const order = right === 0 ? i : isLeft ? left - 1 - i : i - left;
    const peg = nut + length * (0.24 + (0.62 * (order + 0.2)) / Math.max((isLeft ? left : right) - 0.6, 1));
    a.trim.tube(
      [
        [bridge, -share * atBody * 0.82, NECK_RISE + 0.004],
        [nut, -share * atNut * 0.8, NECK_RISE + 0.0025],
        [peg, (isLeft ? 1 : -1) * half * (right === 0 ? 0.62 : 0.6), NECK_RISE - 0.009 - (peg - nut) * 0.11],
      ],
      thick, isNylon ? IVORY : i < count - 2 ? GOLD : CHROME, 3,
    );
  }
}

function drawPickup(a: Carver, x: number, width: number, color: number, isDouble: boolean): void {
  a.box([isDouble ? 0.036 : 0.018, width, 0.009], [x, 0, 0.0045], color, 0.002);
  for (let i = 0; i < 6; i += 1) a.trim.cylinder(0.0022, 0.001, [x, (i / 5 - 0.5) * width * 0.72, 0.009], CHROME, 0, 5);
}

function drawFittings(a: Carver, model: GuitarModel): void {
  const { bridge, neck: [, atBody], fittings, voice, joint } = model;
  const reach = atBody * 1.9;
  if (fittings === "flat top") {
    const size = voice === "ukulele" ? 0.6 : 1;
    const hole = joint - 0.085 * size;
    a.cylinder(0.047 * size, 0.001, [hole, 0, 0.0015], voice === "classical" ? 0x8a3f2a : BLACK, 0, 24);
    a.cylinder(0.043 * size, 0.0012, [hole, 0, 0.0016], IVORY, 0, 24);
    a.cylinder(0.04 * size, 0.0016, [hole, 0, 0.0016], 0x140d0b, 0, 24);
    a.box([0.026 * size, reach * 1.9, 0.008], [bridge - 0.004, 0, 0.005], 0x2e1c17, 0.003);
    a.box([0.004, reach, 0.005], [bridge, 0, 0.01], IVORY);
    if (voice !== "dreadnought") return;
    for (let i = 0; i < 6; i += 1) a.trim.ball(0.0034, [bridge - 0.011, (i / 5 - 0.5) * reach * 0.82, 0.01], IVORY, 1);
    a.plate([[hole + 0.03, -0.046], [hole - 0.02, -0.052], [hole - 0.075, -0.05], [hole - 0.1, -0.078], [hole - 0.07, -0.108], [hole - 0.02, -0.1], [hole + 0.02, -0.078]], 0.0012, [0, 0, 0.0015], 0x3a1f1a);
    return;
  }
  a.box([0.03, reach * 1.25, 0.008], [bridge - 0.004, 0, 0.004], CHROME, 0.002);
  for (let i = 0; i < 6; i += 1) a.trim.box([0.012, 0.006, 0.005], [bridge, (i / 5 - 0.5) * reach * 0.9, 0.0105], CHROME, 0.001);
  if (fittings === "solid") {
    a.plate([[0.128, -0.034], [0.1, -0.09], [0.04, -0.092], [-0.03, -0.096], [-0.1, -0.12], [-0.13, -0.1], [-0.085, -0.05], [-0.085, 0.045], [0, 0.07], [0.07, 0.075], [0.128, 0.034]], 0.0022, [0, 0, 0], IVORY);
    for (const x of [0.075, 0.015, -0.055]) drawPickup(a, x, reach * 1.15, 0xfaf4e4, false);
    for (const [x, y] of [[-0.075, -0.085], [-0.1, -0.1], [-0.045, -0.078]] as const) a.cylinder(0.0085, 0.008, [x, y, 0.002], 0xfaf4e4, 0.001, 10);
    a.tube([[bridge - 0.008, -0.03, 0.006], [bridge + 0.01, -0.055, 0.022], [bridge + 0.1, -0.075, 0.026]], 0.0022, CHROME, 5);
    return;
  }
  const knobs = fittings === "bass" ? [[-0.05, -0.095], [-0.09, -0.112], [-0.13, -0.115]] as const : [[-0.09, -0.125], [-0.135, -0.13], [-0.115, -0.09], [-0.16, -0.095]] as const;
  for (const [x, y] of knobs) a.cylinder(0.0095, 0.009, [x, y, 0.002], fittings === "bass" ? BLACK : GOLD, 0.001, 10);
  if (fittings === "bass") {
    for (const x of [0.02, -0.055]) drawPickup(a, x, reach * 1.2, BLACK, x > 0);
    return;
  }
  for (const x of [0.085, -0.035]) drawPickup(a, x, reach * 1.2, CHROME, true);
  a.box([0.012, reach * 1.35, 0.008], [bridge - 0.055, 0, 0.004], CHROME, 0.002);
  for (const side of SIDES) {
    const path = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return [0.03 - t * 0.12, side * (0.094 + Math.sin(t * TAU) * 0.012 + t * 0.012), 0.0022] as const;
    });
    a.tube(path, 0.0034, BLACK, 4);
    for (const end of [path[0]!, path[8]!]) a.cylinder(0.0065, 0.0022, [end[0], end[1], 0.0012], BLACK, 0, 8);
  }
}

function carve(model: GuitarModel): Carver {
  const a = new Carver(947, 0.08);
  drawBody(a, model);
  drawNeck(a, model);
  drawHead(a, model);
  drawFittings(a, model);
  drawStrings(a, model);
  return a;
}

export const carveGuitars = (): Readonly<Record<string, () => Carver>> => Object.fromEntries(Object.entries(GUITAR_MODELS).map(([kind, model]) => [kind, () => carve(model)]));
