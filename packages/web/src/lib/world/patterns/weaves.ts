import { distance, fract, hash, smoothstep } from "./shapes.ts";
import { weave, WEAVES } from "./sheet.ts";

export const TONE_RANGE = 1.5;
export const EDGE_RAMP = 4;
export const NOISE_CELLS = 16;

export type Weave = "brick" | "stone" | "slate" | "tiles" | "clapboard" | "planks" | "ivy";

interface Weft {
  readonly unit: readonly [width: number, height: number];
  readonly count: readonly [columns: number, courses: number];
  readonly bond?: number;
  readonly isUpright?: true;
  readonly tone: (piece: Piece) => number;
  readonly edge: (piece: Piece, ramp: number, x: number, y: number) => number;
}

interface Piece {
  readonly id: number;
  readonly isOdd: boolean;
  readonly across: number;
  readonly up: number;
  readonly rim: number;
}

const seam = (depthOf: (piece: Piece) => number) => (piece: Piece, ramp: number) => 0.5 - depthOf(piece) / ramp;

export const WEFTS: Record<Weave, Weft> = {
  brick: { unit: [0.26, 0.085], count: [16, 48], bond: 0.5, tone: ({ id }) => 0.86 + 0.26 * id, edge: seam(({ rim }) => rim - 0.006) },
  stone: {
    unit: [0.86, 0.38],
    count: [4, 8],
    bond: 0.5,
    tone: ({ id, up }) => (0.94 + 0.1 * id) * (1 + 0.1 * smoothstep(0.92, 1, up) - 0.1 * smoothstep(0.08, 0, up)),
    edge: seam(({ rim }) => rim - 0.014),
  },
  slate: {
    unit: [0.32, 0.22],
    count: [8, 12],
    bond: 0.5,
    tone: ({ id, across, up }) => (0.86 + 0.24 * id) * (1 - 0.32 * Math.max(smoothstep(0, 0.08, distance(across - 0.5, Math.max(0, 0.42 - up) * 1.2) - 0.48), smoothstep(0.16, 0, up))),
    edge: () => 0,
  },
  tiles: { unit: [0.4, 0.4], count: [4, 4], tone: ({ id }) => 0.92 + 0.12 * id, edge: seam(({ isOdd, rim }) => (isOdd ? -rim : rim)) },
  clapboard: { unit: [2.3, 0.17], count: [2, 16], bond: 0.37, tone: ({ id, up }) => (0.97 + 0.05 * id) * (1.03 - 0.06 * up), edge: seam(({ up }) => (1 - up) * 0.17 - 0.014) },
  planks: { unit: [1.7, 0.19], count: [2, 16], bond: 0.37, isUpright: true, tone: ({ id }) => 0.8 + 0.34 * id, edge: seam(({ up }) => Math.min(up, 1 - up) * 0.19 - 0.006) },
  ivy: { unit: [0.125, 0.1], count: [16, 20], bond: 0.5, tone: leafTone, edge: growth },
};

function leafSpot({ id, across, up }: Piece): readonly [x: number, y: number] {
  return [across - 0.5 + 0.3 * (fract(id * 7) - 0.5), up - 0.5 + 0.3 * (fract(id * 11) - 0.5)];
}

function leafEdge(piece: Piece): number {
  const [x, y] = leafSpot(piece);
  return distance(x * (1.3 + 0.9 * y), y) - 0.44;
}

function leafTone(piece: Piece): number {
  if (leafEdge(piece) > 0) return 0.24;
  if (fract(piece.id * 13) > 0.92) return 1.45;
  const [x, y] = leafSpot(piece);
  return 0.75 * (0.5 + 0.55 * fract(piece.id * 5)) * (1 + 0.3 * smoothstep(-0.3, 0.4, y) + 0.2 * smoothstep(0.05, 0.02, Math.abs(x)));
}

function growth(piece: Piece, _ramp: number, x: number, y: number): number {
  if (leafEdge(piece) < 0) return 0.7 * piece.id;
  return Math.abs(fract((x + 0.07 * Math.sin(y * Math.PI)) * 3) - 0.5) < 0.033 ? 0.24 : 1;
}

export function spanOf({ unit, count, isUpright }: Weft): readonly [width: number, height: number] {
  const [along, up] = [unit[0] * count[0], unit[1] * count[1]];
  return isUpright ? [up, along] : [along, up];
}

function pieceAt({ unit, count, bond = 0, isUpright }: Weft, u: number, v: number): Piece {
  const rise = (isUpright ? u : v) * count[1];
  const course = Math.floor(rise);
  const along = (isUpright ? v : u) * count[0] + bond * course;
  const column = Math.floor(along) % count[0];
  const [across, up] = [along % 1, rise % 1];
  return { id: hash(column, course), isOdd: (column + course) % 2 === 1, across, up, rim: Math.min(Math.min(across, 1 - across) * unit[0], Math.min(up, 1 - up) * unit[1]) };
}

export function noise(cells: number, rows = cells): (u: number, v: number) => number {
  return (u, v) => {
    const [x, y] = [u * cells, v * rows];
    const [column, row] = [Math.floor(x), Math.floor(y)];
    const [right, up] = [(column + 1) % cells, (row + 1) % rows];
    const [fx, fy] = [x - column, y - row];
    const [sx, sy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
    const low = hash(column + cells, row) * (1 - sx) + hash(right + cells, row) * sx;
    const high = hash(column + cells, up) * (1 - sx) + hash(right + cells, up) * sx;
    return low * (1 - sy) + high * sy;
  };
}

export function paintWeaves(sheet: Uint8ClampedArray): void {
  weave(sheet, WEAVES, WEAVES.noise, noise(NOISE_CELLS), noise(NOISE_CELLS * 4));
  for (const [name, weft] of Object.entries(WEFTS) as [Weave, Weft][]) {
    const [width, height] = spanOf(weft);
    const ramp = (EDGE_RAMP * width) / WEAVES.size;
    weave(
      sheet,
      WEAVES,
      WEAVES[name],
      (u, v) => weft.tone(pieceAt(weft, u, v)) / TONE_RANGE,
      (u, v) => weft.edge(pieceAt(weft, u, v), ramp, u * width, v * height),
    );
  }
}
