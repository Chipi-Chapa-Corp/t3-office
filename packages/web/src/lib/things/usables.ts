import type { ThingSpot } from "@t3-office/protocol";
import type { BenchStore } from "../benchStore.ts";
import type { KitBatch } from "../world/kitBatch.ts";
import type { Placement } from "../world/plan.ts";
import { fixedSpec } from "./fixed.ts";
import { nameOfPlace } from "./goods.ts";
import { restOn } from "./spots.ts";
import type { FoundThing } from "./thingStage.ts";
import { type Use, useOf } from "./uses.ts";

interface Usable {
  readonly use: Use;
  readonly offers: readonly FoundThing[];
  readonly index: number;
  state: number;
}

type Switched = (use: Use, state: number, at: ThingSpot["at"]) => void;

function offersOf(placement: Placement, { title, centre, size, states, sound }: Use): FoundThing[] {
  const id = nameOfPlace(placement);
  const { asset, x, y, z, rotY, pitch = 0 } = placement;
  const spec = fixedSpec({ name: title, model: asset, pieces: () => [], centre, size, sound: (sounds) => sound(sounds, 0) });
  const spot = restOn(spec.rests.put, { x, y, z, yaw: rotY, pitch });
  return states.map(({ action, lends }, i) => {
    const next = (i + 1) % states.length;
    return { id, spec, spot, colliders: [], isVacant: false, press: { title, action, request: lends ? { type: "lend", kind: lends } : { type: "work_bench", id, work: next === 0 ? "" : `${next}` } } };
  });
}

export class Usables {
  readonly #benches: BenchStore;
  readonly #switched: Switched;
  readonly #byPlacement = new Map<Placement, Usable>();
  #batch: KitBatch | null = null;

  constructor(benches: BenchStore, switched: Switched) {
    this.#benches = benches;
    this.#switched = switched;
  }

  attach(placements: readonly Placement[], batch: KitBatch): void {
    this.#batch = batch;
    this.#byPlacement.clear();
    placements.forEach((placement, index) => {
      const use = useOf(placement.asset);
      if (use) this.#byPlacement.set(placement, { use, offers: offersOf(placement, use), index, state: 0 });
    });
    this.#follow();
  }

  get offered(): readonly FoundThing[] {
    return [...this.#byPlacement.values()].map(({ offers, state }) => offers[state]!);
  }

  isDark(placement: Placement): boolean {
    const usable = this.#byPlacement.get(placement);
    return usable !== undefined && usable.use.states[usable.state]!.isDark === true;
  }

  refresh(): boolean {
    const changed = this.#follow();
    for (const { use, state, offers } of changed) this.#switched(use, state, offers[0]!.spot.at);
    return changed.length > 0;
  }

  shine(id: string, strength: number): void {
    for (const { offers, index } of this.#byPlacement.values()) if (offers[0]!.id === id) this.#batch!.shine(index, strength);
  }

  #follow(): Usable[] {
    return [...this.#byPlacement.values()].filter((usable) => {
      const { use: { states }, offers, index, state } = usable;
      const told = Number(this.#benches.get(offers[0]!.id)?.work ?? 0);
      usable.state = told in states ? told : 0;
      if (usable.state === state) return false;
      this.#batch!.darken(index, states[usable.state]!.isDark === true);
      return true;
    });
  }
}
