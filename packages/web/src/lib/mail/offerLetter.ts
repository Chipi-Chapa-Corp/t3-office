import type { Offering } from "../offers/offer.ts";

export const offerLetter: Offering = ({ self, at: [x, z], viewpoint: { isFirstPerson }, mailCorner, props }) =>
  self.sittingOnId || !mailCorner?.canTake({ x, z, isFirstPerson }) ? null : { label: mailCorner.hint, press: () => props.mailStore.take() };
