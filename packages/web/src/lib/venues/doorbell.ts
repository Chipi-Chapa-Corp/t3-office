import type * as THREE from "three";
import type { BenchStore } from "../benchStore.ts";
import { KNOCKING, LATCH } from "../homes/fittings/rings.ts";
import { type Stance, toWorldSpot } from "../world/plan.ts";
import { ARM } from "./atHand.ts";
import type { LivingVenue, VenueFrame } from "./livingVenue.ts";
import type { Threshold } from "./premises.ts";
import type { Deed, Ring } from "./venue.ts";

const STOREY_APART = 2;
const HEARD_WITHIN = 12;
const KNOCK_HEIGHT = 1.35;
const SILENCE = 5;
export const ANSWERED_AFTER = 1.1;

type Entry = "knock" | "key";
export type FoundDeed = ReturnType<LivingVenue["deedNear"]>;
const VERBS: Readonly<Record<Entry, string>> = { knock: "Knock", key: "Take the key from under the mat" };
const RINGS: Readonly<Record<Entry, Ring>> = { knock: KNOCKING, key: LATCH };

export class Doorbell {
  #hour = 0;
  #heardAt: number | null = null;

  constructor(
    readonly note: string,
    readonly stance: Stance,
    readonly door: Threshold,
  ) {}

  listen({ benches, clock, hour, sounds }: Pick<VenueFrame, "benches" | "clock" | "hour" | "sounds">): number {
    this.#hour = hour;
    const rung = benches.get(this.note);
    const since = rung ? clock - rung.at / 1000 : Infinity;
    if (rung && rung.at !== this.#heardAt && since < ANSWERED_AFTER) {
      sounds.at(this.stance, HEARD_WITHIN).play(RINGS[rung.work as Entry]);
      this.#heardAt = rung.at;
    }
    return since;
  }

  deedNear(feet: THREE.Vector3, benches: BenchStore): FoundDeed {
    const { stance, door, note } = this;
    if (Math.abs(feet.y - stance.y) > STOREY_APART) return null;
    const { x, z } = toWorldSpot(stance, door.x, door.z);
    const away = Math.hypot(x - feet.x, z - feet.z);
    if (away > ARM) return null;
    const entry: Entry = door.isOut(this.#hour) ? "key" : "knock";
    const deed: Deed = { at: [door.x, KNOCK_HEIGHT, door.z], verb: VERBS[entry], press: () => benches.work(note, entry) };
    return { ...deed, away, hint: { at: [x, stance.y + KNOCK_HEIGHT, z], keys: [["E", deed.verb]] } };
  }
}

export class EmptyFlat {
  readonly #bell: Doorbell;
  #isSilent = false;

  constructor(bell: Doorbell) {
    this.#bell = bell;
  }

  listen(frame: VenueFrame): void {
    const since = this.#bell.listen(frame);
    this.#isSilent = since > ANSWERED_AFTER && since < SILENCE;
  }

  deedNear(feet: THREE.Vector3, benches: BenchStore): FoundDeed {
    const deed = this.#bell.deedNear(feet, benches);
    return deed && this.#isSilent ? { ...deed, hint: { ...deed.hint, note: "Nobody home" } } : deed;
  }
}
