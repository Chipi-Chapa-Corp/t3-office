import type { Carver } from "./carver.ts";
import { advanceOf, STROKES } from "./lettering.ts";
import type { Skin } from "./mesh.ts";
import { cross, unit, type Vec } from "./sculptor.ts";

const TAU = Math.PI * 2;
const NEARBY = 1e-3;

export type Station = readonly [at: Vec, wide: number, up: number, down?: number];

function curve(a: number, b: number, c: number, d: number, t: number): number {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

export class BodyForm {
  readonly length: number;
  readonly #lines: readonly (readonly number[])[];
  readonly #side: Vec;

  constructor(stations: readonly Station[], side: Vec = [1, 0, 0]) {
    this.length = stations.length - 1;
    this.#lines = [0, 1, 2, 3, 4, 5].map((line) => stations.map(([at, wide, up, down = up]) => [...at, wide, up, down][line]!));
    this.#side = side;
  }

  #at(line: number, along: number): number {
    const values = this.#lines[line]!;
    const from = Math.max(0, Math.min(this.length - 1, Math.floor(along)));
    const value = (i: number) => values[Math.max(0, Math.min(this.length, i))]!;
    return curve(value(from - 1), value(from), value(from + 1), value(from + 2), along - from);
  }

  middle(along: number): Vec {
    return [this.#at(0, along), this.#at(1, along), this.#at(2, along)];
  }

  spot(along: number, around: number, lift = 0): Vec {
    const middle = this.middle(along);
    const [from, to] = [this.middle(Math.max(0, along - NEARBY)), this.middle(Math.min(this.length, along + NEARBY))];
    const ahead = unit([to[0] - from[0], to[1] - from[1], to[2] - from[2]]);
    const up = unit(cross(ahead, this.#side));
    const side = cross(up, ahead);
    const [across, height] = [Math.sin(around * TAU), -Math.cos(around * TAU)];
    const wide = Math.max(0, this.#at(3, along));
    const tall = this.#at(height > 0 ? 4 : 5, along);
    const bulge = lift === 0 ? 0 : lift / Math.hypot(across * Math.max(tall, 1e-4), height * Math.max(wide, 1e-4));
    const [x, z] = [across * (wide + bulge * Math.max(tall, 1e-4)), height * (tall + bulge * Math.max(wide, 1e-4))];
    return [middle[0] + side[0] * x + up[0] * z, middle[1] + side[1] * x + up[1] * z, middle[2] + side[2] * x + up[2] * z];
  }

  whereY(y: number): number {
    const [first, last] = [this.#at(1, 0), this.#at(1, this.length)];
    let [low, high] = [0, this.length];
    for (let i = 0; i < 24; i += 1) {
      const middle = (low + high) / 2;
      if ((this.#at(1, middle) - y) * (last - first) < 0) low = middle;
      else high = middle;
    }
    return low;
  }

  draw(a: Carver, sides: number, steps: number, skin: Skin | ((row: number, side: number) => Skin), smooth?: number): void {
    const rows = this.length * steps;
    const rings = Array.from({ length: rows + 1 }, (_, row) => {
      const along = row / steps;
      return this.#at(3, along) < 1e-4 ? [this.middle(along)] : Array.from({ length: sides }, (__, i) => this.spot(along, i / sides));
    });
    a.loft(rings, this.middle(this.length / 2), typeof skin === "function" ? skin : () => skin, smooth);
  }

  pad(a: Carver, along: number, around: number, outline: readonly (readonly [along: number, around: number])[], lift: number, skin: Skin, sunk = 0.004, shares: readonly number[] = [0.62, 0.9], isLined = false): void {
    const ring = (share: number, height: number) => outline.map(([x, y]) => this.spot(along + x * share, around + y * share, height));
    a.loft([[this.spot(along, around, lift)], ...shares.map((share) => ring(share, lift * (1 - 0.68 * share ** 4))), ring(1, -sunk), ...(isLined ? [[this.spot(along, around, -sunk)]] : [])], this.middle(along), () => skin);
  }

  plume(a: Carver, spine: readonly (readonly [along: number, around: number, wide: number])[], lift: number, thick: number, skin: Skin, isLined = false): void {
    const rows = spine.map(([along, around, wide]) =>
      wide === 0
        ? [this.spot(along, around, lift)]
        : [this.spot(along, around - wide, lift - thick * 0.25), this.spot(along, around, lift + thick), this.spot(along, around + wide, lift - thick * 0.25), ...(isLined ? [this.spot(along, around, lift - thick)] : [])],
    );
    if (isLined) a.loft(rows, this.middle(spine[1]![0]), () => skin, 60);
    else a.sheet(rows.map((row) => (row.length === 1 ? [row[0]!, row[0]!, row[0]!] : row)), this.middle(spine[1]![0]), () => skin, 60);
  }
}

const beside = (at: Vec, direction: Vec, by: number): Vec => [at[0] + direction[0] * by, at[1] + direction[1] * by, at[2] + direction[2] * by];

export function blade(a: Carver, spine: readonly (readonly [at: Vec, wide: number])[], side: Vec, up: Vec, thick: number, skin: Skin): void {
  a.loft(spine.map(([at, wide]) => (wide === 0 ? [at] : [beside(at, side, -wide), beside(at, up, thick), beside(at, side, wide), beside(at, up, -thick)])), spine[1]![0], () => skin, 60);
}

export function ribbon(a: Carver, path: readonly Vec[], outOf: (at: Vec) => Vec, half: number, skin: Skin, inside: Vec): void {
  const edges = path.map((at, i): readonly [Vec, Vec] => {
    const out = outOf(at);
    const leg = (from: Vec, to: Vec): Vec => unit(cross([to[0] - from[0], to[1] - from[1], to[2] - from[2]], out));
    const before = leg(path[Math.max(0, i - 1)]!, path[Math.max(1, i)]!);
    const after = leg(path[Math.min(path.length - 2, i)]!, path[Math.min(path.length - 1, i + 1)]!);
    const across = unit([before[0] + after[0], before[1] + after[1], before[2] + after[2]]);
    const reach = half / Math.max(0.6, across[0] * after[0] + across[1] * after[1] + across[2] * after[2]);
    return [beside(at, across, -reach), beside(at, across, reach)];
  });
  a.sheet([edges.map(([left]) => left), edges.map(([, right]) => right)], inside, () => skin);
}

export function print(a: Carver, text: string, size: number, at: Vec, color: number, half: number): void {
  const wide = [...text].reduce((sum, letter) => sum + advanceOf(letter), 0) - 0.22;
  a.at(at, [0, 0, 0], () => {
    let from = -wide / 2;
    for (const letter of text) {
      for (const stroke of letter === " " ? [] : STROKES[letter]!) ribbon(a, stroke.map(([x, z]): Vec => [(from + x) * size, 0, (z - 0.5) * size]), () => [0, -1, 0], half, { color }, [0, 1, 0]);
      from += advanceOf(letter);
    }
  });
}

export function oval(count: number, along: number, around: number, wobble: (turn: number) => number = () => 1): readonly (readonly [number, number])[] {
  return Array.from({ length: count }, (_, i) => {
    const [turn, reach] = [(i / count) * TAU, wobble((i / count) * TAU)];
    return [Math.cos(turn) * along * reach, Math.sin(turn) * around * reach] as const;
  });
}
