import type { ThingRequest } from "@t3-office/protocol";
import type { Vec } from "../world/sculptor.ts";
import { kindOf } from "./catalog.ts";
import type { Made, ThingHome } from "./thing.ts";
import type { HandsWorld, ThingHands } from "./thingHands.ts";
import type { ThingStage } from "./thingStage.ts";
import type { ThingStore } from "./thingStore.ts";

export interface Ware {
  readonly id: string;
  readonly made: Made;
}

export type LyingWare = Ware & { readonly at: Vec };
export type Making = Pick<Extract<ThingRequest, { type: "make_thing" }>, "id" | "what" | "isKept">;

export interface WaresDesk {
  held(kind: string): Ware | null;
  lying(kind: string): readonly LyingWare[];
  kept(kind: string): readonly Ware[];
  make(making: Making, at: Vec): void;
  put(id: string, at: Vec): void;
  display(owner: object, homes: readonly ThingHome[]): void;
}

export class Wares implements WaresDesk {
  readonly #store: ThingStore;
  readonly #stage: ThingStage;
  readonly #hands: ThingHands;
  #world: HandsWorld | null = null;

  constructor(store: ThingStore, stage: ThingStage, hands: ThingHands) {
    this.#store = store;
    this.#stage = stage;
    this.#hands = hands;
  }

  live(world: HandsWorld): void {
    this.#world = world;
  }

  held(kind: string): Ware | null {
    const held = this.#world && this.#store.heldBy(this.#world.selfId);
    return held && kindOf(held.id) === kind ? this.#wareOf(held.id) : null;
  }

  lying(kind: string): LyingWare[] {
    return this.#stage.loose.filter(({ id }) => kindOf(id) === kind && !this.#store.isHome(id)).map(({ id, spot: { at } }) => ({ ...this.#wareOf(id), at }));
  }

  kept(kind: string): Ware[] {
    return [...this.#store.entries()].flatMap(([id, { place }]) => (place.type === "home" && kindOf(id) === kind ? [this.#wareOf(id)] : []));
  }

  make(making: Making, at: Vec): void {
    if (this.#world) this.#hands.make(making, at, this.#world);
  }

  put(id: string, at: Vec): void {
    if (this.#world) this.#hands.put(id, at, this.#world);
  }

  display(owner: object, homes: readonly ThingHome[]): void {
    this.#stage.display(owner, homes);
  }

  #wareOf(id: string): Ware {
    return { id, made: this.#store.get(id)?.made ?? [] };
  }
}
