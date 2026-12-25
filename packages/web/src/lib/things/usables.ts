import type { ThingSpot } from "@t3-office/protocol";
import * as THREE from "three";
import type { BenchStore } from "../benchStore.ts";
import type { Side } from "../people/anatomy.ts";
import type { SoundSpot } from "../soundEngine.ts";
import { composeMatrix, type KitBatch } from "../world/kitBatch.ts";
import type { Placement } from "../world/plan.ts";
import type { BearerBody } from "./bearerBody.ts";
import { fixedSpec } from "./fixed.ts";
import { nameOfPlace } from "./goods.ts";
import { isOut, type Knock, swayed } from "./knock.ts";
import { isPressing, pressOn } from "./pressing.ts";
import { restOn } from "./spots.ts";
import type { FoundThing } from "./thingStage.ts";
import { type MovingPart, standAt, type Use, usesOf } from "./uses.ts";

interface Moving {
  readonly pose: MovingPart["pose"];
  readonly index: number;
  readonly rest: THREE.Matrix4;
}

interface Usable {
  readonly placement: Placement;
  readonly use: Use;
  readonly isOpenTo: IsOpenTo;
  readonly offers: readonly FoundThing[];
  readonly batch: KitBatch;
  readonly index: number;
  readonly parts: readonly Moving[];
  readonly shines: readonly number[];
  state: number;
  since: number;
  struckAt: number;
  beat: number;
  isStill: boolean;
}

interface Now {
  readonly focus: Pick<THREE.Vector3, "x" | "z">;
  readonly timeSec: number;
  readonly clockSec: number;
  readonly hour: number;
}

type IsOpenTo = (piece: Placement, x: number, z: number) => boolean;
type Splashed = (at: ThingSpot["at"]) => void;
type Heard = (at: ThingSpot["at"], sound: (sounds: SoundSpot) => void) => void;

const STRUCK = "1";
const WITHIN_SIGHT = 4;
const SEEN_MOVING = 18;
const LONG_AGO = -1e9;
const OLD_NEWS = 3;
const local = new THREE.Matrix4();
const angles = new THREE.Euler();

function offersOf(id: string, placement: Placement, { title, centre: [across, up, out], size, states, sound }: Use): FoundThing[] {
  const { x, z } = standAt(placement, [across, 0, out]);
  const spec = fixedSpec({ name: title, model: placement.asset, pieces: () => [], centre: [0, up, 0], size, sound: (sounds) => (states.length > 1 ? undefined : sound(sounds, 0, 0)) });
  const spot = restOn(spec.rests.put, { x, y: placement.y, z, yaw: placement.rotY, pitch: placement.pitch ?? 0 });
  return states.map(({ action, lends, knock }, i) => {
    const next = (i + 1) % states.length;
    const told = { type: "work_bench", id, work: knock ? STRUCK : next === 0 ? "" : `${next}` } as const;
    return { id, spec, spot, colliders: [], isVacant: false, press: { title, action, request: lends ? { type: "lend", kind: lends, told: states.length > 1 ? told : null } : told } };
  });
}

export class Usables {
  readonly #benches: BenchStore;
  readonly #heard: Heard;
  readonly #splashed: Splashed;
  readonly #groups = new Map<string, readonly Usable[]>();
  #all: readonly Usable[] = [];

  constructor(benches: BenchStore, heard: Heard, splashed: Splashed) {
    this.#benches = benches;
    this.#heard = heard;
    this.#splashed = splashed;
  }

  attach(group: string, placements: readonly Placement[], batch: KitBatch, isOpenTo: IsOpenTo): void {
    const usables = placements.flatMap((placement, index) => {
      const uses = usesOf(placement.asset);
      let next = index + 1;
      return uses.map((use, i): Usable => {
        const id = i ? `${nameOfPlace(placement)}-${i}` : nameOfPlace(placement);
        const parts = (use.moves?.parts ?? []).map(({ pose }): Moving => ({ pose, index: next, rest: composeMatrix(placements[next++]!, 1).clone() }));
        const own = parts.map((part) => part.index);
        return { placement, use, isOpenTo, offers: offersOf(id, placement, use), batch, index, parts, shines: own.length > 0 && !use.isWhole ? own : [index, ...own], state: 0, since: LONG_AGO, struckAt: 0, beat: 0, isStill: use.states[0].knock !== undefined };
      });
    });
    this.#groups.set(group, usables);
    this.#all = [...this.#groups.values()].flat();
    this.#follow(usables, LONG_AGO);
  }

  detach(batch: KitBatch): void {
    for (const [group, usables] of this.#groups) if (usables[0]?.batch === batch) this.#groups.delete(group);
    this.#all = [...this.#groups.values()].flat();
  }

  near(x: number, z: number): readonly FoundThing[] {
    return this.#all.filter(({ placement, isOpenTo }) => Math.hypot(placement.x - x, placement.z - z) < WITHIN_SIGHT && isOpenTo(placement, x, z)).map(({ offers, state }) => offers[state]!);
  }

  isDark(placement: Placement): boolean {
    return this.#all.some((usable) => usable.placement === placement && usable.use.states[usable.state]!.isDark === true);
  }

  isInviting(placement: Placement): boolean {
    return this.#all.some((usable) => usable.placement === placement && usable.use.states[usable.state]!.isInviting === true);
  }

  refresh({ timeSec, hour }: Pick<Now, "timeSec" | "hour">): boolean {
    const changed = this.#follow(this.#all, timeSec);
    for (const { use, state, offers } of changed) {
      const [{ spot: { at: [x, y, z] } }, splashes] = [offers[0]!, use.states[state]!.knock?.splashes];
      this.#heard([x, y, z], (sounds) => use.sound(sounds, state, hour));
      if (splashes) this.#splashed([x, y + splashes, z]);
    }
    return changed.some(({ use, state }) => !use.states[state]!.knock);
  }

  run({ focus, timeSec, clockSec, hour }: Now): void {
    for (const usable of this.#all) {
      const { use: { moves, states, beat }, placement, batch, parts, state, offers } = usable;
      const { knock, isRunning = false } = states[state]!;
      if (knock && !usable.isStill) this.#sway(usable, knock);
      if (!moves || usable.isStill || Math.hypot(placement.x - focus.x, placement.z - focus.z) > SEEN_MOVING) continue;
      const seconds = Math.min(moves.lasts, timeSec - usable.since);
      for (const { pose, index, rest } of parts) {
        const { shift = [0, 0, 0], turn = [0, 0, 0] } = pose({ state, seconds, clock: clockSec, hour });
        batch.pose(index, local.makeRotationFromEuler(angles.set(...turn)).setPosition(...shift).premultiply(rest));
      }
      usable.isStill = !isRunning && seconds === moves.lasts;
      const count = beat && isRunning ? Math.floor(clockSec / beat.every) : 0;
      if (beat && count > 0 && usable.beat > 0 && count !== usable.beat) this.#heard(offers[0]!.spot.at, (sounds) => beat.sound(sounds, count));
      usable.beat = count;
    }
  }

  isPressing(personId: string): boolean {
    return isPressing(this.#benches.lastWorkOf(personId)?.seconds ?? Infinity);
  }

  pose(personId: string, body: BearerBody, freeSides: readonly Side[]): void {
    const last = this.#benches.lastWorkOf(personId);
    if (!last || !isPressing(last.seconds)) return;
    const pressed = this.#all.find(({ offers }) => offers[0]!.id === last.id);
    if (pressed) pressOn(body, freeSides, pressed.offers[0]!.spot, pressed.use, last.seconds);
  }

  shine(id: string, strength: number): void {
    for (const { offers, batch, shines } of this.#all) if (offers[0]!.id === id) for (const index of shines) batch.shine(index, strength);
  }

  #follow(usables: readonly Usable[], since: number): Usable[] {
    return usables.filter((usable) => {
      const { use: { states }, offers, batch, index, state, struckAt } = usable;
      const [bench, { knock }] = [this.#benches.get(offers[0]!.id), states[state]!];
      if (knock) {
        usable.struckAt = bench?.at ?? 0;
        if (usable.struckAt === struckAt || this.#benches.secondsSince(offers[0]!.id) > OLD_NEWS) return false;
        usable.isStill = false;
        return true;
      }
      const told = Number(bench?.work ?? 0);
      usable.state = told in states ? told : 0;
      if (usable.state === state) return false;
      [usable.since, usable.isStill] = [since, false];
      batch.darken(index, states[usable.state]!.isDark === true);
      return true;
    });
  }

  #sway(usable: Usable, knock: Knock): void {
    const { offers, placement, batch, index } = usable;
    const seconds = this.#benches.secondsSince(offers[0]!.id);
    usable.isStill = seconds >= knock.seconds;
    batch.move(index, usable.isStill ? placement : swayed(placement, knock, seconds));
    if (knock.isFlickering) batch.darken(index, !usable.isStill && isOut(knock, seconds));
  }
}
