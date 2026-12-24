import { type AvatarState, RIDES, spareOf, type ThingRequest, type ThingSignal } from "@t3-office/protocol";
import { kindOf } from "./catalog.ts";
import type { HeldThing } from "./thingStore.ts";

export const LAST_RIDE_KEY = "t3-office:last-vehicle";

const rideNamed = (kind: string | null) => RIDES.find((ride) => ride === kind) ?? null;

export const rideOf = (request: ThingRequest | ThingSignal) =>
  (request.type === "take_thing" || request.type === "use_thing") && request.isUsed ? rideNamed(kindOf(request.id)) : null;

export function rideUnderFeet({ id, x, y, sittingOnId }: Pick<AvatarState, "id" | "x" | "y" | "sittingOnId">, held: HeldThing | null, last: string | null): ThingRequest | null {
  if (sittingOnId) return null;
  if (held) return rideNamed(kindOf(held.id)) && { type: "use_thing", id: held.id, step: held.step, isUsed: !held.isUsed };
  const ride = rideNamed(last);
  return ride && { type: "take_thing", id: spareOf(ride, id), x, y, isUsed: true };
}
