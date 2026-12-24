import type { Collider } from "@t3-office/protocol";
import * as THREE from "three";
import type { BenchStore } from "../benchStore.ts";
import type { Gloom } from "../elsewhere/air.ts";
import type { Elsewheres, Journeying, Visitor } from "../elsewhere/elsewheres.ts";
import type { Placement } from "../world/plan.ts";
import { orderStone } from "./stone/index.ts";
import type { Mourner, TheStone } from "./stone/theStone.ts";

export const FIRST_CHAPTER = "landings";

function mourn({ id, name, elsewhere }: Visitor): Mourner {
  return { id, name, isBelow: elsewhere !== null, copy: elsewhere?.copy ?? null };
}

export class Churchyard {
  readonly root = new THREE.Group();
  readonly #benches: BenchStore;
  readonly #elsewheres: Elsewheres;
  #package = orderStone();
  #stone: { readonly on: Placement; readonly stone: TheStone } | null = null;
  #isVisited = false;

  constructor(benches: BenchStore, elsewheres: Elsewheres) {
    this.#benches = benches;
    this.#elsewheres = elsewheres;
  }

  get gloom(): Gloom | null {
    return this.#isVisited ? (this.#stone?.stone.gloom ?? null) : null;
  }

  get colliders(): readonly Collider[] {
    return this.#stone?.stone.colliders ?? [];
  }

  deedNear(): ReturnType<TheStone["deedNear"]> {
    return this.#isVisited ? (this.#stone?.stone.deedNear() ?? null) : null;
  }

  step(headstone: Placement, frame: (Journeying & { readonly you: Visitor }) | null): void {
    this.#isVisited = frame !== null;
    if (this.#package.isWorthRetrying) this.#package = orderStone();
    this.#package.unpack();
    const { opened } = this.#package;
    if (!opened || !frame) return;
    if (this.#stone?.on !== headstone) {
      this.#raze();
      const stone = new opened.plan(opened, headstone, this.#benches, (copy) => this.#descend(copy));
      this.#stone = { on: headstone, stone };
      this.root.add(stone.root);
      this.root.updateMatrixWorld(true);
    }
    const { visitors, you, clock, sounds } = frame;
    this.#stone.stone.step({ feet: you.spot, you: mourn(you), others: visitors.filter(({ id }) => id !== you.id).map(mourn), clock, sounds });
    if (this.#stone.stone.gloom.share > 0) this.#elsewheres.prepare(FIRST_CHAPTER);
  }

  dispose(): void {
    this.#raze();
    this.#package.dispose();
  }

  #raze(): void {
    if (!this.#stone) return;
    this.root.remove(this.#stone.stone.root);
    this.#stone.stone.dispose();
    this.#stone = null;
  }

  #descend(copy: string): void {
    const [place, arrival] = this.#benches.get(`rest-${copy}`)?.work.split(":") ?? [FIRST_CHAPTER, "start"];
    this.#elsewheres.enter(place!, copy, arrival!);
  }
}
