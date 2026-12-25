import type { Collider } from "@t3-office/protocol";
import * as THREE from "three";
import type { BenchStore } from "../benchStore.ts";
import { offerNearest, type Offering } from "../offers/offer.ts";
import type { Neighbourhood } from "../world/neighbourhood.ts";
import type { Stance } from "../world/plan.ts";
import { BLINDFOLD, type Gloom } from "./air.ts";
import type { ElsewhereStore } from "./chronicle.ts";
import type { Elsewheres, Journeying, Traveller, Visitor } from "./elsewheres.ts";
import type { LivingElsewhere } from "./livingElsewhere.ts";
import type { Churchyard } from "../underneath/churchyard.ts";
import { THE_GRAVE } from "../underneath/stone/grave.ts";

const READY_WITHIN = 45;
const DAYLIGHT: Gloom = { air: { dark: 0, moon: 0, colour: 1, fog: { color: 0, from: 0, to: 1 }, ambient: { color: 0, strength: 0 }, edge: { color: 0, strength: 0 } }, share: 0 };
const BLIND: Gloom = { air: BLINDFOLD, share: 1 };

interface Beyond {
  readonly elsewheres: Elsewheres;
  readonly churchyard: Churchyard;
}

export interface GateFrame extends Journeying {
  readonly place: Neighbourhood;
}

export class ElsewhereGate {
  readonly root = new THREE.Group();
  readonly #store: ElsewhereStore;
  readonly #benches: BenchStore;
  readonly #traveller: Traveller;
  #isOrdered = false;
  readonly #wanted = new Set<string>();
  #beyond: Beyond | null = null;
  #wish: ((elsewheres: Elsewheres) => void) | null = null;

  constructor(store: ElsewhereStore, benches: BenchStore, traveller: Traveller) {
    this.#store = store;
    this.#benches = benches;
    this.#traveller = traveller;
  }

  get living(): LivingElsewhere | null {
    return this.#beyond?.elsewheres.living ?? null;
  }

  get isAway(): boolean {
    return this.#store.where !== null;
  }

  get gloom(): Gloom {
    if (!this.#beyond) return this.isAway ? BLIND : DAYLIGHT;
    return this.#beyond.elsewheres.gloomOver(this.#beyond.churchyard.gloom ?? DAYLIGHT);
  }

  get colliders(): readonly Collider[] {
    return this.#beyond?.churchyard.colliders ?? [];
  }

  isWithYou({ elsewhere }: Pick<Visitor, "elsewhere">): boolean {
    const { where } = this.#store;
    return elsewhere?.place === where?.place && elsewhere?.copy === where?.copy;
  }

  deedNear(...near: Parameters<LivingElsewhere["deedNear"]>): ReturnType<LivingElsewhere["deedNear"]> | ReturnType<Churchyard["deedNear"]> {
    return this.isAway ? (this.living?.deedNear(...near) ?? null) : (this.#beyond?.churchyard.deedNear() ?? null);
  }

  prepare(place: string): void {
    this.#open();
    this.#wanted.add(place);
    this.#beyond?.elsewheres.prepare(place);
  }

  enter(place: string, copy: string, door: Stance): void {
    this.#open();
    this.#wish = (elsewheres) => elsewheres.enter(place, copy, "start", door);
  }

  leave(): void {
    this.#beyond?.elsewheres.leave();
  }

  step({ place, ...frame }: GateFrame): void {
    const headstone = place.plan.placements.filter(({ asset }) => asset === "headstone")[THE_GRAVE]!;
    const you = frame.visitors.find(({ id }) => id === frame.selfId);
    const isNear = you !== undefined && Math.hypot(headstone.x - you.spot.x, headstone.z - you.spot.z) < READY_WITHIN;
    if (!this.#beyond) {
      if (isNear || this.isAway) this.#open();
      return;
    }
    const { elsewheres, churchyard } = this.#beyond;
    this.#wish?.(elsewheres);
    this.#wish = null;
    elsewheres.step(frame);
    if (!isNear && !this.isAway) elsewheres.keepOnly([...this.#wanted]);
    this.#wanted.clear();
    churchyard.step(headstone, you && isNear && !this.isAway ? { ...frame, you } : null);
  }

  dispose(): void {
    this.#beyond?.elsewheres.dispose();
    this.#beyond?.churchyard.dispose();
    this.#beyond = null;
  }

  #open(): void {
    if (this.#isOrdered) return;
    this.#isOrdered = true;
    void Promise.all([import("./elsewheres.ts"), import("../underneath/churchyard.ts")]).then(
      ([{ Elsewheres }, { Churchyard }]) => {
        const elsewheres = new Elsewheres(this.#store, this.#benches, this.#traveller);
        this.#beyond = { elsewheres, churchyard: new Churchyard(this.#benches, elsewheres) };
        this.root.add(elsewheres.root, this.#beyond.churchyard.root);
      },
      (failure: unknown) => {
        console.error("The way to places elsewhere did not load", failure);
        this.#isOrdered = false;
      },
    );
  }
}

export const offerElsewhere: Offering = (around) => offerNearest(around, around.elsewhere);
