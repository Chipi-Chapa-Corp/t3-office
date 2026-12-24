import { covers, distance, fract, hash, smoothstep } from "./shapes.ts";
import { type Sheet, weave } from "./sheet.ts";
import { noise } from "./weaves.ts";

export const TEXTURE_NAMES = ["wood", "endGrain", "brushed", "linen", "knit", "fibre", "leather", "wicker", "terrazzo", "speck"] as const;
export type Texture = (typeof TEXTURE_NAMES)[number];
export const TEXTURES = { size: 256, layers: TEXTURE_NAMES.length, channels: 2 } as const satisfies Sheet;
export const TEXTURE_PACK = "models/textures.bin";

type Paint = (u: number, v: number) => number;
interface Look {
  readonly tone: Paint;
  readonly shine: Paint;
}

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

const TURN = Math.PI * 2;
const [slow, broad, streaks, fineStreaks, pores] = [noise(2, 5), noise(3, 24), noise(4, 72), noise(6, 128), noise(28, 128)];
const [blotches, grains, lint, crossLint] = [noise(9), noise(96), noise(24, 128), noise(128, 24)];
const [hides, chips] = [pebbles(26), pebbles(13)];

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

const LOOKS: Record<Texture, Look> = {
  wood: {
    tone: (u, v) => 0.6 + 0.24 * smoothstep(0, 0.75, yearRing(u, v)) * smoothstep(1, 0.88, yearRing(u, v)) + 0.16 * (streaks(u, v) - 0.5) + 0.1 * (fineStreaks(u, v) - 0.5) - 0.3 * pore(u, v),
    shine: (u, v) => 0.8 - 0.7 * pore(u, v) - 0.2 * streaks(u, v),
  },
  endGrain: { tone: (u, v) => 0.4 + 0.26 * smoothstep(0, 0.7, trunkRing(u, v)) + 0.12 * (grains(u, v) - 0.5), shine: () => 0.25 },
  brushed: { tone: (u, v) => 0.5 + 0.24 * (streaks(u, v) - 0.5) + 0.3 * (fineStreaks(u, v) - 0.5), shine: (u, v) => 0.35 + 0.65 * fineStreaks(u, v) },
  linen: {
    tone: (u, v) => 0.3 + 0.42 * thread(u, v, 48, 48)[0] + 0.14 * (thread(u, v, 48, 48)[1] ? lint(u, v) : crossLint(u, v)),
    shine: (u, v) => thread(u, v, 48, 48)[0],
  },
  knit: { tone: (u, v) => 0.22 + 0.62 * Math.sqrt(stitch(u, v)) + 0.12 * (grains(u, v) - 0.5), shine: (u, v) => stitch(u, v) },
  fibre: { tone: (u, v) => 0.5 + 0.3 * (lint(u, v) - 0.5) + 0.3 * (crossLint(u, v) - 0.5) + 0.16 * (blotches(u, v) - 0.5), shine: (u, v) => 0.5 + 0.5 * (lint(u, v) - crossLint(u, v)) },
  leather: {
    tone: (u, v) => 0.3 + 0.26 * smoothstep(0, 0.35, hides(u, v).gap) + 0.12 * (blotches(u, v) - 0.5) + 0.06 * hides(u, v).id,
    shine: (u, v) => smoothstep(0.05, 0.5, hides(u, v).gap),
  },
  wicker: { tone: (u, v) => 0.12 + 0.72 * Math.max(0, thread(u, v, 8, 20)[0]) ** 0.7 + 0.1 * (lint(u, v) - 0.5), shine: (u, v) => thread(u, v, 8, 20)[0] },
  terrazzo: {
    tone: (u, v) => {
      const { id, nearest } = chips(u, v);
      const isChip = covers((nearest - 0.16 - 0.3 * fract(id * 7)) / 13, 1 / TEXTURES.size);
      return 0.5 + isChip * (0.7 * fract(id * 13) - 0.35) + 0.05 * (grains(u, v) - 0.5);
    },
    shine: () => 1,
  },
  speck: { tone: (u, v) => 0.5 + 0.22 * (blotches(u, v) - 0.5) + 0.34 * (grains(u, v) - 0.5), shine: (u, v) => 0.3 + 0.7 * grains(u, v) },
};

export function paintTextures(): Uint8ClampedArray<ArrayBuffer> {
  const sheet = new Uint8ClampedArray(TEXTURES.size ** 2 * TEXTURES.layers * TEXTURES.channels);
  TEXTURE_NAMES.forEach((name, layer) => weave(sheet, TEXTURES, layer, LOOKS[name].tone, LOOKS[name].shine));
  return sheet;
}
