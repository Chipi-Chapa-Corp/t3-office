import type { Random } from "./foliage.ts";
import { seeded } from "./random.ts";
import { along, blend, cross, mix, Sculptor, unit, type Vec } from "./sculptor.ts";

const TAU = Math.PI * 2;
const GOLDEN = 2.39996;
const FAR = 9;
const BEVEL = 0.022;
const WET = { high: 0.085, lip: 0.007, low: 0x2f3230, top: 0x575650 } as const;
const MOSS = [0x46602f, 0x8cab4c] as const;
const LAYERS = [0x8d857a, 0xb3a794, 0x9c9282, 0xc2b7a3] as const;
const GRANITE = 0x908d8a;
const FRESH = 0xc9bfae;
const PEBBLES = [0xa39c90, 0x7d7a78, 0xc4b8a4, 0x94887a, 0xb5b0a8] as const;
const LOG = { half: 0.82, middle: 0.245, girth: 0.225, seat: 0.43, sides: 16 } as const;

type Paint = (at: Vec, normal: Vec, face: number) => number;

interface Plane {
  readonly normal: Vec;
  readonly reach: number;
}

interface Corner {
  readonly at: Vec;
  readonly beyond: number;
}

function dot(a: Vec, b: Vec): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function planeThrough(at: Vec, towards: Vec): Plane {
  const normal = unit(towards);
  return { normal, reach: dot(normal, at) };
}

function cutFace(planes: readonly Plane[], own: number): readonly Corner[] {
  const { normal, reach } = planes[own]!;
  const right = unit(cross(Math.abs(normal[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], normal));
  const up = cross(normal, right);
  const heart = along([0, 0, 0], normal, reach);
  const sheet = [[-FAR, -FAR], [FAR, -FAR], [FAR, FAR], [-FAR, FAR]] as const;
  return planes.reduce<readonly Corner[]>((loop, plane, beyond) => {
    if (beyond === own) return loop;
    const over = loop.map(({ at }) => dot(at, plane.normal) - plane.reach);
    return loop.flatMap((corner, i) => {
      const next = (i + 1) % loop.length;
      const [here, there] = [over[i]!, over[next]!];
      const kept = here <= 0 ? [corner] : [];
      if (here <= 0 === there <= 0) return kept;
      const [a, b, share] = [corner.at, loop[next]!.at, here / (here - there)];
      const at: Vec = [mix(a[0], b[0], share), mix(a[1], b[1], share), mix(a[2], b[2], share)];
      return [...kept, { at, beyond: here <= 0 ? beyond : corner.beyond }];
    });
  }, sheet.map(([x, y]) => ({ at: along(along(heart, right, x), up, y), beyond: own })));
}

function chisel(m: Sculptor, sides: readonly Plane[], underside: number, paint: Paint): void {
  const planes = [...sides, { normal: [0, -1, 0] as const, reach: -underside }];
  const faces = sides.map(({ normal }, own) => {
    const loop = cutFace(planes, own);
    const middle = [0, 1, 2].map((axis) => loop.reduce((sum, { at }) => sum + at[axis]!, 0) / loop.length) as [number, number, number];
    const ids = loop.map(({ at }) => {
      const inwards: Vec = [middle[0] - at[0], middle[1] - at[1], middle[2] - at[2]];
      const spot = along(at, unit(inwards), Math.min(BEVEL * 1.4, Math.hypot(...inwards) * 0.4));
      return m.vertex(spot, normal, paint(spot, normal, own));
    });
    for (let i = 2; i < ids.length; i += 1) m.triangle(ids[0]!, ids[i - 1]!, ids[i]!);
    return { ids, starts: new Map(loop.map(({ beyond }, i) => [beyond, i])), beyond: loop.map(({ beyond }) => beyond) };
  });
  const cornerOf = (face: number, neighbour: number, step: number): number => {
    const { ids, starts } = faces[face]!;
    return ids[(starts.get(neighbour)! + step) % ids.length]!;
  };
  faces.forEach(({ ids, beyond }, own) => {
    ids.forEach((id, i) => {
      const after = beyond[i]!;
      const before = beyond[(i + ids.length - 1) % ids.length]!;
      if (after === sides.length || after < own) return;
      const [near, far] = [cornerOf(after, own, 1), cornerOf(after, own, 0)];
      const next = ids[(i + 1) % ids.length]!;
      m.triangle(next, id, near);
      m.triangle(next, near, far);
      if (before > own && before < sides.length) m.triangle(id, cornerOf(before, own, 0), near);
    });
  });
}

interface Slab {
  readonly at: readonly [number, number];
  readonly half: readonly [number, number];
  readonly from: number;
  readonly to: number;
  readonly tilt: readonly [number, number];
}

function hew({ at: [x, z], half: [east, south], from, to, tilt }: Slab, turns: readonly number[], rnd: Random): Plane[] {
  const sides = turns.map((turn) => {
    const a = turn + (rnd() - 0.5) * 0.22;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const out = Math.hypot(east * c, south * s) * mix(0.9, 1.04, rnd());
    return planeThrough([x + c * out, from, z + s * out], [c, mix(0.04, 0.34, rnd()), s]);
  });
  return [...sides, planeThrough([x, to, z], [tilt[0], 1, tilt[1]])];
}

function mossOn([x, y, z]: Vec, [, up, south]: Vec): number {
  return Math.max(0, Math.min(1, up * 0.5 - south * 0.8 - 0.32 + 0.3 * Math.sin(x * 11 + z * 5) + y * 0.35)) * 0.9;
}

function overgrown(tone: number, at: Vec, normal: Vec): number {
  return blend(tone, blend(MOSS[0], MOSS[1], normal[1]), mossOn(at, normal));
}

const soaked: Paint = ([, y]) => blend(WET.low, WET.top, y / WET.high);

function soak(m: Sculptor, sides: readonly Plane[]): void {
  chisel(m, [...sides.map(({ normal, reach }) => ({ normal, reach: reach + WET.lip })), { normal: [0, 1, 0], reach: WET.high }], -0.08, soaked);
}

function cushion(m: Sculptor, at: Vec, size: number): void {
  m.dome(at, [size, size * 0.42, size * 0.8], 2, 7, (up) => blend(MOSS[0], MOSS[1], up * 1.2 - 0.3), (n) => 0.9 + 0.16 * Math.sin(n[0] * 8 + at[0] * 40), -0.1);
}

function turnsOf(count: number, rnd: Random): number[] {
  const start = rnd() * TAU;
  return Array.from({ length: count }, (_, i) => start + ((i + (rnd() - 0.5) * 0.45) / count) * TAU);
}

function pileLayers(m: Sculptor, slabs: readonly Slab[], sides: number, rnd: Random): void {
  const turns = turnsOf(sides, rnd);
  slabs.forEach((slab, layer) => {
    const planes = hew(slab, turns, rnd);
    if (layer === 0) soak(m, planes.slice(0, -1));
    const tone = LAYERS[layer % LAYERS.length]!;
    chisel(m, planes, slab.from - 0.012, (at, normal, face) => {
      const rise = (at[1] - slab.from) / (slab.to - slab.from);
      return overgrown(blend(blend(tone, 0x3f3a36, 0.42), blend(tone, 0xffffff, 0.1 * ((face * 0.618) % 1)), 0.3 + rise * 0.8), at, normal);
    });
  });
}

function boulder([x, z]: readonly [number, number], [east, high, south]: Vec, count: number, rnd: Random): Plane[] {
  const turn = rnd() * TAU;
  return Array.from({ length: count }, (_, i) => {
    const up = mix(0.96, -0.05, (i + 0.3) / count);
    const flat = Math.sqrt(1 - up * up);
    const a = i * GOLDEN + turn;
    const n: Vec = [Math.cos(a) * flat, up, Math.sin(a) * flat];
    const out = Math.hypot(n[0] * east, n[1] * high, n[2] * south) * mix(0.86, 1, rnd());
    return { normal: n, reach: out + n[0] * x + n[2] * z };
  });
}

const weathered: Paint = (at, normal, face) => overgrown(blend(blend(GRANITE, 0x4a4643, 0.35), blend(GRANITE, 0xffffff, 0.16 * ((face * 0.618) % 1)), 0.25 + at[1] * 1.6 + normal[1] * 0.35), at, normal);

function layeredRock(): Sculptor {
  const m = new Sculptor();
  const rnd = seeded(5);
  pileLayers(m, [
    { at: [0, 0], half: [0.6, 0.44], from: 0, to: 0.26, tilt: [0.05, 0.03] },
    { at: [-0.05, -0.04], half: [0.5, 0.36], from: 0.23, to: 0.4, tilt: [0.07, 0.05] },
    { at: [-0.1, -0.05], half: [0.37, 0.28], from: 0.38, to: 0.52, tilt: [0.1, 0.09] },
  ], 7, rnd);
  const beside = boulder([0.5, 0.36], [0.2, 0.2, 0.17], 9, rnd);
  soak(m, beside);
  chisel(m, beside, 0, weathered);
  cushion(m, [-0.12, 0.525, -0.14], 0.11);
  cushion(m, [0.2, 0.385, -0.2], 0.09);
  return m;
}

function splitRock(): Sculptor {
  const m = new Sculptor();
  const planes = boulder([0, 0], [0.54, 0.52, 0.44], 13, seeded(11));
  const split = unit([0.93, 0.1, 0.34]);
  soak(m, planes);
  for (const [side, drop] of [[1, 0], [-1, 0.07]] as const) {
    const half = planes.map(({ normal, reach }) => ({ normal, reach: reach - normal[1] * drop }));
    chisel(m, [...half, { normal: along([0, 0, 0], split, side), reach: side * 0.04 - 0.024 }], 0, (at, normal, face) => (face === planes.length ? blend(blend(FRESH, 0x5b5148, 0.5), FRESH, at[1] * 2.6) : weathered(at, normal, face)));
  }
  cushion(m, [0.16, 0.43, -0.16], 0.1);
  cushion(m, [-0.24, 0.34, -0.2], 0.08);
  return m;
}

function flatRock(): Sculptor {
  const m = new Sculptor();
  const rnd = seeded(29);
  pileLayers(m, [
    { at: [0, 0], half: [0.66, 0.42], from: 0, to: 0.2, tilt: [-0.05, 0.04] },
    { at: [0.1, -0.08], half: [0.44, 0.29], from: 0.17, to: 0.31, tilt: [-0.08, 0.06] },
  ], 8, rnd);
  cushion(m, [-0.38, 0.17, -0.16], 0.1);
  return m;
}

function pebbles(): Sculptor {
  const m = new Sculptor();
  const rnd = seeded(37);
  for (let i = 0; i < 7; i += 1) {
    const size = mix(0.05, 0.12, rnd() ** 1.5);
    const r = 0.1 + 0.11 * Math.sqrt(i * 2);
    const tone = PEBBLES[i % PEBBLES.length]!;
    m.dome([Math.cos(i * GOLDEN) * r, size * 0.2, Math.sin(i * GOLDEN) * r], [size, size * 0.55, size * mix(0.65, 0.9, rnd())], 3, 7, (up) => blend(blend(tone, WET.low, 0.6), blend(tone, 0xffffff, 0.12), up * 1.5 - 0.35), () => 1, -0.4);
  }
  return m;
}

function sawnEnd(m: Sculptor, side: number, outline: readonly Vec[]): void {
  const facing: Vec = [side, 0, 0];
  const x = side * (LOG.half + 0.004);
  const rings = [[0.3, 0xb98f5e], [0.62, 0xd8b583], [0.9, 0xc49a69]] as const;
  const heart = m.vertex([x, LOG.middle - 0.01, 0.02], facing, 0x8c6238);
  let inner: readonly number[] = outline.map(() => heart);
  for (const [out, tone] of rings) {
    const row = outline.map(([, y, z], i) => m.vertex([x, mix(LOG.middle, y, out), z * out], facing, i === 4 ? 0x6f4d2f : blend(tone, 0xf0d3a4, (i % 3) * 0.12)));
    outline.forEach((_, i) => {
      const next = (i + 1) % outline.length;
      const [a, b] = side > 0 ? [i, next] : [next, i];
      m.triangle(inner[a]!, row[a]!, row[b]!);
      m.triangle(inner[a]!, row[b]!, inner[b]!);
    });
    inner = row;
  }
}

function logSeat(): Sculptor {
  const m = new Sculptor();
  const rnd = seeded(43);
  const ridges = Array.from({ length: LOG.sides }, (_, i) => (i % 2 ? 0.965 : 1.035) + (rnd() - 0.5) * 0.03);
  const outlineAt = (x: number): Vec[] => ridges.map((ridge, i) => {
    const a = -(i / LOG.sides) * TAU;
    const r = LOG.girth * ridge * (1 + 0.035 * Math.sin(x * 5 + i * 1.7)) * (Math.abs(x) > LOG.half - 0.01 ? 0.96 : 1);
    return [x, Math.min(LOG.seat, LOG.middle + Math.sin(a) * r), Math.cos(a) * r];
  });
  let last: readonly number[] = [];
  for (const x of [-LOG.half, -LOG.half + 0.03, -0.3, 0.28, LOG.half - 0.03, LOG.half]) {
    const row = outlineAt(x).map(([, y, z], i) => {
      const isSeat = y === LOG.seat;
      const bark = overgrown(i % 2 ? 0x4c382b : 0x86684f, [x, y, z], unit([0, y - LOG.middle, z]));
      return m.vertex([x, y, z], isSeat ? [0, 1, 0] : unit([0, y - LOG.middle, z]), isSeat ? blend(0xb48a5c, 0xdcb988, (i % 3) / 2) : bark);
    });
    row.forEach((id, i) => {
      if (last.length === 0) return;
      const next = (i + 1) % row.length;
      m.triangle(last[i]!, row[next]!, id);
      m.triangle(last[i]!, last[next]!, row[next]!);
    });
    last = row;
  }
  for (const side of [-1, 1]) sawnEnd(m, side, outlineAt(side * LOG.half));
  m.tube([[0.42, 0.28, -0.17], [0.47, 0.37, -0.29], [0.48, 0.4, -0.33]], [0.055, 0.042, 0.036], 6, (_, side) => (side % 2 ? 0x5a4434 : 0x846751));
  m.dome([0.481, 0.401, -0.331], [0.036, 0.034, 0.012], 2, 6, () => 0xd0aa78, () => 1, 0);
  for (const [x, z] of [[-0.55, 0.2], [0.5, 0.21], [-0.5, -0.2]] as const) {
    chisel(m, boulder([x, z], [0.12, 0.11, 0.09], 7, rnd), -0.02, weathered);
  }
  return m;
}

export const STONE_RECIPES = { rocks_a: layeredRock, rocks_b: splitRock, rocks_c: flatRock, pebbles, log_seat: logSeat } as const;
