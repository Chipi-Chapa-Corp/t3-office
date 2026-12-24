import type { Collider, QuarterName, ThingSpot } from "@t3-office/protocol";
import * as THREE from "three";
import { VENUES } from "../venues/index.ts";
import type { Customer, Kit } from "../world/kitMesh.ts";
import { goodSpec, isGood, knowGoodsOf, type LooseGood, partsOf, type Shelves } from "./goods.ts";
import { KitMix, unpacked } from "./kitMix.ts";
import { matrixOf } from "./spots.ts";
import { AT_REST } from "./thing.ts";
import type { ThingStore } from "./thingStore.ts";

export type Section = "office" | "town" | QuarterName | `${string}-${number}`;

export interface Unknown {
  readonly id: string;
  readonly at: ThingSpot["at"] | null;
}

const point = new THREE.Vector3();
const isVenue = (pack: string): boolean => VENUES.some(({ name }) => name === pack);
const packOf = (id: string): string => (isGood(id) ? unpacked(partsOf(id).asset).pack : "");

export class Stockroom implements Customer {
  readonly root = new THREE.Group();
  readonly #store: ThingStore;
  readonly #sections = new Map<Section, Shelves>();
  readonly #packs = new Map<string, Kit>();
  readonly #isAway = (id: string): boolean => this.#store.get(id) !== null;
  #abroad: ReadonlySet<string> = new Set();
  #lit: readonly string[] = [];
  #mix: KitMix | null = null;
  #town: Kit | null = null;
  #sought: readonly { readonly asset: string; readonly at: ThingSpot["at"] | null }[] = [];

  constructor(store: ThingStore) {
    this.#store = store;
  }

  get isOpen(): boolean {
    return this.#sections.has("town");
  }

  isLost(id: string): boolean {
    const pack = packOf(id);
    return isVenue(pack) ? this.#packs.has(pack) : this.isOpen && this.#awaitedFor(id) === null;
  }

  get isServed(): boolean {
    return this.#sought.length === 0;
  }

  *wishesFrom(eye: THREE.Vector3): Generator<readonly [asset: string, distance: number]> {
    for (const { asset, at } of this.#sought) yield [asset, at ? point.set(...at).distanceTo(eye) : 0];
  }

  fill(): void {
    this.#sought = this.#sought.filter(({ asset }) => this.#town!.idOf(asset) === undefined);
  }

  seek(unknown: readonly Unknown[]): void {
    this.#sought = unknown.flatMap(({ id, at }) => {
      const asset = this.#awaitedFor(id);
      return asset ? [{ asset, at }] : [];
    });
    if (!this.isServed) this.#town?.await(this);
  }

  get bodies(): readonly Collider[] {
    return [...this.#sections.values()].flatMap((shelves) => shelves.bodies(this.#isAway));
  }

  get packsAbroad(): ReadonlySet<string> {
    return this.#abroad;
  }

  readonly kitOf = (pack: string): Kit | null => (pack === "" ? this.#town : (this.#packs.get(pack) ?? null));

  open(pack: string, kit: Kit): void {
    this.#packs.set(pack, kit);
    knowGoodsOf(kit, pack);
  }

  close(pack: string): void {
    this.#packs.delete(pack);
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

  #awaitedFor(id: string): string | null {
    if (!isGood(id)) return null;
    for (const shelves of this.#sections.values()) {
      const asset = shelves.awaitedFor(id);
      if (asset) return asset;
    }
    return null;
  }

  homeOf(id: string): ThingSpot | null {
    if (!isGood(id)) return null;
    for (const shelves of this.#sections.values()) {
      const home = shelves.homeOf(id);
      if (home) return home;
    }
    return null;
  }

  lay(town: Kit | null, noticed: Iterable<string>): void {
    this.#town = town;
    const lit = [...noticed].flatMap((id) => {
      const home = this.#isAway(id) ? null : this.homeOf(id);
      return home ? [{ id, home, spec: goodSpec(id)! }] : [];
    });
    this.#mix?.dispose();
    this.root.clear();
    this.#lit = lit.map(({ id }) => id);
    this.#mix = new KitMix(this.kitOf, lit.map(({ spec }) => ({ asset: spec.model, x: 0, y: 0, z: 0, rotY: 0, scale: 1, tint: spec.paints[0]!, isShadowless: true })), "shop");
    this.root.add(this.#mix.root);
    lit.forEach(({ home, spec }, i) => this.#mix!.pose(i, matrixOf(home).multiply(spec.pieces(AT_REST)[0]!.matrix!)));
    this.root.updateMatrixWorld(true);
    const away = [...this.#store.entries()].flatMap(([id]) => (isGood(id) ? [id] : []));
    this.#abroad = new Set(away.map(packOf).filter(isVenue));
    for (const shelves of this.#sections.values()) shelves.empty([...away, ...this.#lit]);
  }

  shine(id: string, strength: number): boolean {
    const slot = this.#lit.indexOf(id);
    if (slot >= 0) this.#mix!.shine(slot, strength);
    return slot >= 0;
  }

  dispose(): void {
    this.#town?.forget(this);
    this.#mix?.dispose();
  }
}
