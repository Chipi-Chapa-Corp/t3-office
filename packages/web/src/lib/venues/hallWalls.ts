import type { RaisedBlock } from "../world/architecture.ts";
import type { Hall } from "../world/halls.ts";
import type { Trade } from "../world/trades.ts";
import { raiseHall } from "./bowling/shell.ts";
import { raiseLantern } from "./mall/shell.ts";

export const HALL_WALLS: Readonly<Partial<Record<Trade, (hall: Hall) => RaisedBlock>>> = { BOWLING: raiseHall, "THE LANTERN": raiseLantern };
