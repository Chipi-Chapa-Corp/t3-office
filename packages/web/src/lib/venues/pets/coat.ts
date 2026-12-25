import * as THREE from "three";
import type { Settle, Skin } from "../../cat/melt.ts";
import { along, blend, type Vec } from "../../world/sculptor.ts";

export type Tone = (point: Vec, out: Vec) => number;

export interface Patch {
  readonly corners: readonly number[];
  readonly tone: number;
}

export type Cell = readonly [number, number, number, number];

const HOMING = 5;

export const between = (one: Vec, other: Vec): Vec => along(along([0, 0, 0], one, 0.5), other, 0.5);

const linkOf = (one: number, other: number): string => (one < other ? `${one}-${other}` : `${other}-${one}`);
export const fade = (one: number, other: number, at: number, from: number, to: number): number => blend(one, other, THREE.MathUtils.smoothstep(at, from, to));

export class Coat {
  readonly spots: Skin[];
  readonly patches: Patch[] = [];
  readonly #tones: number[];
  readonly #settle: Settle;
  readonly #toneAt: Tone;
  readonly #borders = new Map<string, number>();

  constructor(spots: readonly Skin[], cells: readonly Cell[], ends: readonly (readonly number[])[], settle: Settle, toneAt: Tone) {
    this.spots = [...spots];
    this.#settle = settle;
    this.#toneAt = toneAt;
    this.#tones = spots.map(({ point, out }) => toneAt(point, out));
    for (const cell of cells) {
      if (cell.every((corner) => this.#tones[corner] === this.#tones[cell[0]])) this.patches.push({ corners: cell, tone: this.#tones[cell[0]]! });
      else {
        this.#divide([cell[0], cell[1], cell[2]]);
        this.#divide([cell[0], cell[2], cell[3]]);
      }
    }
    for (const end of ends) this.patches.push({ corners: end.flatMap((corner, i) => [corner, this.#borders.get(linkOf(corner, end[(i + 1) % end.length]!)) ?? []].flat()), tone: this.#tones[end[0]!]! });
  }

  #where(from: Vec, to: Vec, tone: number): number {
    let [near, far] = [from, to];
    for (let step = 0; step < HOMING; step += 1) {
      const { point, out } = this.#settle(between(near, far));
      if (this.#toneAt(point, out) === tone) near = point;
      else far = point;
    }
    return this.spots.push(this.#settle(between(near, far))) - 1;
  }

  #border(one: number, other: number): number {
    const link = linkOf(one, other);
    const known = this.#borders.get(link);
    if (known !== undefined) return known;
    const added = this.#where(this.spots[one]!.point, this.spots[other]!.point, this.#tones[one]!);
    this.#borders.set(link, added);
    return added;
  }

  #divide(corners: readonly [number, number, number]): void {
    const tones = corners.map((corner) => this.#tones[corner]!);
    const spotOf = (i: number): Vec => this.spots[corners[i]!]!.point;
    const kinds = new Set(tones).size;
    if (kinds === 1) this.patches.push({ corners, tone: tones[0]! });
    if (kinds === 2) {
      const odd = tones.findIndex((tone) => tones.indexOf(tone) === tones.lastIndexOf(tone));
      const [after, before] = [(odd + 1) % 3, (odd + 2) % 3];
      const [ahead, behind] = [this.#border(corners[odd]!, corners[after]!), this.#border(corners[odd]!, corners[before]!)];
      const bend = this.#where(spotOf(odd), between(spotOf(after), spotOf(before)), tones[odd]!);
      this.patches.push({ corners: [bend, behind, corners[odd]!, ahead], tone: tones[odd]! }, { corners: [bend, ahead, corners[after]!, corners[before]!, behind], tone: tones[after]! });
    }
    if (kinds === 3) {
      const heart = this.spots.push(this.#settle(between(spotOf(0), between(spotOf(1), spotOf(2))))) - 1;
      for (const i of [0, 1, 2]) this.patches.push({ corners: [corners[i]!, this.#border(corners[i]!, corners[(i + 1) % 3]!), heart, this.#border(corners[i]!, corners[(i + 2) % 3]!)], tone: tones[i]! });
    }
  }
}
