import type { FloorPlan } from "../world/floors.ts";
import type { Quad, Stance } from "../world/plan.ts";
import type { SharedNotes } from "./venue.ts";

export interface Space {
  readonly quad: Quad;
  readonly low: number;
  readonly high: number;
}

export interface Opening {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly isDoor: boolean;
}

export interface Enclosure {
  readonly front: number;
  readonly walls: readonly Space[];
  readonly doors: readonly Space[];
  readonly blinds: readonly Opening[];
  readonly entrances: readonly number[];
}

export interface Reach {
  readonly open: number;
  readonly close: number;
}

export interface Wing {
  readonly folder: string;
  readonly spaces: readonly Space[];
  readonly entry: readonly [across: number, out: number];
  readonly reach: Reach;
  roomForEyes(out: number, up: number): number;
}

export interface HallPlan extends Enclosure {
  readonly spaces: readonly Space[];
  readonly wings: readonly Wing[];
  readonly entrance: number;
  readonly echo: number;
  floors(at: Stance, notes: Pick<SharedNotes, "read">): FloorPlan;
}

export function encloseSpace({ quad: { x0, x1, z0, z1 }, low, high }: Space, thick: number, face: number, openings: readonly Opening[]): Enclosure {
  const front = (from: number, to: number): Space => ({ quad: { x0: from, x1: to, z0: z1, z1: z1 + face }, low, high });
  const doors = openings.filter(({ isDoor }) => isDoor).toSorted((a, b) => a.x - b.x);
  const edges = [x0 - thick, ...doors.flatMap(({ x, w }) => [x - w / 2, x + w / 2]), x1 + thick];
  return {
    front: z1,
    walls: [
      ...Array.from({ length: doors.length + 1 }, (_, i) => front(edges[i * 2]!, edges[i * 2 + 1]!)),
      { quad: { x0: x0 - thick, x1: x1 + thick, z0: z0 - thick, z1: z0 }, low, high },
      { quad: { x0: x0 - thick, x1: x0, z0, z1 }, low, high },
      { quad: { x0: x1, x1: x1 + thick, z0, z1 }, low, high },
    ],
    doors: doors.map(({ x, w }) => front(x - w / 2, x + w / 2)),
    blinds: openings,
    entrances: doors.map(({ x }) => x),
  };
}
