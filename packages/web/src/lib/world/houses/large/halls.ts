import type { Building, HallKind } from "../../plan.ts";
import type { Site } from "../../site.ts";
import { glazeDepartmentStore, raiseDepartmentStore } from "./departmentStore.ts";
import { glazeMarketHall, raiseMarketHall } from "./marketHall.ts";
import { glazeShoppingCentre, raiseShoppingCentre } from "./shoppingCentre.ts";
import { glazeTownHall, raiseTownHall } from "./townHall.ts";

export interface Hall {
  readonly raise: (site: Site, building: Building) => void;
  readonly glaze: (site: Site) => void;
}

export const HALLS: Readonly<Record<HallKind, Hall>> = {
  shopping_centre: { raise: raiseShoppingCentre, glaze: glazeShoppingCentre },
  market_hall: { raise: raiseMarketHall, glaze: glazeMarketHall },
  town_hall: { raise: raiseTownHall, glaze: glazeTownHall },
  department_store: { raise: raiseDepartmentStore, glaze: glazeDepartmentStore },
};
