import { hash } from "./shapes.ts";
import { weave, WEAVES } from "./sheet.ts";

export const TONE_RANGE = 1.5;
export const EDGE_RAMP = 4;
export const BRICKWORK = { width: 0.26 * 16, height: 0.085 * 48 } as const;
export const NOISE_CELLS = 16;

const [COLUMNS, COURSES] = [16, 48];
const JOINT = 0.006;
const TEXEL = BRICKWORK.width / WEAVES.size;

function brickTone(u: number, v: number): number {
  const course = Math.floor(v * COURSES);
  return (0.86 + 0.26 * hash(Math.floor(u * COLUMNS + 0.5 * (course % 2)) % COLUMNS, course)) / TONE_RANGE;
}

function brickEdge(u: number, v: number): number {
  const across = (u * COLUMNS + 0.5 * (Math.floor(v * COURSES) % 2)) % 1;
  const up = (v * COURSES) % 1;
  const rim = Math.min(Math.min(across, 1 - across) * 0.26, Math.min(up, 1 - up) * 0.085);
  return 0.5 - (rim - JOINT) / (EDGE_RAMP * TEXEL);
}

function noise(cells: number): (u: number, v: number) => number {
  return (u, v) => {
    const [x, y] = [u * cells, v * cells];
    const [column, row] = [Math.floor(x), Math.floor(y)];
    const [right, up] = [(column + 1) % cells, (row + 1) % cells];
    const [fx, fy] = [x - column, y - row];
    const [sx, sy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
    const low = hash(column + cells, row) * (1 - sx) + hash(right + cells, row) * sx;
    const high = hash(column + cells, up) * (1 - sx) + hash(right + cells, up) * sx;
    return low * (1 - sy) + high * sy;
  };
}

export function paintWeaves(sheet: Uint8ClampedArray): void {
  weave(sheet, WEAVES.brick, brickTone, brickEdge);
  weave(sheet, WEAVES.noise, noise(NOISE_CELLS), noise(NOISE_CELLS * 4));
}
