import { Package } from "../../venues/venuePackage.ts";
import type { TheStone } from "./theStone.ts";

const PACKS = import.meta.glob<string>("./models.ts", { query: "?pack", import: "default", eager: true });

export function orderStone(): Package<typeof TheStone> {
  return new Package(() => import("./theStone.ts").then(({ TheStone: plan }) => ({ default: plan })), PACKS["./models.ts"]!);
}
