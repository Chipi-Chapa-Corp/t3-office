import type { ThingSpot } from "@t3-office/protocol";
import * as THREE from "three";
import { composeMatrix, type KitBatch } from "../world/kitBatch.ts";
import { goodName, type PackedGood } from "../world/kitFormat.ts";
import type { Kit } from "../world/kitMesh.ts";
import type { Placement } from "../world/plan.ts";
import { GOOD_KINDS, type GoodKind } from "./goodKinds.ts";
import { smallThing } from "./smallThing.ts";
import type { ThingSpec } from "./thing.ts";

export const GOODS = "goods";
export const ARM_REACH = 2.35;
const CELL = 4;
const LARGEST_SHELF = 1.6;

const kits = new Set<Kit>();
const specs = new Map<string, ThingSpec>();

export function knowGoodsOf(kit: Kit): void {
  kits.add(kit);
}

function partsOf(id: string): { readonly shelf: string; readonly asset: string; readonly good: number } {
  const parts = id.slice(GOODS.length + 1).split("-");
  return { shelf: parts.slice(0, -1).join("-"), asset: parts[0]!, good: Number(parts.at(-1)) - 1 };
}

export function goodSpec(id: string): ThingSpec | null {
  const { asset, good } = partsOf(id);
  const name = goodName(asset, good);
  const known = specs.get(name);
  if (known) return known;
  for (const kit of kits) {
    const shape = kit.goodsOf(asset)[good];
    if (!shape) continue;
    const spec = smallThing(name, shape, GOOD_KINDS[shape.kind as GoodKind]);
    specs.set(name, spec);
    return spec;
  }
  return null;
}

type ShelfBatch = Pick<KitBatch, "leaveOut">;
type RoomAt = (x: number, z: number) => unknown;

interface Shelf {
  readonly name: string;
  readonly placement: Placement;
  readonly batch: ShelfBatch;
  readonly index: number;
}

interface LooseGood {
  readonly id: string;
  readonly spec: ThingSpec;
  readonly spot: ThingSpot;
  readonly colliders: readonly [];
  readonly isVacant: false;
}

const place = new THREE.Matrix4();
const at = new THREE.Vector3();
const turn = new THREE.Quaternion();
const scale = new THREE.Vector3();
const own = new THREE.Quaternion();

const inCentimetres = (metres: number): string => `${metres < 0 ? "n" : ""}${Math.abs(Math.round(metres * 100))}`;
export const nameOfPlace = ({ asset, x, y, z }: Placement): string => [asset, ...[x, y, z].map(inCentimetres)].join("-");
const cellOf = (x: number, z: number): string => `${Math.floor(x / CELL)}:${Math.floor(z / CELL)}`;

function spotOf({ placement }: Shelf, { foot, turn: turned }: PackedGood, lift: number): ThingSpot {
  place.copy(composeMatrix(placement, 1));
  at.set(...foot);
  at.applyMatrix4(place);
  place.decompose(scale, turn, scale);
  turn.multiply(own.set(...turned));
  at.y += lift;
  return { at: at.toArray(), turn: [turn.x, turn.y, turn.z, turn.w] };
}

export class Shelves {
  readonly #kit: Kit;
  readonly #roomAt: RoomAt;
  readonly #byName = new Map<string, Shelf>();
  readonly #cells = new Map<string, Shelf[]>();
  readonly #lying = new Map<Shelf, readonly LooseGood[]>();
  #emptied: ReadonlySet<string> = new Set();

  constructor(kit: Kit, roomAt: RoomAt) {
    this.#kit = kit;
    this.#roomAt = roomAt;
    knowGoodsOf(kit);
  }

  add(placements: readonly Placement[], batch: ShelfBatch): void {
    placements.forEach((placement, index) => {
      const { asset, x, z } = placement;
      if (this.#kit.goodsOf(asset).length === 0) return;
      const shelf = { name: nameOfPlace(placement), placement, batch, index };
      this.#byName.set(shelf.name, shelf);
      const cell = cellOf(x, z);
      const others = this.#cells.get(cell);
      if (others) others.push(shelf);
      else this.#cells.set(cell, [shelf]);
    });
  }

  homeOf(id: string): ThingSpot | null {
    const { shelf: name, asset, good } = partsOf(id);
    const shelf = this.#byName.get(name);
    const spec = goodSpec(id);
    return shelf && spec ? spotOf(shelf, this.#kit.goodsOf(asset)[good]!, spec.rests.put.roll === 0 ? spec.rests.put.lift : 0) : null;
  }

  around(x: number, z: number, reach: number, isAway: (id: string) => boolean): LooseGood[] {
    const found: LooseGood[] = [];
    const room = this.#roomAt(x, z);
    for (let across = -1; across <= 1; across += 1) for (let along = -1; along <= 1; along += 1) {
      for (const shelf of this.#cells.get(cellOf(x + across * CELL, z + along * CELL)) ?? []) {
        const { placement } = shelf;
        if (Math.hypot(placement.x - x, placement.z - z) > reach + LARGEST_SHELF || this.#roomAt(placement.x, placement.z) !== room) continue;
        for (const good of this.#goodsOn(shelf)) if (Math.hypot(good.spot.at[0] - x, good.spot.at[2] - z) < reach && !isAway(good.id)) found.push(good);
      }
    }
    return found;
  }

  #goodsOn(shelf: Shelf): readonly LooseGood[] {
    const known = this.#lying.get(shelf);
    if (known) return known;
    const goods = this.#kit.goodsOf(shelf.placement.asset).flatMap(({ foot }, i): LooseGood[] => {
      const id = `${GOODS}:${shelf.name}-${i + 1}`;
      return foot[1] > ARM_REACH ? [] : [{ id, spec: goodSpec(id)!, spot: this.homeOf(id)!, colliders: [], isVacant: false }];
    });
    this.#lying.set(shelf, goods);
    return goods;
  }

  empty(away: Iterable<string>): void {
    const missing = new Map<string, PackedGood[]>();
    for (const id of away) {
      const { shelf, asset, good } = partsOf(id);
      const taken = this.#byName.has(shelf) && this.#kit.goodsOf(asset)[good];
      if (taken) missing.set(shelf, [...(missing.get(shelf) ?? []), taken]);
    }
    for (const name of new Set([...this.#emptied, ...missing.keys()])) {
      const { batch, index } = this.#byName.get(name)!;
      batch.leaveOut(index, missing.get(name) ?? []);
    }
    this.#emptied = new Set(missing.keys());
  }
}
