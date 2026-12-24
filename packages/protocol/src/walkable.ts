import { getOfficeExteriorBounds, getOfficeFootprint, type OfficeLayout, type Rect, WORLD_SCALE } from "./office.ts";
import { QUARTER_GROUNDS, type QuarterName } from "./quarters.ts";

const FACADE_TO_KERB = 9.4;
const FACADE_TO_FAR_KERB = FACADE_TO_KERB + 5.6;

function contains(rect: Rect, x: number, y: number, pad: number): boolean {
  return x >= rect.x + pad && x <= rect.x + rect.w - pad && y >= rect.y + pad && y <= rect.y + rect.h - pad;
}

export function getQuarterOrigin(layout: OfficeLayout): { readonly x: number; readonly z: number } {
  const { width, depth, centerX, centerZ } = getOfficeFootprint(layout);
  return { x: centerX - width / 2 - FACADE_TO_KERB, z: centerZ + depth / 2 + FACADE_TO_FAR_KERB };
}

export function getQuarterBounds(layout: OfficeLayout, name: QuarterName): Rect {
  const origin = getQuarterOrigin(layout);
  const { west, east, north, south } = QUARTER_GROUNDS[name];
  return { x: (origin.x + west) / WORLD_SCALE, y: (origin.z + north) / WORLD_SCALE, w: (east - west) / WORLD_SCALE, h: (south - north) / WORLD_SCALE };
}

export function reanchorInQuarter(x: number, y: number, prevLayout: OfficeLayout, nextLayout: OfficeLayout): { readonly x: number; readonly y: number } | null {
  const isInQuarter = prevLayout.quarters.some((name) => contains(getQuarterBounds(prevLayout, name), x, y, 0)) && !contains(getOfficeExteriorBounds(prevLayout), x, y, 0);
  const [prev, next] = [getQuarterOrigin(prevLayout), getQuarterOrigin(nextLayout)];
  if (!isInQuarter || (prev.x === next.x && prev.z === next.z)) return null;
  return { x: x + Math.round((next.x - prev.x) / WORLD_SCALE), y: y + Math.round((next.z - prev.z) / WORLD_SCALE) };
}

const walkableRects = new WeakMap<OfficeLayout, readonly Rect[]>();

export function getWalkableRects(layout: OfficeLayout): readonly Rect[] {
  const known = walkableRects.get(layout);
  if (known) return known;
  const rects = [getOfficeExteriorBounds(layout), ...layout.quarters.map((name) => getQuarterBounds(layout, name))];
  walkableRects.set(layout, rects);
  return rects;
}

export function isPointWalkable(x: number, y: number, layout: OfficeLayout, pad = 12): boolean {
  return getWalkableRects(layout).some((rect) => contains(rect, x, y, pad));
}

export function clampToWalkableOffice(x: number, y: number, layout: OfficeLayout, pad = 8): { readonly x: number; readonly y: number } {
  let [nearest, least] = [{ x, y }, Infinity];
  for (const rect of getWalkableRects(layout)) {
    const inside = { x: Math.max(rect.x + pad, Math.min(rect.x + rect.w - pad, x)), y: Math.max(rect.y + pad, Math.min(rect.y + rect.h - pad, y)) };
    const distance = Math.hypot(inside.x - x, inside.y - y);
    if (distance < least) [nearest, least] = [inside, distance];
  }
  return nearest;
}
