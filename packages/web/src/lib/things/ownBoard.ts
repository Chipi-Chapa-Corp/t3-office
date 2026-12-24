import type { AvatarState, ThingRequest, VehicleKind } from "@t3-office/protocol";
import type { HeldThing } from "./thingStore.ts";

const KIND = "skateboard:";

export type Ride = VehicleKind | "skateboard";

export function boardUnderFeet(rider: Pick<AvatarState, "id" | "x" | "y" | "sittingOnId">, held: HeldThing | null): ThingRequest | null {
  if (rider.sittingOnId) return null;
  if (!held) return { type: "take_thing", id: `${KIND}${rider.id.toLowerCase().replace(/[^a-z0-9_-]/g, "-").slice(-64)}`, x: rider.x, y: rider.y, isUsed: true };
  return held.id.startsWith(KIND) ? { type: "use_thing", id: held.id, step: held.step, isUsed: !held.isUsed } : null;
}
