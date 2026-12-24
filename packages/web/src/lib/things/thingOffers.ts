import { WORLD_SCALE } from "@t3-office/protocol";
import { isMachine } from "@t3-office/protocol";
import type { Offering } from "../offers/offer.ts";

export const offerThing: Offering = ({ self, feet, freeSeat, handsWorld, rivalDistance: toFurniture, place, things: { hands }, body }) => {
  if ((self.sittingOnId && isMachine(self.sittingOnId)) || (freeSeat && hands.isWishingForSeat(handsWorld))) return null;
  const deed = feet && place.shops.venues.deedNear(feet, self.angle);
  const rivalDistance = deed ? Math.min(toFurniture, deed.away / WORLD_SCALE) : toFurniture;
  const press = () => {
    hands.pressUse(handsWorld, rivalDistance);
    body.tellWhereIAm();
  };
  return { label: hands.hint(handsWorld, rivalDistance), press: hands.isUsable(handsWorld, rivalDistance) ? press : null, shines: hands.noticed(handsWorld, rivalDistance) };
};

export const offerPaint: Offering = ({ body }) => ({ label: null, press: body.aimPaint() });
