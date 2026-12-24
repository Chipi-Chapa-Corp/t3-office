import { type ThingRequest, type ThingSignal, type ThingSpot, WORLD_SCALE } from "@t3-office/protocol";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import * as THREE from "three";
import type { ParticlePool3D } from "../particlePool3d.ts";
import { isSpringy } from "./ballPlay.ts";
import { ThingBearers } from "./bearers.ts";
import { paintOf, specOf } from "./catalog.ts";
import type { Air } from "./effects/moments.ts";
import { ThingEffects } from "./effects/thingEffects.ts";
import { type HandsWorld, ThingHands } from "./thingHands.ts";
import { ThingStage } from "./thingStage.ts";
import type { Heard, ThingStore } from "./thingStore.ts";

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
  readonly #ear = new THREE.Vector3();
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
    this.bearers = new ThingBearers(store, { caughtAt: (id) => this.stage.caughtAt(id), incomingTo: (person) => this.stage.incomingTo(person) }, (id, { x, z }) => {
      const loudness = DRIBBLE_LOUDNESS * this.#loudnessAt(x, z);
      if (loudness > 0) specOf(id)!.sound(sounds(), "knock", loudness);
    });
    this.effects = new ThingEffects(this.bearers, particles, sounds, (x, z) => this.#loudnessAt(x, z));
    this.stage = new ThingStage(store, carriageOf, {
      bump: ({ id, spec, spot: { at } }, bump, strength) => {
        if (spec.body.type === "rigid" && spec.body.sparks) sparkle(at, Math.ceil(strength * (bump === "knock" ? KNOCK_SPARKS : SCRAPE_SPARKS)));
        const loudness = strength * this.#loudnessAt(at[0], at[2]);
        if (loudness > 0) spec.sound(sounds(), bump, loudness);
        if (bump === "vanish") this.effects.burst(at, paintOf(id, spec));
      },
      launch: ({ spec, spot: { at } }, strength) => {
        if (isSpringy(spec)) this.bearers.kickFrom(at, strength);
      },
      swish: ({ spot: { at } }) => {
        const loudness = this.#loudnessAt(at[0], at[2]);
        if (loudness > 0) sounds().playSwish(loudness);
      },
      score: (thing, goal, distance) => this.effects.receive(goal, thing, distance),
    });
    this.hands = new ThingHands(store, this.stage, carriageOf, send, sounds, () => this.bearers.whereabouts());
  }

  listen(): void {
    this.#store.listen((id, what) => this.#hear(id, what));
  }

  live(world: HandsWorld, air: Pick<Air, "dt" | "rain" | "particles" | "facing" | "isForDucks">): boolean {
    this.#ear.set(world.self.x * WORLD_SCALE, world.elevation, world.self.y * WORLD_SCALE);
    this.hands.live(world);
    this.#hushTheStopped();
    return this.effects.live(this.stage, { ...air, world }, this.#ear);
  }

  #hear(id: string, what: Heard): void {
    if (what === "catch") return this.#hearCatch(id);
    if (what === "throw") return this.#hearThrow(id);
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

  #hearCatch(id: string): void {
    const caughtAt = this.stage.caughtAt(id);
    const place = this.#store.get(id)?.place;
    if (!caughtAt || place?.type !== "held") return;
    const at = new THREE.Vector3().setFromMatrixPosition(caughtAt);
    const rally = this.#store.rallyOf(id);
    const loudness = this.#loudnessAt(at.x, at.z);
    if (loudness > 0) this.#sounds().playCatch(loudness, rally);
    if (!this.bearers.isSeenFromWithin(place.by)) this.effects.cheer(at, rally);
  }

  #hearThrow(id: string): void {
    const by = this.stage.carried.find((thing) => thing.id === id)?.by;
    const at = by && this.bearers.carriageOf(by, id)?.matrix.elements;
    const loudness = at ? this.#loudnessAt(at[12], at[14]) : 0;
    if (loudness > 0) this.#sounds().playWhoosh(loudness);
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
