import type { Trade } from "../world/trades.ts";

export interface VenueFront {
  readonly name: string;
  readonly trade: Trade;
}

export const VENUES: readonly VenueFront[] = [
  { name: "tea_house", trade: "TEA HOUSE" },
  { name: "pharmacy", trade: "PHARMACY" },
];

export function venueOf(trade: Trade): VenueFront | undefined {
  return VENUES.find((venue) => venue.trade === trade);
}
