import type { Offering } from "../offers/offer.ts";
import type { ThingStore } from "../things/thingStore.ts";

const ON_ITS_HOOK = /^goods:car_rental__(key_[a-z]+)-/;
const ABOVE_THE_DOOR = 1.5;

export class DoorKeys {
  #version = -1;
  #taken: ReadonlySet<string> = new Set();

  takenFrom(things: Pick<ThingStore, "version" | "entries">): ReadonlySet<string> {
    if (this.#version !== things.version) {
      this.#version = things.version;
      this.#taken = new Set([...things.entries()].flatMap(([id, { place }]) => (place.type === "home" ? [] : (ON_ITS_HOOK.exec(id)?.[1] ?? []))));
    }
    return this.#taken;
  }
}

export const offerLocked: Offering = ({ self, at, motors }) => {
  if (!motors || self.sittingOnId) return null;
  const pose = motors.lockedNear(at)?.pose;
  return pose ? { label: { at: [pose.x, pose.y + ABOVE_THE_DOOR, pose.z], keys: [], note: "Locked. Its key hangs in the car rental" }, press: null } : null;
};
