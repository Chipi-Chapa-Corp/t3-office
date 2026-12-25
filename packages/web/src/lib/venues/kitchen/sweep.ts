import type { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";

type Spot = readonly [number, number];

export interface Station {
  readonly at: Spot;
  readonly out: Spot;
}

export interface Track {
  readonly stations: readonly Station[];
  readonly length: number;
  readonly isClosed: boolean;
}

export function trackAround(corners: readonly Spot[], radius: number, isClosed: boolean, bends = 6): Track {
  const count = corners.length;
  const unitTo = (from: Spot, to: Spot): Spot => {
    const [x, y] = [to[0] - from[0], to[1] - from[1]];
    const away = Math.hypot(x, y);
    return [x / away, y / away];
  };
  const outOf = ([x, y]: Spot): Spot => [y, -x];
  const stations = corners.flatMap((corner, i): Station[] => {
    const isEnd = !isClosed && (i === 0 || i === count - 1);
    if (isEnd) return [{ at: corner, out: outOf(i === 0 ? unitTo(corner, corners[1]!) : unitTo(corners[i - 1]!, corner)) }];
    const [before, after] = [unitTo(corners[(i + count - 1) % count]!, corner), unitTo(corner, corners[(i + 1) % count]!)];
    const [first, last] = [outOf(before), outOf(after)];
    const turn = Math.atan2(before[0] * after[1] - before[1] * after[0], before[0] * after[0] + before[1] * after[1]);
    const inset = radius * Math.tan(Math.abs(turn) / 2);
    const start: Spot = [corner[0] - before[0] * inset, corner[1] - before[1] * inset];
    const side = Math.sign(turn);
    const centre: Spot = [start[0] - first[0] * radius * side, start[1] - first[1] * radius * side];
    return Array.from({ length: bends + 1 }, (_, k) => {
      const angle = Math.atan2(first[1], first[0]) + (turn * k) / bends;
      const out: Spot = k === bends ? last : [Math.cos(angle), Math.sin(angle)];
      return { at: [centre[0] + out[0] * radius * side, centre[1] + out[1] * radius * side], out };
    });
  });
  const looped = isClosed ? [...stations, stations[0]!] : stations;
  const length = looped.reduce((sum, { at }, i) => sum + (i === 0 ? 0 : Math.hypot(at[0] - looped[i - 1]!.at[0], at[1] - looped[i - 1]!.at[1])), 0);
  return { stations: looped, length, isClosed };
}

export function sweep(a: Carver, { stations }: Track, profile: readonly (readonly [out: number, z: number])[], skinOf: (row: number, column: number) => { readonly color: number; readonly code?: number }, smooth = 30, inside: Vec = [0, 1.4, 0]): void {
  const rows = stations.map(({ at, out }) => profile.map(([away, z]): Vec => [at[0] + out[0] * away, at[1] + out[1] * away, z]));
  a.sheet(rows, inside, skinOf, smooth);
}

export function every(track: Track, step: number, place: (at: Spot, turn: number, i: number) => void): void {
  const { stations, length } = track;
  const count = Math.round(length / step);
  let [reached, leg] = [0, 1];
  for (let i = 0; i < count; i += 1) {
    const wanted = ((i + 0.5) / count) * length;
    let span = 0;
    for (;; leg += 1) {
      const [from, to] = [stations[leg - 1]!, stations[leg]!];
      span = Math.hypot(to.at[0] - from.at[0], to.at[1] - from.at[1]);
      if (reached + span >= wanted || leg === stations.length - 1) break;
      reached += span;
    }
    const [from, to] = [stations[leg - 1]!, stations[leg]!];
    const share = (wanted - reached) / span;
    const mix = (axis: 0 | 1) => from.at[axis] + (to.at[axis] - from.at[axis]) * share;
    const [outX, outY] = [from.out[0] + (to.out[0] - from.out[0]) * share, from.out[1] + (to.out[1] - from.out[1]) * share];
    place([mix(0), mix(1)], Math.atan2(outX, -outY), i);
  }
}
