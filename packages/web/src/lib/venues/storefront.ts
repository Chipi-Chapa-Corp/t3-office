import { ROOM_ECHO } from "../audio/acoustics.ts";
import { flat, type FloorPiece } from "../world/floors.ts";
import type { Opening } from "../world/masonry.ts";
import type { Quad } from "../world/plan.ts";
import { encloseSpace, type HallPlan } from "./hall.ts";

export const THICK = 0.16;

export interface Storefront {
  readonly room: { readonly w: number; readonly d: number; readonly height: number };
  readonly door: Opening;
  readonly windows: readonly Opening[];
}

interface Sunken {
  readonly depth: number;
  readonly pieces: readonly FloorPiece[];
}

export const insideOf = ({ room: { w, d } }: Storefront): Quad => ({ x0: -w / 2, x1: w / 2, z0: -d, z1: 0 });

export function planStorefront(front: Storefront, sunken: Sunken = { depth: 0, pieces: [flat(insideOf(front), 0)] }): HallPlan {
  const quad = insideOf(front);
  const high = front.room.height;
  return {
    spaces: [{ quad, low: -sunken.depth, high }],
    wings: [],
    entrance: 0,
    echo: ROOM_ECHO,
    ...encloseSpace({ quad, low: 0, high }, THICK, THICK, [{ ...front.door, isDoor: true }, ...front.windows.map((window) => ({ ...window, isDoor: false }))]),
    floors: (at) => ({ ...at, pits: [quad], pieces: sunken.pieces }),
  };
}
