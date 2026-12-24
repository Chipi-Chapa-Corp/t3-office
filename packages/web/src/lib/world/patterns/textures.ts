import { covers, distance, fract, hash, smoothstep } from "./shapes.ts";
import { openSheet, type Texture, TEXTURE_NAMES, TEXTURES, weave } from "./sheet.ts";
import { noise } from "./weaves.ts";

type Paint = (u: number, v: number) => number;

interface Pebble {
  readonly id: number;
  readonly nearest: number;
  readonly gap: number;
}

function pebbles(cells: number): (u: number, v: number) => Pebble {
  return (u, v) => {
    const [x, y] = [u * cells, v * cells];
    const [column, row] = [Math.floor(x), Math.floor(y)];
    let [nearest, second, id] = [9, 9, 0];
    for (let i = -1; i <= 1; i += 1) {
      for (let j = -1; j <= 1; j += 1) {
        const [wrappedX, wrappedY] = [(column + i + cells) % cells, (row + j + cells) % cells];
        const own = hash(wrappedX, wrappedY + 71);
        const away = distance(column + i + 0.15 + 0.7 * own - x, row + j + 0.15 + 0.7 * hash(wrappedX + 37, wrappedY) - y);
        if (away < nearest) [nearest, second, id] = [away, nearest, own];
        else if (away < second) second = away;
      }
    }
    return { id, nearest, gap: second - nearest };
  };
}

function hairs(cells: number, thickness: number): Paint {
  return (u, v) => {
    const [x, y] = [u * cells, v * cells];
    const [column, row] = [Math.floor(x), Math.floor(y)];
    let lightest = 0;
    for (let i = -1; i <= 1; i += 1) {
      for (let j = -1; j <= 1; j += 1) {
        const [wrappedX, wrappedY] = [(column + i + cells) % cells, (row + j + cells) % cells];
        const way = hash(wrappedX + 11, wrappedY + 5) * Math.PI;
        const [dx, dy] = [x - column - i - hash(wrappedX, wrappedY + 23), y - row - j - hash(wrappedX + 59, wrappedY)];
        const along = Math.abs(dx * Math.cos(way) + dy * Math.sin(way));
        const aside = Math.abs(dy * Math.cos(way) - dx * Math.sin(way) + 0.25 * along * along);
        lightest = Math.max(lightest, smoothstep(thickness, 0, aside) * smoothstep(0.95, 0.6, along) * (0.4 + 0.6 * hash(wrappedX + 83, wrappedY + 7)));
      }
    }
    return lightest;
  };
}

const [slow, broad, streaks, fineStreaks, pores] = [noise(2, 5), noise(3, 24), noise(4, 72), noise(6, 128), noise(28, 128)];
const [blotches, grains, lint, crossLint] = [noise(9), noise(96), noise(24, 128), noise(128, 24)];
const [hides, chips, crystals] = [pebbles(16), pebbles(13), pebbles(44)];
const [longHairs, shortHairs] = [hairs(17, 0.12), hairs(29, 0.16)];
const LINEN_THREADS = 24;

function yearRing(u: number, v: number): number {
  return fract(v * 7 + 0.7 * slow(u, v) + 0.3 * broad(u, v));
}

function pore(u: number, v: number): number {
  return smoothstep(0.74, 0.86, pores(u, v));
}

function trunkRing(u: number, v: number): number {
  return fract(distance(u - 0.5, v - 0.5) * 22 + 0.8 * blotches(u, v));
}

function thread(u: number, v: number, along: number, across: number): readonly [height: number, isAcross: boolean] {
  const [x, y] = [u * along, v * across];
  const isAcross = (Math.floor(x) + Math.floor(y)) % 2 === 0;
  const [over, side] = isAcross ? [fract(x), fract(y)] : [fract(y), fract(x)];
  return [Math.sin(over * Math.PI) * 0.45 + Math.sin(side * Math.PI) * 0.55, isAcross];
}

function stitch(u: number, v: number): number {
  const [x, y] = [fract(u * 16) - 0.5, fract(v * 20) - 0.5];
  const [side, rise] = [Math.abs(x) - 0.25, y - (Math.abs(x) - 0.25) * 1.5];
  const wrapped = rise > 0.5 ? rise - 1 : rise < -0.5 ? rise + 1 : rise;
  return Math.max(0, 1 - distance(side / 0.25, wrapped / 0.62));
}

const PAINTS: Record<Texture, Paint> = {
  wood: (u, v) => 0.6 + 0.24 * smoothstep(0, 0.75, yearRing(u, v)) * smoothstep(1, 0.88, yearRing(u, v)) + 0.16 * (streaks(u, v) - 0.5) + 0.1 * (fineStreaks(u, v) - 0.5) - 0.3 * pore(u, v),
  endGrain: (u, v) => 0.4 + 0.26 * smoothstep(0, 0.7, trunkRing(u, v)) + 0.12 * (grains(u, v) - 0.5),
  brushed: (u, v) => 0.5 + 0.24 * (streaks(u, v) - 0.5) + 0.3 * (fineStreaks(u, v) - 0.5),
  linen: (u, v) => 0.3 + 0.42 * thread(u, v, LINEN_THREADS, LINEN_THREADS)[0] + 0.14 * (thread(u, v, LINEN_THREADS, LINEN_THREADS)[1] ? lint(u, v) : crossLint(u, v)),
  knit: (u, v) => 0.22 + 0.62 * Math.sqrt(stitch(u, v)) + 0.12 * (grains(u, v) - 0.5),
  felt: (u, v) => 0.36 + 0.3 * longHairs(u, v) + 0.2 * shortHairs(u, v) + 0.2 * (blotches(u, v) - 0.5) + 0.1 * (grains(u, v) - 0.5),
  leather: (u, v) => 0.2 + 0.36 * smoothstep(0, 0.5, hides(u, v).gap) + 0.16 * (blotches(u, v) - 0.5) + 0.1 * (hides(u, v).id - 0.5),
  wicker: (u, v) => 0.12 + 0.72 * Math.max(0, thread(u, v, 8, 20)[0]) ** 0.7 + 0.1 * (lint(u, v) - 0.5),
  terrazzo: (u, v) => {
    const { id, nearest } = chips(u, v);
    const isChip = covers((nearest - 0.16 - 0.3 * fract(id * 7)) / 13, 1 / TEXTURES.size);
    return 0.5 + isChip * (0.7 * fract(id * 13) - 0.35) + 0.05 * (grains(u, v) - 0.5);
  },
  stone: (u, v) => 0.5 + 0.6 * (crystals(u, v).id - 0.5) * smoothstep(0, 0.2, crystals(u, v).gap) + 0.24 * (blotches(u, v) - 0.5) + 0.1 * (grains(u, v) - 0.5),
};

export function paintTextures(): Uint8ClampedArray<ArrayBuffer> {
  const sheet = openSheet(TEXTURES);
  TEXTURE_NAMES.forEach((name, layer) => weave(sheet, TEXTURES, layer, PAINTS[name]));
  return sheet;
}
