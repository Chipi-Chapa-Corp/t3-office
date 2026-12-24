import type { AvatarState, ThingRequest, VehicleKind } from "@t3-office/protocol";
import { kindOf } from "./catalog.ts";
import { spareOf } from "./racks.ts";
import type { HeldThing } from "./thingStore.ts";

const KIND = "skateboard";

export type Ride = VehicleKind | "skateboard";

export function boardUnderFeet(rider: Pick<AvatarState, "id" | "x" | "y" | "sittingOnId">, held: HeldThing | null): ThingRequest | null {
  if (rider.sittingOnId) return null;
  if (!held) return { type: "take_thing", id: spareOf(KIND, rider.id), x: rider.x, y: rider.y, isUsed: true };
  return kindOf(held.id) === KIND ? { type: "use_thing", id: held.id, step: held.step, isUsed: !held.isUsed } : null;
}
