import type { RaisedBlock } from "../world/architecture.ts";
import type { Hall } from "../world/halls.ts";
import type { Lot } from "../world/houses/house.ts";
import type { Trade } from "../world/trades.ts";
import { raiseHall } from "./bowling/shell.ts";
import { raiseLibrary } from "./library/rotundaShell.ts";
import { raiseLantern } from "./mall/shell.ts";
import { raisePetShop } from "./pets/front.ts";
import { raisePottery } from "./pottery/house.ts";
import { raiseRecordShop } from "./records/front.ts";

export const HALL_WALLS: Readonly<Partial<Record<Trade, (hall: Hall, lot: Lot) => RaisedBlock>>> = { BOWLING: raiseHall, LIBRARY: raiseLibrary, POTTERY: raisePottery, "THE LANTERN": raiseLantern, PETS: raisePetShop, RECORDS: raiseRecordShop };
