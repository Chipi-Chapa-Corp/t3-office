import { type Placement, toWorldSpot } from "./plan.ts";
import type { Vec } from "./sculptor.ts";

export interface Perch {
  readonly at: Vec;
  readonly rotY?: number;
}

export interface Perched<T extends Perch> {
  readonly name: string;
  readonly perch: T;
  readonly spot: { readonly x: number; readonly y: number; readonly z: number; readonly rotY: number };
}

export function perchOn<T extends Perch>(perches: Readonly<Record<string, readonly T[]>>, placements: readonly Placement[], place = ""): Perched<T>[] {
  const seen = new Map<string, number>();
  return placements.flatMap((placement) => {
    const { asset, y, rotY, scale } = placement;
    const own = perches[asset];
    if (!own) return [];
    const nth = (seen.get(asset) ?? 0) + 1;
    seen.set(asset, nth);
    const wide = typeof scale === "number" ? scale : scale[0];
    return own.map((perch, i) => {
      const [side, up, ahead] = perch.at;
      return { name: `${place}${asset}-${nth}-${i + 1}`, perch, spot: { ...toWorldSpot(placement, side * wide, ahead), y: y + up, rotY: rotY + (perch.rotY ?? 0) } };
    });
  });
}
