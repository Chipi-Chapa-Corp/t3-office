import * as THREE from "three";
import { visibleTriangles } from "./realModels.ts";

const CELL = 0.02;
const KEY_STRIDE = 1_000_003;

type Span = readonly [bottom: number, top: number];

export type SolidColumns = ReadonlyMap<number, readonly Span[]>;

export function columnsOf(object: THREE.Object3D): SolidColumns {
  object.updateMatrixWorld(true);
  const positions = visibleTriangles(object);
  const faces = new Map<number, Array<{ readonly y: number; readonly isTop: boolean }>>();
  for (let i = 0; i < positions.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = positions.slice(i, i + 9) as unknown as number[];
    const area = (bz! - cz!) * (ax! - cx!) + (cx! - bx!) * (az! - cz!);
    if (Math.abs(area) < 1e-10) continue;
    const isTop = (bz! - az!) * (cx! - ax!) - (bx! - ax!) * (cz! - az!) > 0;
    const col1 = Math.floor(Math.max(ax!, bx!, cx!) / CELL);
    const row1 = Math.floor(Math.max(az!, bz!, cz!) / CELL);
    for (let row = Math.floor(Math.min(az!, bz!, cz!) / CELL); row <= row1; row += 1) {
      for (let col = Math.floor(Math.min(ax!, bx!, cx!) / CELL); col <= col1; col += 1) {
        const x = (col + 0.5) * CELL - cx!;
        const z = (row + 0.5) * CELL - cz!;
        const u = ((bz! - cz!) * x + (cx! - bx!) * z) / area;
        const v = ((cz! - az!) * x + (ax! - cx!) * z) / area;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const key = row * KEY_STRIDE + col;
        const column = faces.get(key) ?? [];
        faces.set(key, column);
        column.push({ y: u * ay! + v * by! + (1 - u - v) * cy!, isTop });
      }
    }
  }
  const columns = new Map<number, Span[]>();
  for (const [key, column] of faces) {
    let depth = 0;
    let top = 0;
    const spans: Span[] = [];
    for (const { y, isTop } of column.sort((a, b) => b.y - a.y)) {
      if (isTop && depth === 0) top = y;
      depth = Math.max(0, depth + (isTop ? 1 : -1));
      if (!isTop && depth === 0) spans.push([y, top]);
    }
    columns.set(key, spans);
  }
  return columns;
}

export interface Contact {
  readonly overlapVolume: number;
  readonly deepest: number;
  readonly gapAbove: number;
}

export function measureContact(upper: SolidColumns, lower: SolidColumns): Contact {
  let overlapVolume = 0;
  let deepest = 0;
  let gapAbove = Infinity;
  for (const [key, spans] of upper) {
    for (const [bottom, top] of spans) {
      for (const [otherBottom, otherTop] of lower.get(key) ?? []) {
        const depth = Math.min(top, otherTop) - Math.max(bottom, otherBottom);
        if (depth > 0) {
          overlapVolume += depth * CELL * CELL;
          deepest = Math.max(deepest, depth);
        }
        if (top > otherTop) gapAbove = Math.min(gapAbove, bottom - otherTop);
      }
    }
  }
  return { overlapVolume, deepest, gapAbove };
}
