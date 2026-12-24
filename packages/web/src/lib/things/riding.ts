import type { BearerBody } from "./bearerBody.ts";
import { Blader } from "./blader3d.ts";
import { Cyclist } from "./cyclist3d.ts";
import type { Rider } from "./rider.ts";
import { Scooterist } from "./scooterist3d.ts";
import { Skater } from "./skater3d.ts";
import { BLADE_TRICKS, BOARD_TRICKS, SCOOTER_TRICKS, type Trick } from "./skateTricks.ts";
import type { RideOn } from "./thing.ts";

const TRICKS = { board: BOARD_TRICKS, scooter: SCOOTER_TRICKS, blades: BLADE_TRICKS, bicycle: null } as const satisfies Record<RideOn["type"], readonly Trick[] | null>;

export const tricksOn = ({ type }: RideOn): readonly Trick[] | null => TRICKS[type];

export function riderFor(on: RideOn, body: BearerBody, yaw: number): Rider {
  if (on.type === "bicycle") return new Cyclist(body, on, yaw);
  if (on.type === "scooter") return new Scooterist(body, yaw);
  return on.type === "blades" ? new Blader(body, yaw) : new Skater(body, yaw);
}
