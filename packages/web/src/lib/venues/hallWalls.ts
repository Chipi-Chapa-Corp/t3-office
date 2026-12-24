import type { RaisedBlock } from "../world/architecture.ts";
import type { Stance } from "../world/plan.ts";
import type { Trade } from "../world/trades.ts";
import { raiseHall } from "./bowling/shell.ts";
import { raiseLibrary } from "./library/rotundaShell.ts";

export const HALL_WALLS: Readonly<Partial<Record<Trade, (at: Stance) => RaisedBlock>>> = { BOWLING: raiseHall, LIBRARY: raiseLibrary };
