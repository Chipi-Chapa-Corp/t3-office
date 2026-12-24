import { TO_UNIT } from "./kitFormat.ts";
import type { VoxelShade } from "./voxelShade.ts";

const ROUNDS = 6;
const NOTICEABLE = 0.09;
const FINEST = 0.045;
const CELLS_APART = 9;
const IDS = 2 ** 24;
const HALF = 32768;
const SPAN = 65536;
const ROUNDING = 0.98;

export interface Surface {
  readonly shade: VoxelShade;
  readonly spot: () => Float64Array;
  readonly facing: () => Float64Array;
  readonly isShaded: (vertex: number) => boolean;
  readonly halfway: (a: number, b: number) => number;
}

export interface Refined {
  readonly corners: Uint32Array;
  readonly startOf: (corner: number) => number;
}

export function refineFaces(faces: Uint32Array, surface: Surface): Refined {
  const { shade, isShaded } = surface;
  const splittable = Math.max(FINEST, shade.cell) * 2;
  const isLong = splittable * splittable;
  const tooLong = (shade.cell * CELLS_APART) ** 2;
  let [spot, facing] = [surface.spot(), surface.facing()];

  const span = (a: number, b: number): number => {
    const [x, y, z] = [spot[a * 3]! - spot[b * 3]!, spot[a * 3 + 1]! - spot[b * 3 + 1]!, spot[a * 3 + 2]! - spot[b * 3 + 2]!];
    return x * x + y * y + z * z;
  };
  const opennessOf = new Map<number, number>();
  const open = (vertex: number): number => {
    const known = opennessOf.get(vertex);
    if (known !== undefined) return known;
    const at = vertex * 3;
    const found = shade.openness(spot[at]!, spot[at + 1]!, spot[at + 2]!, facing[at]!, facing[at + 1]!, facing[at + 2]!);
    opennessOf.set(vertex, found);
    return found;
  };
  const isOff = (a: number, b: number, c: number): boolean => {
    const [p, q, r] = [a * 3, b * 3, c * 3];
    const nx = facing[p]! + facing[q]! + facing[r]!;
    const ny = facing[p + 1]! + facing[q + 1]! + facing[r + 1]!;
    const nz = facing[p + 2]! + facing[q + 2]! + facing[r + 2]!;
    const scale = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
    const here = shade.openness((spot[p]! + spot[q]! + spot[r]!) / 3, (spot[p + 1]! + spot[q + 1]! + spot[r + 1]!) / 3, (spot[p + 2]! + spot[q + 2]! + spot[r + 2]!) / 3, nx * scale, ny * scale, nz * scale);
    return Math.abs(here - (open(a) + open(b) + open(c)) / 3) > NOTICEABLE;
  };
  const isEdgeOff = (a: number, b: number): boolean => {
    const [p, q] = [a * 3, b * 3];
    const nx = facing[p]! + facing[q]!;
    const ny = facing[p + 1]! + facing[q + 1]!;
    const nz = facing[p + 2]! + facing[q + 2]!;
    const scale = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
    const here = shade.openness((spot[p]! + spot[q]!) / 2, (spot[p + 1]! + spot[q + 1]!) / 2, (spot[p + 2]! + spot[q + 2]!) / 2, nx * scale, ny * scale, nz * scale);
    return Math.abs(here - (open(a) + open(b)) / 2) > NOTICEABLE;
  };

  const places = new Map<number, number>();
  const placeOf = new Map<number, number>();
  const place = (vertex: number): number => {
    const known = placeOf.get(vertex);
    if (known !== undefined) return known;
    const at = vertex * 3;
    const key = ((Math.round(spot[at]! * TO_UNIT) + HALF) * SPAN + Math.round(spot[at + 1]! * TO_UNIT) + HALF) * SPAN + Math.round(spot[at + 2]! * TO_UNIT) + HALF;
    const found = places.get(key) ?? places.size;
    places.set(key, found);
    placeOf.set(vertex, found);
    return found;
  };
  const pair = (a: number, b: number): number => (a < b ? a * IDS + b : b * IDS + a);
  const halves = new Map<number, number>();
  const middleOf = (a: number, b: number): number => {
    const key = pair(a, b);
    const known = halves.get(key);
    if (known !== undefined) return known;
    const made = surface.halfway(a, b);
    halves.set(key, made);
    [spot, facing] = [surface.spot(), surface.facing()];
    return made;
  };

  const pieces: number[][] = [];
  const grown = new Uint32Array(faces.length / 3 + 1);
  let wide: number[] = [];
  for (let at = 0; at < faces.length; at += 3) {
    const [a, b, c] = [faces[at]!, faces[at + 1]!, faces[at + 2]!];
    if (Math.max(span(a, b), span(b, c), span(c, a)) >= isLong * ROUNDING) wide.push(a, b, c, at / 3, isShaded(a) ? 1 : 0);
  }
  for (let round = 0; round < ROUNDS; round += 1) {
    const split = new Set<number>();
    for (let at = 0; at < wide.length; at += 5) {
      if (wide[at + 4] === 0) continue;
      wide[at + 4] = 0;
      const [a, b, c] = [wide[at]!, wide[at + 1]!, wide[at + 2]!];
      if (!shade.isCrowded(spot, facing, a, b, c)) continue;
      const [ab, bc, ca] = [span(a, b), span(b, c), span(c, a)];
      const [isAb, isBc, isCa] = [ab >= isLong && (ab > tooLong || isEdgeOff(a, b)), bc >= isLong && (bc > tooLong || isEdgeOff(b, c)), ca >= isLong && (ca > tooLong || isEdgeOff(c, a))];
      const isDimpled = !isAb && !isBc && !isCa && isOff(a, b, c);
      if (isAb || (isDimpled && ab >= bc && ab >= ca)) split.add(pair(place(a), place(b)));
      if (isBc || (isDimpled && bc > ab && bc >= ca)) split.add(pair(place(b), place(c)));
      if (isCa || (isDimpled && ca > ab && ca > bc)) split.add(pair(place(c), place(a)));
    }
    if (split.size === 0) break;
    const isSplit = (a: number, b: number): boolean => span(a, b) >= isLong * ROUNDING && split.has(pair(place(a), place(b)));
    const next: number[] = [];
    for (let at = 0; at < wide.length; at += 5) {
      const [a, b, c, face, isOpen] = [wide[at]!, wide[at + 1]!, wide[at + 2]!, wide[at + 3]!, wide[at + 4]!];
      const cuts = cut(a, b, c, isSplit, middleOf);
      if (cuts === null) {
        next.push(a, b, c, face, isOpen);
        continue;
      }
      const isFresh = isShaded(a) ? 1 : 0;
      for (let k = 0; k < cuts.length; k += 3) next.push(cuts[k]!, cuts[k + 1]!, cuts[k + 2]!, face, isFresh);
    }
    wide = next;
  }
  for (let at = 0; at < wide.length; at += 5) (pieces[wide[at + 3]!] ??= []).push(wide[at]!, wide[at + 1]!, wide[at + 2]!);
  for (let face = 0; face < grown.length - 1; face += 1) grown[face + 1] = grown[face]! + (pieces[face]?.length ?? 3);
  const corners = new Uint32Array(grown.at(-1)!);
  for (let face = 0; face < grown.length - 1; face += 1) corners.set(pieces[face] ?? faces.subarray(face * 3, face * 3 + 3), grown[face]!);
  return { corners, startOf: (corner) => grown[corner / 3]! };
}

function cut(a: number, b: number, c: number, isSplit: (a: number, b: number) => boolean, middleOf: (a: number, b: number) => number): readonly number[] | null {
  const [ab, bc, ca] = [isSplit(a, b), isSplit(b, c), isSplit(c, a)];
  if (!ab && !bc && !ca) return null;
  if (ab && bc && ca) {
    const [p, q, r] = [middleOf(a, b), middleOf(b, c), middleOf(c, a)];
    return [a, p, r, p, b, q, r, q, c, p, q, r];
  }
  if (ab && !ca) {
    const p = middleOf(a, b);
    if (!bc) return [a, p, c, p, b, c];
    const q = middleOf(b, c);
    return [p, b, q, a, p, q, a, q, c];
  }
  return cut(b, c, a, isSplit, middleOf);
}
