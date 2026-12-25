import type { Offering } from "../offers/offer.ts";

export const offerGift: Offering = ({ stage }) => stage.eggs?.offerNear({ isForGifts: true }) ?? null;
export const offerEgg: Offering = ({ stage }) => stage.eggs?.offerNear({ isForGifts: false }) ?? null;
