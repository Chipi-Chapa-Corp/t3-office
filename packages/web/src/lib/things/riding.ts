import type { BearerBody } from "./bearerBody.ts";
import { Blader } from "./blader3d.ts";
import { Castors } from "./castors.ts";
import { ChairRacer } from "./chairRacer3d.ts";
import { Cyclist } from "./cyclist3d.ts";
import type { Rider } from "./rider.ts";
import { Scooterist } from "./scooterist3d.ts";
import type { Runner } from "./shoving.ts";
import { Skater } from "./skater3d.ts";
import { BLADE_TRICKS, BOARD_TRICKS, SCOOTER_TRICKS } from "./skateTricks.ts";
import { Skating, type Wheels } from "./skating.ts";
import type { RideOn } from "./thing.ts";

const TRICKS = { board: BOARD_TRICKS, scooter: SCOOTER_TRICKS, blades: BLADE_TRICKS } as const;

export function wheelsOf({ type }: RideOn, runners: () => Iterable<Runner>, onKick: () => void): Wheels | null {
  if (type === "bicycle") return null;
  return type === "chair" ? new Castors(runners, onKick) : new Skating(TRICKS[type].length);
}

export function riderFor(on: RideOn, body: BearerBody, yaw: number): Rider {
  if (on.type === "bicycle") return new Cyclist(body, on, yaw);
  if (on.type === "chair") return new ChairRacer(body, yaw);
  if (on.type === "scooter") return new Scooterist(body, yaw);
  return on.type === "blades" ? new Blader(body, yaw) : new Skater(body, yaw);
}
