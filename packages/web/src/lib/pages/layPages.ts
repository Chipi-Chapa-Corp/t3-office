import { MOST_PAGES } from "@t3-office/protocol";

export const SHEET = { width: 1280, height: 643 } as const;

const EDGE = 20;
const GAP = 16;
const SIDE = 340;
const TALLEST_BESIDE = 246;

export interface PaneRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export function layPages(count: number): readonly PaneRect[] {
  if (count === 0) return [];
  const height = SHEET.height - EDGE * 2;
  const beside = Math.min(count, MOST_PAGES) - 1;
  const width = SHEET.width - EDGE * 2 - (beside > 0 ? SIDE + GAP : 0);
  const each = Math.min(TALLEST_BESIDE, (height - GAP * (beside - 1)) / beside);
  return [
    { x: EDGE, y: EDGE, width, height },
    ...Array.from({ length: beside }, (_, i) => ({ x: SHEET.width - EDGE - SIDE, y: EDGE + i * (each + GAP), width: SIDE, height: each })),
  ];
}

export function paneAt(count: number, u: number, v: number): number | null {
  const [left, top] = [u * SHEET.width, (1 - v) * SHEET.height];
  const at = layPages(count).findIndex(({ x, y, width, height }) => left >= x && top >= y && left <= x + width && top <= y + height);
  return at < 0 ? null : at;
}
