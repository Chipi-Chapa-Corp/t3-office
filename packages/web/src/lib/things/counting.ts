import type { ThingRequest, ThingSpot } from "@t3-office/protocol";
import { tally } from "./kinds/tally.ts";
import type { FoundThing } from "./thingStage.ts";
import type { ThingStore } from "./thingStore.ts";

const WITHIN_SIGHT = 7;

export class Counting {
  readonly #store: ThingStore;
  #sentOff: { readonly id: string; readonly spot: ThingSpot } | null = null;
  #basket: ThingSpot["at"] | null = null;

  constructor(store: ThingStore) {
    this.#store = store;
  }

  note(request: ThingRequest): void {
    if (request.type === "put_thing" || request.type === "kick_thing") this.#sentOff = request;
  }

  noteBasket(id: string, at: ThingSpot["at"]): void {
    const place = this.#store.get(id)?.place;
    const isOwn = place?.type === "left" && this.#sentOff?.id === id && place.spot.at.every((value, axis) => value === this.#sentOff!.spot.at[axis]);
    if (isOwn) this.#basket = at;
  }

  due(loose: readonly FoundThing[]): FoundThing | null {
    if (!this.#basket) return null;
    const [x, , z] = this.#basket;
    this.#basket = null;
    const awayFrom = ({ spot: { at } }: FoundThing) => Math.hypot(at[0] - x, at[2] - z);
    return loose.filter((thing) => thing.spec === tally && awayFrom(thing) < WITHIN_SIGHT).sort((a, b) => awayFrom(a) - awayFrom(b))[0] ?? null;
  }
}
