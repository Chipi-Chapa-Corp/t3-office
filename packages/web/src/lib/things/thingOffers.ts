import { isMachine } from "@t3-office/protocol";
import type { Offering } from "../offers/offer.ts";

export const offerThing: Offering = ({ self, freeSeat, handsWorld, rivalDistance, things: { hands }, body }) => {
  if ((self.sittingOnId && isMachine(self.sittingOnId)) || (freeSeat && hands.isWishingForSeat(handsWorld))) return null;
  const press = () => {
    hands.pressUse(handsWorld, rivalDistance);
    body.tellWhereIAm();
  };
  return { label: hands.hint(handsWorld, rivalDistance), press: hands.isUsable(handsWorld, rivalDistance) ? press : null, shines: hands.noticed(handsWorld, rivalDistance) };
};

export const offerPaint: Offering = ({ body }) => ({ label: null, press: body.aimPaint() });
