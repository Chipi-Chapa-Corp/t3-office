import type { Collider, QuarterName, ThingSpot } from "@t3-office/protocol";
import * as THREE from "three";
import { KitBatch } from "../world/kitBatch.ts";
import type { Kit } from "../world/kitMesh.ts";
import { GOODS, goodSpec, type LooseGood, type Shelves } from "./goods.ts";
import { matrixOf } from "./spots.ts";
import { AT_REST } from "./thing.ts";
import type { ThingStore } from "./thingStore.ts";

export type Section = "office" | "town" | QuarterName;

const isGood = (id: string): boolean => id.startsWith(`${GOODS}:`);

export class Stockroom {
  readonly root = new THREE.Group();
  readonly #store: ThingStore;
  readonly #sections = new Map<Section, Shelves>();
  readonly #isAway = (id: string): boolean => this.#store.get(id) !== null;
  #lit: readonly string[] = [];
  #batch: KitBatch | null = null;

  constructor(store: ThingStore) {
    this.#store = store;
  }

  get isOpen(): boolean {
    return this.#sections.has("town");
  }

  get bodies(): readonly Collider[] {
    return [...this.#sections.values()].flatMap((shelves) => shelves.bodies(this.#isAway));
  }

  stock(section: Section, shelves: Shelves): void {
    this.#sections.set(section, shelves);
  }

  clearOut(section: Section, shelves: Shelves): void {
    if (this.#sections.get(section) === shelves) this.#sections.delete(section);
  }

  near(x: number, z: number, reach: number): readonly LooseGood[] {
    return [...this.#sections.values()].flatMap((shelves) => shelves.around(x, z, reach, this.#isAway));
  }

  homeOf(id: string): ThingSpot | null {
    if (!isGood(id)) return null;
    for (const shelves of this.#sections.values()) {
      const home = shelves.homeOf(id);
      if (home) return home;
    }
    return null;
  }

  lay(kit: Kit | null, noticed: Iterable<string>): void {
    const lit = [...noticed].flatMap((id) => {
      const home = this.#isAway(id) ? null : this.homeOf(id);
      return home ? [{ id, home, piece: goodSpec(id)!.pieces(AT_REST)[0]! }] : [];
    });
    this.#batch?.dispose();
    this.root.clear();
    this.#batch = kit && lit.length > 0 ? new KitBatch(kit, lit.map(({ piece: { asset } }) => ({ asset, x: 0, y: 0, z: 0, rotY: 0, scale: 1, isShadowless: true })), "shop") : null;
    this.#lit = this.#batch ? lit.map(({ id }) => id) : [];
    if (this.#batch) this.root.add(this.#batch.root);
    this.#lit.forEach((_, i) => this.#batch!.pose(i, matrixOf(lit[i]!.home).multiply(lit[i]!.piece.matrix!)));
    this.root.updateMatrixWorld(true);
    const missing = [...[...this.#store.entries()].flatMap(([id]) => (isGood(id) ? [id] : [])), ...this.#lit];
    for (const shelves of this.#sections.values()) shelves.empty(missing);
  }

  shine(id: string, strength: number): boolean {
    const index = this.#lit.indexOf(id);
    if (index >= 0) this.#batch!.shine(index, strength);
    return index >= 0;
  }

  dispose(): void {
    this.#batch?.dispose();
  }
}
