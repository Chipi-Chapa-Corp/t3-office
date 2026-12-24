import { VINYL_TRACKS, type VinylTrackId } from "@t3-office/protocol";
import type { Vec } from "../../world/sculptor.ts";
import type { Storefront } from "../storefront.ts";

export const ROOM = { w: 10, d: 12, height: 4.2 } as const;
export const DOOR = { x: 1.25, y: 0, w: 1.5, h: 2.4 } as const;
export const RECORD_SHOP = { room: ROOM, door: DOOR, windows: [{ x: -2.35, y: 0.5, w: 4.5, h: 1.9 }, { x: 3.55, y: 0.5, w: 2.3, h: 1.9 }] } as const satisfies Storefront;
export const PIT = { x: 0.3, z: -7.6, rim: 2.95, wall: 2.62, bench: 1.78, depth: 0.72, cushion: 0.42, gap: 0.24, opensAt: Math.PI, lamp: 2.2 } as const;
export const PIT_SEATS = 12;
export const PIT_SEAT = (Math.PI * 2 - PIT.gap * 2) / PIT_SEATS;
export const CONSOLE = { w: 1.72, d: 0.62, h: 0.86 } as const;
export const DECKS = [-0.5, 0.5].map((across): Vec => [across, CONSOLE.h + 0.09, 0.03]);
export const SLEEVE = { side: 0.36, thick: 0.008 } as const;
export const RAIL = { length: 2.7, holds: 7, pitch: 0.385 } as const;
export const TABLE = { shell: 1.06, till: 0.96 } as const;
export const BARREL = { radius: 0.27, axle: 1.06, tooth: 0.15 } as const;

export interface Rack {
  readonly facings: readonly (1 | -1)[];
  readonly bins: number;
}

export const RACKS = { wall: { facings: [1], bins: 9 }, island: { facings: [1, -1], bins: 5 } } as const satisfies Readonly<Record<string, Rack>>;
export const BIN = { width: 0.4875, depth: 0.68, floor: 0.52 } as const;

export interface Bin {
  readonly along: number;
  readonly aside: number;
  readonly turn: number;
}

export function binsOf({ facings, bins }: Rack): Bin[] {
  return facings.flatMap((facing, side) =>
    Array.from({ length: bins }, (_, i) => ({ along: (i + 0.5 - bins / 2) * BIN.width, aside: (side - (facings.length - 1) / 2) * BIN.depth, turn: facing > 0 ? 0 : Math.PI })),
  );
}

export const ALBUMS: readonly VinylTrackId[] = VINYL_TRACKS.map(({ id }) => id);
export const sleeveOf = (album: VinylTrackId) => `sleeve_${album}`;
