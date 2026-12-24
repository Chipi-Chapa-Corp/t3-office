import { type ThingRequest, type ThingSignal, type ThingSpot, WORLD_SCALE } from "@t3-office/protocol";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import type { ParticlePool3D } from "../particlePool3d.ts";
import { isSpringy } from "./ballPlay.ts";
import { ThingBearers } from "./bearers.ts";
import { paintOf, specOf } from "./catalog.ts";
import type { Air } from "./effects/moments.ts";
import { ThingEffects } from "./effects/thingEffects.ts";
import { type HandsWorld, ThingHands } from "./thingHands.ts";
import type { ThingMoment } from "./thing.ts";
import { ThingStage } from "./thingStage.ts";
import type { ThingStore } from "./thingStore.ts";

const HEARD_WITHIN = 16;
const KNOCK_SPARKS = 9;
const SCRAPE_SPARKS = 3;
const DRIBBLE_LOUDNESS = 0.45;

export class Things {
  readonly store: ThingStore;
  readonly stage: ThingStage;
  readonly bearers: ThingBearers;
  readonly hands: ThingHands;
  readonly effects: ThingEffects;
  readonly #sounds: () => OfficeSoundEngine;
  readonly #store: ThingStore;
  readonly #ear = { x: 0, z: 0 };
  readonly #sounding = new Set<string>();

  constructor(
    store: ThingStore,
    send: (request: ThingRequest | ThingSignal) => void,
    sounds: () => OfficeSoundEngine,
    sparkle: (at: ThingSpot["at"], count: number) => void,
    particles: () => ParticlePool3D | null,
  ) {
    const carriageOf = (avatarId: string, id: string) => this.bearers.carriageOf(avatarId, id);
    this.store = store;
    this.#sounds = sounds;
    this.#store = store;
    this.bearers = new ThingBearers(store, (id, { x, z }) => {
      const loudness = DRIBBLE_LOUDNESS * this.#loudnessAt(x, z);
      if (loudness > 0) specOf(id)!.sound(sounds(), "knock", loudness);
    });
    this.effects = new ThingEffects(this.bearers, particles, sounds, (x, z) => this.#loudnessAt(x, z));
    this.stage = new ThingStage(store, carriageOf, ({ id, spec, spot: { at } }, bump, strength) => {
      if (spec.body.type === "rigid" && spec.body.sparks) sparkle(at, Math.ceil(strength * (bump === "knock" ? KNOCK_SPARKS : SCRAPE_SPARKS)));
      if (bump === "launch" && isSpringy(spec)) this.bearers.kickFrom(at, strength);
      const loudness = strength * this.#loudnessAt(at[0], at[2]);
      if (loudness > 0 && bump === "score") sounds().playSwish(loudness);
      else if (loudness > 0 && bump !== "launch") spec.sound(sounds(), bump, loudness);
      if (bump === "vanish") this.effects.burst(at, paintOf(id, spec));
    });
    this.hands = new ThingHands(store, this.stage, carriageOf, send, sounds);
    store.listen((id, what) => this.#hear(id, what));
  }

  live(world: HandsWorld, air: Pick<Air, "dt" | "rain" | "particles" | "facing">): void {
    this.#ear.x = world.self.x * WORLD_SCALE;
    this.#ear.z = world.self.y * WORLD_SCALE;
    this.hands.live(world);
    this.#hushTheStopped();
    this.effects.live(this.stage.carried, { ...air, world });
  }

  #hear(id: string, what: Extract<ThingMoment, "step"> | number): void {
    const place = this.#store.get(id)?.place;
    const spec = specOf(id);
    if (!spec || place?.type !== "held") return;
    const at = this.bearers.carriageOf(place.by, id)?.matrix.elements;
    const loudness = at ? this.#loudnessAt(at[12], at[14]) : 0;
    if (loudness === 0) return;
    if (what === "step") spec.sound(this.#sounds(), what, loudness);
    else if (spec.use.type === "ride" || spec.use.type === "play") spec.use.signals.sound(this.#sounds(), what, loudness, id);
    if (spec.use.type === "play") this.#sounding.add(id);
  }

  #hushTheStopped(): void {
    for (const id of this.#sounding) {
      const place = this.#store.get(id)?.place;
      if (place?.type === "held" && place.isUsed) continue;
      const { use } = specOf(id)!;
      if (use.type === "play") use.hush(this.#sounds(), id);
      this.#sounding.delete(id);
    }
  }

  #loudnessAt(x: number, z: number): number {
    return Math.max(0, 1 - Math.hypot(x - this.#ear.x, z - this.#ear.z) / HEARD_WITHIN) ** 1.5;
  }
}
