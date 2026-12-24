import type { Trade } from "../world/trades.ts";
import { BOWLING_HALL } from "./bowling/hallPlan.ts";
import type { HallPlan } from "./hall.ts";
import { LIBRARY_HALL } from "./library/hallPlan.ts";
import { POTTERY_HALL } from "./pottery/hallPlan.ts";

export interface VenueFront {
  readonly name: string;
  readonly trade: Trade;
  readonly hall?: HallPlan;
}

export const VENUES: readonly VenueFront[] = [
  { name: "tea_house", trade: "TEA HOUSE" },
  { name: "cheese_cellar", trade: "DELI" },
  { name: "pharmacy", trade: "PHARMACY" },
  { name: "pottery", trade: "POTTERY", hall: POTTERY_HALL },
  { name: "ramen", trade: "RAMEN" },
  { name: "pizza", trade: "PIZZA" },
  { name: "car_rental", trade: "CAR RENTAL" },
  { name: "bowling", trade: "BOWLING", hall: BOWLING_HALL },
  { name: "library", trade: "LIBRARY", hall: LIBRARY_HALL },
];

export function venueOf(trade: Trade): VenueFront | undefined {
  return VENUES.find((venue) => venue.trade === trade);
}
