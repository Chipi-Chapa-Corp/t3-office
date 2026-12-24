import type { ThingSpot } from "@t3-office/protocol";
import type { BenchStore } from "../benchStore.ts";
import type { KitBatch } from "../world/kitBatch.ts";
import type { Placement } from "../world/plan.ts";
import { fixedSpec } from "./fixed.ts";
import { nameOfPlace } from "./goods.ts";
import { isOut, type Knock, swayed } from "./knock.ts";
import { restOn } from "./spots.ts";
import type { FoundThing } from "./thingStage.ts";
import { type Use, useOf } from "./uses.ts";

const STRUCK = "1";

interface Usable {
  readonly use: Use;
  readonly offers: readonly FoundThing[];
  readonly placement: Placement;
  readonly batch: KitBatch;
  readonly index: number;
  state: number;
  struckAt: number;
  isSwaying: boolean;
}

type Switched = (use: Use, state: number, at: ThingSpot["at"]) => void;

function offersOf(placement: Placement, { title, centre, size, states, sound }: Use): FoundThing[] {
  const id = nameOfPlace(placement);
  const { asset, x, y, z, rotY, pitch = 0 } = placement;
  const spec = fixedSpec({ name: title, model: asset, pieces: () => [], centre, size, sound: (sounds, _, loudness) => sound(sounds, 0, loudness) });
  const spot = restOn(spec.rests.put, { x, y, z, yaw: rotY, pitch });
  return states.map(({ action, lends, knock }, i) => {
    const next = (i + 1) % states.length;
    const work = knock ? STRUCK : next === 0 ? "" : `${next}`;
    return { id, spec, spot, colliders: [], isVacant: false, press: { title, action, request: lends ? { type: "lend", kind: lends } : { type: "work_bench", id, work } } };
  });
}

export class Usables {
  readonly #benches: BenchStore;
  readonly #switched: Switched;
  readonly #byArea = new Map<string, ReadonlyMap<Placement, Usable>>();
  #all: readonly Usable[] = [];

  constructor(benches: BenchStore, switched: Switched) {
    this.#benches = benches;
    this.#switched = switched;
  }

  attach(area: string, placements: readonly Placement[], batch: KitBatch): void {
    const usables = placements.flatMap((placement, index) => {
      const use = useOf(placement.asset);
      return use ? [{ use, offers: offersOf(placement, use), placement, batch, index, state: 0, struckAt: 0, isSwaying: false }] : [];
    });
    this.#byArea.set(area, new Map(usables.map((usable) => [usable.placement, usable])));
    this.#all = [...this.#byArea.values()].flatMap((byPlacement) => [...byPlacement.values()]);
    this.#follow(usables);
  }

  near(x: number, z: number, reach: number): readonly FoundThing[] {
    return this.#all.filter(({ placement }) => Math.hypot(placement.x - x, placement.z - z) < reach).map(({ offers, state }) => offers[state]!);
  }

  isDark(placement: Placement): boolean {
    for (const byPlacement of this.#byArea.values()) {
      const usable = byPlacement.get(placement);
      if (usable) return usable.use.states[usable.state]!.isDark === true;
    }
    return false;
  }

  refresh(): boolean {
    const changed = this.#follow(this.#all);
    for (const { use, state, offers } of changed) this.#switched(use, state, offers[0]!.spot.at);
    for (const usable of this.#all) {
      const { knock } = usable.use.states[usable.state]!;
      if (knock) this.#sway(usable, knock);
    }
    return changed.some(({ use, state }) => !use.states[state]!.knock);
  }

  shine(id: string, strength: number): void {
    for (const { offers, batch, index } of this.#all) if (offers[0]!.id === id) batch.shine(index, strength);
  }

  #follow(usables: readonly Usable[]): Usable[] {
    return usables.filter((usable) => {
      const { use: { states }, offers, batch, index, state, struckAt } = usable;
      const bench = this.#benches.get(offers[0]!.id);
      const { knock } = states[state]!;
      if (knock) {
        usable.struckAt = bench?.at ?? 0;
        return usable.struckAt !== struckAt && this.#benches.secondsSince(offers[0]!.id) < knock.seconds;
      }
      const told = Number(bench?.work ?? 0);
      usable.state = told in states ? told : 0;
      if (usable.state === state) return false;
      batch.darken(index, states[usable.state]!.isDark === true);
      return true;
    });
  }

  #sway(usable: Usable, knock: Knock): void {
    const { offers, placement, batch, index, isSwaying } = usable;
    const seconds = usable.struckAt === 0 ? Infinity : this.#benches.secondsSince(offers[0]!.id);
    usable.isSwaying = seconds < knock.seconds;
    if (!usable.isSwaying && !isSwaying) return;
    batch.move(index, usable.isSwaying ? swayed(placement, knock, seconds) : placement);
    if (knock.isFlickering) batch.darken(index, usable.isSwaying && isOut(knock, seconds));
  }
}
