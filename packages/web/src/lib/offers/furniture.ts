import type { FurnitureKind, PlacedFurniture } from "@t3-office/protocol";
import { SITTABLE_FURNITURE } from "../collisions.ts";
import type { Offering } from "./offer.ts";

const SHARED: ReadonlySet<FurnitureKind> = new Set(["meeting_table", "sofa"]);
const REACH = { seated: 118, standing: 96 } as const;

export const offerSharedSeat: Offering = ({ self, furniture, body }) => {
  const seat = self.sittingOnId ? furniture.get(self.sittingOnId) : undefined;
  return seat && SHARED.has(seat.kind) ? { label: null, press: () => body.operate(seat) } : null;
};

export const offerFurniture: Offering = ({ self, furniture, body }) => {
  let nearest: PlacedFurniture | null = null;
  let least: number = self.sittingOnId ? REACH.seated : REACH.standing;
  for (const item of furniture.values()) {
    if (SITTABLE_FURNITURE.has(item.kind) && !SHARED.has(item.kind)) continue;
    const away = Math.hypot(item.x - self.x, item.y - self.y);
    if (away < least) [nearest, least] = [item, away];
  }
  const item = nearest;
  return item && { label: null, press: () => body.operate(item) };
};
