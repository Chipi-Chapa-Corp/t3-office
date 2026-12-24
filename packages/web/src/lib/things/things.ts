import { type ThingRequest, type ThingSignal, type ThingSpot, WORLD_SCALE } from "@t3-office/protocol";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { ThingBearers } from "./bearers.ts";
import { specOf } from "./catalog.ts";
import { type HandsWorld, ThingHands } from "./thingHands.ts";
import type { ThingMoment } from "./thing.ts";
import { ThingStage } from "./thingStage.ts";
import type { ThingStore } from "./thingStore.ts";

const HEARD_WITHIN = 16;
const KNOCK_SPARKS = 9;
const SCRAPE_SPARKS = 3;

export class Things {
  readonly store: ThingStore;
  readonly stage: ThingStage;
  readonly bearers: ThingBearers;
  readonly hands: ThingHands;
  readonly #sounds: () => OfficeSoundEngine;
  readonly #ear = { x: 0, z: 0 };

  constructor(store: ThingStore, send: (request: ThingRequest | ThingSignal) => void, sounds: () => OfficeSoundEngine, sparkle: (at: ThingSpot["at"], count: number) => void) {
    const carriageOf = (avatarId: string, id: string) => this.bearers.carriageOf(avatarId, id);
    this.store = store;
    this.#sounds = sounds;
    this.bearers = new ThingBearers(store);
    this.stage = new ThingStage(store, carriageOf, ({ spec, spot: { at } }, bump, strength) => {
      if (spec.body.type === "rigid" && spec.body.sparks) sparkle(at, Math.ceil(strength * (bump === "knock" ? KNOCK_SPARKS : SCRAPE_SPARKS)));
      const loudness = strength * this.#loudnessAt(at[0], at[2]);
      if (loudness > 0) spec.sound(sounds(), bump, loudness);
    });
    this.hands = new ThingHands(store, this.stage, carriageOf, send, sounds);
    store.listen((id, what) => this.#hear(store, id, what));
  }

  live(world: HandsWorld): void {
    this.#ear.x = world.self.x * WORLD_SCALE;
    this.#ear.z = world.self.y * WORLD_SCALE;
    this.hands.live(world);
  }

  #hear(store: ThingStore, id: string, what: Extract<ThingMoment, "step"> | number): void {
    const place = store.get(id)?.place;
    const spec = specOf(id);
    if (!spec || place?.type !== "held") return;
    const at = this.bearers.carriageOf(place.by, id)?.matrix.elements;
    const loudness = at ? this.#loudnessAt(at[12], at[14]) : 0;
    if (loudness === 0) return;
    if (what === "step") spec.sound(this.#sounds(), what, loudness);
    else if (spec.use.type === "ride" || spec.use.type === "play") spec.use.signals.sound(this.#sounds(), what, loudness);
  }

  #loudnessAt(x: number, z: number): number {
    return Math.max(0, 1 - Math.hypot(x - this.#ear.x, z - this.#ear.z) / HEARD_WITHIN) ** 1.5;
  }
}
