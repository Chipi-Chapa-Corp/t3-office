import { type ThingRequest, type ThingSignal } from "@t3-office/protocol";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { ThingBearers } from "./bearers.ts";
import { specOf } from "./catalog.ts";
import { type HandsWorld, ThingHands } from "./thingHands.ts";
import type { PlayThing, ThingMoment } from "./thing.ts";
import { ThingStage } from "./thingStage.ts";
import type { ThingStore } from "./thingStore.ts";

export class Things {
  readonly stage: ThingStage;
  readonly bearers: ThingBearers;
  readonly hands: ThingHands;
  readonly #sounds: () => OfficeSoundEngine;

  constructor(store: ThingStore, send: (request: ThingRequest | ThingSignal) => void, sounds: () => OfficeSoundEngine) {
    const carriageOf = (avatarId: string, id: string) => this.bearers.carriageOf(avatarId, id);
    this.#sounds = sounds;
    this.bearers = new ThingBearers(store);
    this.stage = new ThingStage(store, carriageOf, ({ spec, spot: { at } }, strength) => {
      spec.sound(this.#playAt(at[0], at[2], strength), "knock");
    });
    this.hands = new ThingHands(store, this.stage, carriageOf, send, sounds);
    store.listen((id, what) => this.#hear(store, id, what));
  }

  live(world: HandsWorld): void {
    this.hands.live(world);
  }

  #hear(store: ThingStore, id: string, what: Extract<ThingMoment, "step"> | number): void {
    const place = store.get(id)?.place;
    const spec = specOf(id);
    if (!spec || place?.type !== "held") return;
    const at = this.bearers.carriageOf(place.by, id)?.matrix.elements;
    if (!at) return;
    const play = this.#playAt(at[12], at[14]);
    if (what === "step") spec.sound(play, what);
    else if (spec.use.type === "ride" || spec.use.type === "play") spec.use.signals.sound(play, what);
  }

  #playAt(x: number, z: number, strength = 1): PlayThing {
    return (name, gain = 1) => this.#sounds().play(name, { at: { x, z }, gain: gain * strength });
  }
}
