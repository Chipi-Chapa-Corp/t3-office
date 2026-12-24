import { FurnitureKindSchema, type OfficeLayout, type PlacedFurniture } from "@t3-office/protocol";
import { createMapOfRooms } from "../../../physics/testing/officeMap.ts";
import { seeded } from "../../../world/random.ts";
import type { Upstairs } from "../../../elsewhere/elsewhere.ts";

const MOST_ROOMS = 14;
const MOST_WORKERS = 9;

function furnish(layout: OfficeLayout, count: number, random: () => number): PlacedFurniture[] {
  const areas = [layout.hallwayRect, layout.hallwayRect, ...layout.rooms.map(({ rect }) => rect)];
  return Array.from({ length: count }, (_, i) => {
    const area = areas[Math.floor(random() * areas.length)]!;
    return {
      id: `piece-${i}`,
      kind: FurnitureKindSchema.options[Math.floor(random() * FurnitureKindSchema.options.length)]!,
      x: area.x + 15 + random() * (area.w - 30),
      y: area.y + 15 + random() * (area.h - 30),
      rotation: random() < 0.6 ? Math.floor(random() * 4) * (Math.PI / 2) : random() * Math.PI * 2,
      lit: false,
    };
  });
}

export function imagineOffice(seed: number): Upstairs {
  const random = seeded(seed * 7919 + 13);
  const rooms = seed === 0 ? 0 : Math.floor(random() * (MOST_ROOMS + 1));
  const layout = createMapOfRooms(Array.from({ length: rooms }, () => (random() < 0.4 ? 0 : Math.floor(random() * MOST_WORKERS))));
  return { door: null, layout, furniture: furnish(layout, seed === 0 ? 0 : Math.floor(random() * 90), random) };
}
