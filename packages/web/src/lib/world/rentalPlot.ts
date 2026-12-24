import { SIGNS } from "./houseRow.ts";
import { FRONT, ROAD_Y } from "./levels.ts";
import type { Footing, Quad } from "./plan.ts";
import { THEME } from "./theme.ts";
import type { TownLines, TownPlan } from "./townPlan.ts";

const PLOT = { west: 71.1, east: 83.8, south: 30.9 } as const;
const YARD = { west: 72.6, east: 83, north: 9.1, south: 30 } as const;
const LANE_WEST = 79.6;
const OFFICE = { kind: "shop", style: "deco", wall: "stucco", roof: "crown", color: 0xefe0bf, floors: 1, w: 8, d: 7, seed: 11109, address: null } as const;
const OFFICE_WEST = 71.2;
const GATE = { west: 79.8, south: 6.6 } as const;
const PLACE = { width: 2.6, length: 5, count: 8 } as const;
const LINE = { half: 0.05, color: 0xf6efdf } as const;
const HEDGE = { west: 72.15, east: 83.42, south: 30.45, beside: 0.6 } as const;
const LAMPS = [14, 25] as const;

export interface RentalPlot {
  readonly ground: Quad;
  readonly yard: Quad;
  readonly lane: Quad;
  readonly office: Footing;
  readonly places: readonly Footing[];
  readonly gate: Footing;
}

export function plotRental({ wi, so }: Pick<TownLines, "wi" | "so">): RentalPlot {
  const area = (x0: number, x1: number, z0: number, z1: number): Quad => ({ x0: wi + x0, x1: wi + x1, z0: so + z0, z1: so + z1 });
  return {
    ground: area(PLOT.west, PLOT.east, FRONT, PLOT.south),
    yard: area(YARD.west, YARD.east, YARD.north, YARD.south),
    lane: area(LANE_WEST, YARD.east, 0, YARD.north),
    office: { x: wi + OFFICE_WEST + OFFICE.w / 2, z: so + FRONT, rotY: Math.PI },
    places: Array.from({ length: PLACE.count }, (_, i) => ({ x: wi + YARD.west + PLACE.length / 2, z: so + YARD.south - (i + 0.5) * PLACE.width, rotY: Math.PI / 2 })),
    gate: { x: wi + GATE.west, z: so + GATE.south, rotY: 0 },
  };
}

export function layRental(town: TownPlan): void {
  const { lines: { wi, so }, surfaces } = town;
  const { ground, yard, lane, office, places } = plotRental(town.lines);
  town.vacate(ground);
  town.build({ ...OFFICE, ...office, sign: SIGNS.indexOf("CAR RENTAL") });
  for (const quad of [yard, lane]) {
    town.yards.push(quad);
    surfaces.rect(quad, ROAD_Y, "asphalt", THEME.asphalt);
  }
  for (let i = 0; i <= places.length; i += 1) {
    const z = yard.z1 - i * PLACE.width;
    surfaces.rect({ x0: yard.x0, x1: yard.x0 + PLACE.length, z0: z - LINE.half, z1: z + LINE.half }, ROAD_Y + 0.008, "flat", LINE.color);
  }
  town.hedge([wi + HEDGE.west, yard.z0 + 0.2], [wi + HEDGE.west, so + HEDGE.south]);
  town.hedge([wi + HEDGE.west + 0.25, so + HEDGE.south], [wi + HEDGE.east - 0.25, so + HEDGE.south]);
  const ends = [2.4, ...LAMPS.flatMap((z) => [z - HEDGE.beside, z + HEDGE.beside]), HEDGE.south];
  for (let i = 0; i < ends.length; i += 2) town.hedge([wi + HEDGE.east, so + ends[i]!], [wi + HEDGE.east, so + ends[i + 1]!]);
  for (const z of LAMPS) town.lamp(wi + HEDGE.east, so + z, Math.PI / 2);
}
