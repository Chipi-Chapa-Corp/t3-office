import { Package } from "../venues/venuePackage.ts";
import type { Eggs } from "./eggs.ts";
import eggPack from "./models.ts?pack";

export function orderEggs(): Package<typeof Eggs> {
  return new Package(() => import("./eggs.ts").then(({ Eggs: plan }) => ({ default: plan })), eggPack);
}
