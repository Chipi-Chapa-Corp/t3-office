import type { HallPlan } from "../hall.ts";
import { planMallFloors } from "./mallFloors.ts";
import { callOf } from "./mallLift.ts";
import { INSIDE, VAULT } from "./mallPlan.ts";
import { MALL_ENCLOSURE } from "./mallWalls.ts";

export const MALL_HALL: HallPlan = {
  ...MALL_ENCLOSURE,
  spaces: [{ quad: INSIDE, low: 0, high: VAULT.ridge }],
  wings: [],
  entrance: 0,
  echo: 0.5,
  floors: (at, notes) =>
    planMallFloors(at, {
      get call() {
        return callOf(notes);
      },
    }),
};
