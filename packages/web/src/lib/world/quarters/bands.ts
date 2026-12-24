import { WALK_WIDTH } from "../levels.ts";
import type { GroundPainter, SurfaceKind } from "../plan.ts";
import { spotOnLane } from "../streets/streets.ts";
import { ROAD_HALF, type Way } from "../streets/ways.ts";

export type Edge = (z: number) => number;
export type Band = readonly (readonly [z: number, west: number, east: number])[];

const ROW = 2;
const BISECTIONS = 24;

export function besideWay({ centre }: Way, side: 1 | -1, pad = 0): Edge {
  const aside = side * (ROAD_HALF + WALK_WIDTH + pad);
  return (z) => {
    let [north, south] = [0, centre.length];
    for (let i = 0; i < BISECTIONS; i += 1) {
      const middle = (north + south) / 2;
      if (spotOnLane(centre, middle, aside).z < z) north = middle;
      else south = middle;
    }
    return spotOnLane(centre, north, aside).x;
  };
}

export function layBand(z0: number, z1: number, west: Edge, east: Edge): Band {
  const rows = Math.ceil((z1 - z0) / ROW);
  return Array.from({ length: rows + 1 }, (_, i) => {
    const z = z0 + ((z1 - z0) * i) / rows;
    return [z, west(z), east(z)];
  });
}

export function isInBand(band: Band, x: number, z: number): boolean {
  const [north, south] = [band[0]![0], band.at(-1)![0]];
  if (z < north || z > south) return false;
  const row = Math.min(band.length - 2, Math.floor(((z - north) / (south - north)) * (band.length - 1)));
  const [[z0, west0, east0], [z1, west1, east1]] = [band[row]!, band[row + 1]!];
  const share = (z - z0) / (z1 - z0);
  return x >= west0 + (west1 - west0) * share && x <= east0 + (east1 - east0) * share;
}

export function paintBand(surfaces: GroundPainter, band: Band, y: number, kind: SurfaceKind, color: number): void {
  surfaces.strip(band.map(([z, west]) => [west, z]), band.map(([z, , east]) => [east, z]), y, kind, color);
}
