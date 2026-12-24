import type { Building, BuildingKind, HallKind } from "../../plan.ts";
import type { Site } from "../../site.ts";
import { glazeMarketHall, raiseMarketHall } from "./marketHall.ts";
import { glazeShoppingCentre, raiseShoppingCentre } from "./shoppingCentre.ts";

export interface Hall {
  readonly raise: (site: Site, building: Building) => void;
  readonly glaze: (site: Site) => void;
}

export const HALLS: Readonly<Record<HallKind, Hall>> = {
  shopping_centre: { raise: raiseShoppingCentre, glaze: glazeShoppingCentre },
  market_hall: { raise: raiseMarketHall, glaze: glazeMarketHall },
};

export const isLarge = (kind: BuildingKind): kind is HallKind => kind in HALLS;
