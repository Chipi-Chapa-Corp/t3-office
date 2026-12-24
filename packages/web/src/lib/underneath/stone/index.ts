import { Package } from "../../venues/venuePackage.ts";
import stonePack from "./models.ts?pack";
import type { TheStone } from "./theStone.ts";

export function orderStone(): Package<typeof TheStone> {
  return new Package(() => import("./theStone.ts").then(({ TheStone: plan }) => ({ default: plan })), stonePack);
}
