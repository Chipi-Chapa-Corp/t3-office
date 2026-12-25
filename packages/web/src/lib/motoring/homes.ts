import type { Neighbourhood } from "../world/neighbourhood.ts";
import type { Footing } from "../world/plan.ts";
import { FOR_HIRE, type HiredCar, keyOf, UNDER_COVER } from "./hire.ts";
import type { MotorHome } from "./models.ts";

const NEAREST_TO_THE_LANE = 6;

export const TIME_MACHINE = "motor:delorean-1";
const STAINLESS = 0xa3acb5;

export const parkHidden = ({ town }: Pick<Neighbourhood, "town">): readonly MotorHome[] =>
  town.placements.filter(({ asset }) => asset === "skid_marks").map(({ x, z, rotY }) => ({ id: TIME_MACHINE, model: "delorean", x, z, yaw: rotY, paint: STAINLESS, key: null }));

export function parkMotors({ plan: { rental: { places }, mopeds } }: Pick<Neighbourhood, "plan">): readonly MotorHome[] {
  const parkAt = ({ name, model, paint }: HiredCar, { x, z, rotY }: Footing, key: string | null = null): MotorHome => ({ id: `motor:${name}`, model, x, z, yaw: rotY, paint, key });
  return [
    parkAt(UNDER_COVER, places[0]!),
    ...FOR_HIRE.map((car, i) => parkAt(car, places[NEAREST_TO_THE_LANE - i]!, keyOf(car))),
    ...mopeds.map((moped, i) => parkAt({ name: `moped-${i + 1}`, model: "scooter", paint: moped.paint }, moped)),
  ];
}
