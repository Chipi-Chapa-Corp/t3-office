import type { Building, HallKind } from "../../plan.ts";
import type { Site } from "../../site.ts";
import { glazeMarketHall, raiseMarketHall } from "./marketHall.ts";

export interface Hall {
  readonly raise: (site: Site, building: Building) => void;
  readonly glaze: (site: Site) => void;
}

export const HALLS: Readonly<Record<HallKind, Hall>> = {
  market_hall: { raise: raiseMarketHall, glaze: glazeMarketHall },
};
