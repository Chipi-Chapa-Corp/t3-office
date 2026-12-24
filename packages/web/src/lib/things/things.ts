import { type HandsRequest, type ThingSpot, WORLD_SCALE } from "@t3-office/protocol";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import * as THREE from "three";
import type { ParticlePool3D } from "../particlePool3d.ts";
import { isSpringy } from "./ballPlay.ts";
import type { BenchStore } from "../benchStore.ts";
import { ThingBearers } from "./bearers.ts";
import { Darkroom } from "./darkroom.ts";
import { paintOf, specOf } from "./catalog.ts";
import type { Air } from "./effects/moments.ts";
import { ThingEffects } from "./effects/thingEffects.ts";
import { AS_IT_IS, type HandsWorld, ThingHands } from "./thingHands.ts";
import { ThingStage } from "./thingStage.ts";
import type { Heard, ThingStore } from "./thingStore.ts";
import { Tugging } from "./tugging.ts";

const HEARD_WITHIN = 16;
const KNOCK_SPARKS = 9;
const SCRAPE_SPARKS = 3;
const CHEER = { above: 1.9, rally: 7 } as const;
const DRIBBLE_LOUDNESS = 0.45;
const WATER = 0xe8f8ff;
const BODY = { girth: 0.34, height: 1.85, arm: 0.95 } as const;

export class Things {
  readonly store: ThingStore;
  readonly stage: ThingStage;
  readonly bearers: ThingBearers;
  readonly hands: ThingHands;
  readonly effects: ThingEffects;
  readonly darkroom: Darkroom;
  readonly tugging: Tugging;
  readonly #sounds: () => OfficeSoundEngine;
  readonly #store: ThingStore;
  readonly #ear = new THREE.Vector3();
  readonly #sounding = new Set<string>();

  constructor(
    store: ThingStore,
    send: (request: HandsRequest) => void,
    sounds: () => OfficeSoundEngine,
    sparkle: (at: ThingSpot["at"], count: number) => void,
    particles: () => ParticlePool3D | null,
    benches: BenchStore,
  ) {
    const carriageOf = (avatarId: string, id: string) => this.bearers.carriageOf(avatarId, id);
    this.store = store;
    this.#sounds = sounds;
    this.#store = store;
    this.darkroom = new Darkroom(store, carriageOf);
    this.bearers = new ThingBearers(
      store,
      { caughtAt: (id) => this.stage.caughtAt(id), incomingTo: (person) => this.stage.incomingTo(person), beatAt: (person) => this.effects.beatAt(person), pullOn: (avatarId) => this.tugging.pullOn(avatarId) },
      (id, { x, z }) => {
        const loudness = DRIBBLE_LOUDNESS * this.#loudnessAt(x, z);
        if (loudness > 0) specOf(id)!.sound(sounds(), "knock", loudness);
      },
    );
    this.effects = new ThingEffects(this.bearers, particles, sounds, (x, z) => this.#loudnessAt(x, z));
    this.stage = new ThingStage(store, carriageOf, benches, {
      switched: ({ sound, states }, state, [x, y, z]) => {
        const loudness = this.#loudnessAt(x, z);
        if (loudness > 0) sound(sounds(), state, loudness);
        const height = states[state]!.knock?.splashes;
        if (height) this.effects.drench([x, y + height, z], WATER);
      },
      bump: ({ id, spec, spot: { at } }, bump, strength) => {
        if (spec.body.type === "rigid" && spec.body.sparks) sparkle(at, Math.ceil(strength * (bump === "knock" ? KNOCK_SPARKS : SCRAPE_SPARKS)));
        const loudness = strength * this.#loudnessAt(at[0], at[2]);
        if (loudness > 0) spec.sound(sounds(), bump, loudness);
        if (bump === "vanish") this.effects[spec.body.type === "fragile" ? "drench" : "burst"](at, paintOf(id, spec));
      },
      launch: ({ spec, spot: { at } }, strength) => {
        if (isSpringy(spec)) this.bearers.kickFrom(at, strength);
      },
      swish: ({ id, spot: { at } }) => {
        this.hands.noteBasket(id, at);
        const loudness = this.#loudnessAt(at[0], at[2]);
        if (loudness > 0) sounds().playSwish(loudness);
      },
      hits: (at, from) => this.#isInTheWay(at, from),
      score: (thing, goal, distance) => this.effects.receive(goal, thing, distance),
    });
    this.tugging = new Tugging(store, this.stage, () => this.bearers.company());
    this.hands = new ThingHands(store, this.stage, carriageOf, send, sounds, () => this.bearers.whereabouts());
  }

  poseForPhoto(lens: THREE.Vector3): void {
    this.bearers.poseForPhoto(lens);
    this.stage.animate();
  }

  listen(): void {
    this.#store.listen((id, what) => this.#hear(id, what));
  }

  live(world: HandsWorld, air: Pick<Air, "dt" | "rain" | "clock" | "particles" | "facing" | "coverOf" | "isForDucks">): boolean {
    this.#ear.set(world.self.x * WORLD_SCALE, world.elevation, world.self.y * WORLD_SCALE);
    this.hands.live(world);
    this.tugging.live((winner) => this.#celebrate(winner));
    if (this.tugging.slipsFrom(world.selfId)) this.hands.lose(world, AS_IT_IS);
    this.#hushTheStopped();
    return this.effects.live(this.stage, { ...air, world, isUnderRoof: (x, z) => world.areas.isUnderRoof(x, z) }, this.#ear);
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
    else if (spec.use.type === "tug") this.#sounds().playHeave(loudness);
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

  #celebrate({ x, y, z }: THREE.Vector3): void {
    const loudness = this.#loudnessAt(x, z);
    if (loudness > 0) this.#sounds().playCatch(loudness, CHEER.rally);
    this.effects.cheer(new THREE.Vector3(x, y + CHEER.above, z), CHEER.rally);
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

  #isInTheWay([x, y, z]: ThingSpot["at"], [fromX, , fromZ]: ThingSpot["at"]): boolean {
    for (const person of this.bearers.whereabouts()) {
      const isThrower = Math.hypot(person.x - fromX, person.z - fromZ) < BODY.arm;
      if (!isThrower && Math.hypot(person.x - x, person.z - z) < BODY.girth && y > person.y && y < person.y + BODY.height) return true;
    }
    return false;
  }

  #loudnessAt(x: number, z: number): number {
    return Math.max(0, 1 - Math.hypot(x - this.#ear.x, z - this.#ear.z) / HEARD_WITHIN) ** 1.5;
  }
}
