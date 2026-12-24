import type { RaisedBlock } from "../world/architecture.ts";
import type { Stance } from "../world/plan.ts";
import type { Trade } from "../world/trades.ts";
import { raisePottery } from "./pottery/house.ts";

export const HALL_WALLS: Readonly<Partial<Record<Trade, (at: Stance) => RaisedBlock>>> = { POTTERY: raisePottery };
