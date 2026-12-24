import type { Building } from "../plan.ts";

export const TOUCHING = 0.3;
const OVERLAP = 0.4;
const PARALLEL = 0.02;
const NEARBY = 32;

export interface Neighbour {
  readonly gap: number;
  readonly building: Building | null;
}

const NOBODY: Neighbour = { gap: Infinity, building: null };

export function neighboursOf(b: Building, rows: readonly Building[]): { readonly left: Neighbour; readonly right: Neighbour } {
  const cos = Math.cos(b.rotY);
  const sin = Math.sin(b.rotY);
  let left = NOBODY;
  let right = NOBODY;
  for (let at = 0; at < rows.length; at += 1) {
    const other = rows[at]!;
    if (other === b || Math.abs(other.x - b.x) + Math.abs(other.z - b.z) > NEARBY) continue;
    const turnCos = Math.abs(Math.cos(other.rotY - b.rotY));
    const turnSin = Math.abs(Math.sin(other.rotY - b.rotY));
    const dx = other.x - (Math.sin(other.rotY) * other.d) / 2 - b.x;
    const dz = other.z - (Math.cos(other.rotY) * other.d) / 2 - b.z;
    const along = dx * cos - dz * sin;
    const away = dx * sin + dz * cos + b.d / 2;
    const between = Math.abs(along) - b.w / 2 - (turnCos * other.w + turnSin * other.d) / 2;
    const overlap = (b.d + turnSin * other.w + turnCos * other.d) / 2 - Math.abs(away);
    if (overlap < OVERLAP || between < -TOUCHING) continue;
    const gap = turnSin < PARALLEL && overlap > b.d - OVERLAP ? between : Math.max(between, TOUCHING);
    if (gap >= (along < 0 ? left : right).gap) continue;
    const neighbour: Neighbour = { gap, building: other };
    if (along < 0) left = neighbour;
    else right = neighbour;
  }
  return { left, right };
}
