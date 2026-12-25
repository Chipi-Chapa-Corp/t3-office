import type { Collider, ThingSpot } from "@t3-office/protocol";
import * as THREE from "three";
import { onRelease } from "../releases.ts";
import { composeMatrix, type KitBatch } from "../world/kitBatch.ts";
import { goodName, type PackedGood } from "../world/kitFormat.ts";
import type { Kit } from "../world/kitMesh.ts";
import type { Placement } from "../world/plan.ts";
import { collideLoose } from "../world/solids.ts";
import { GOOD_KINDS, type GoodKind } from "./goodKinds.ts";
import { inPack } from "./kitMix.ts";
import { smallThing } from "./smallThing.ts";
import type { ThingSpec } from "./thing.ts";

export const GOODS = "goods";
export const ARM_REACH = 2.35;
const CELL = 4;
const LARGEST_SHELF = 1.6;
const PLACED_BY = 4;

const shapes = new Map<string, { readonly shape: PackedGood; readonly color: number }>();
const specs = new Map<string, ThingSpec>();

onRelease(() => {
  shapes.clear();
  specs.clear();
});

export function knowGoodsOf(kit: Kit, pack = ""): void {
  for (const shelf of kit.names) kit.goodsOf(shelf).forEach((shape, i) => shapes.set(goodName(inPack(pack, shelf), i), { shape, color: kit.colorOf(goodName(shelf, i)) }));
}

type Stretch = readonly [across: number, up: number, out: number];

const UNPAINTED = 0xffffff;
const inHundredths = (size: number): string => `${size < 0 ? "n" : ""}${Math.abs(Math.round(size * 100))}`;

function writeStretch(scale: Placement["scale"]): string[] {
  const [across, up] = typeof scale === "number" ? [scale, scale] : scale;
  if (Math.round(across * 100) === 100) return [];
  return [`${up === across ? "u" : "s"}${inHundredths(across)}`];
}

function readStretch(marks: readonly string[]): Stretch {
  const [mark] = marks.filter((one) => /^[us]/.test(one));
  const across = mark ? Number(mark.slice(1)) / 100 : 1;
  return mark?.startsWith("u") ? [across, across, across] : [across, 1, 1];
}

const writeTint = (tint: number | undefined): string[] => (tint === undefined ? [] : [`t${tint.toString(16)}`]);

function readTint(marks: readonly string[]): number {
  const [mark] = marks.filter((one) => one.startsWith("t"));
  return mark ? parseInt(mark.slice(1), 16) : UNPAINTED;
}

export const nameOfPlace = ({ asset, scale, tint, x, y, z }: Placement): string => [asset, ...writeStretch(scale), ...writeTint(tint), ...[x, y, z].map(inHundredths)].join("-");
const cellOf = (x: number, z: number): string => `${Math.floor(x / CELL)}:${Math.floor(z / CELL)}`;

const idOf = (shelf: string, good: number): string => `${GOODS}:${shelf}-${good + 1}`;

export const isGood = (id: string): boolean => id.startsWith(`${GOODS}:`);

export function partsOf(id: string): { readonly shelf: string; readonly asset: string; readonly stretch: Stretch; readonly tint: number; readonly good: number } {
  const parts = id.slice(GOODS.length + 1).split("-");
  const marks = parts.slice(1, -PLACED_BY);
  return { shelf: parts.slice(0, -1).join("-"), asset: parts[0]!, stretch: readStretch(marks), tint: readTint(marks), good: Number(parts.at(-1)) - 1 };
}

export function goodSpec(id: string): ThingSpec | null {
  const { asset, stretch, tint, good } = partsOf(id);
  const name = goodName(asset, good);
  const key = `${name} ${stretch.join(" ")} ${tint}`;
  const known = specs.get(key);
  if (known) return known;
  const carved = shapes.get(name);
  if (!carved) return null;
  const { shape, color } = carved;
  const spec = smallThing(name, shape, GOOD_KINDS[shape.kind as GoodKind], stretch, tint, color);
  specs.set(key, spec);
  return spec;
}

type ShelfBatch = Pick<KitBatch, "leaveOut">;
type RoomAt = (x: number, z: number) => unknown;

interface Shelf {
  readonly name: string;
  readonly placement: Placement;
  readonly batch: ShelfBatch;
  readonly index: number;
}

export interface LooseGood {
  readonly id: string;
  readonly spec: ThingSpec;
  readonly spot: ThingSpot;
  readonly colliders: readonly Collider[];
  readonly isVacant: false;
}

const place = new THREE.Matrix4();
const at = new THREE.Vector3();
const turn = new THREE.Quaternion();
const scale = new THREE.Vector3();
const own = new THREE.Quaternion();

function spotOf({ placement }: Shelf, { foot, turn: turned }: PackedGood, lift: number): ThingSpot {
  place.copy(composeMatrix(placement, 1));
  own.set(...turned);
  at.set(0, lift, 0).applyQuaternion(own).add(new THREE.Vector3(...foot)).applyMatrix4(place);
  place.decompose(scale, turn, scale);
  turn.multiply(own);
  return { at: at.toArray(), turn: [turn.x, turn.y, turn.z, turn.w] };
}

export class Shelves {
  readonly #kit: Kit;
  readonly #roomAt: RoomAt;
  readonly #pack: string;
  readonly #byName = new Map<string, Shelf>();
  readonly #cells = new Map<string, Shelf[]>();
  readonly #lying = new Map<Shelf, readonly LooseGood[]>();
  #emptied: ReadonlySet<string> = new Set();

  constructor(kit: Kit, roomAt: RoomAt, pack = "") {
    this.#kit = kit;
    this.#roomAt = roomAt;
    this.#pack = pack;
    knowGoodsOf(kit, pack);
  }

  add(placements: readonly Placement[], batch: ShelfBatch): void {
    placements.forEach((placement, index) => {
      const { asset, x, z } = placement;
      if (this.#isCarved(asset) && this.#kit.goodsOf(asset).length === 0) return;
      const shelf = { name: inPack(this.#pack, nameOfPlace(placement)), placement, batch, index };
      this.#byName.set(shelf.name, shelf);
      const cell = cellOf(x, z);
      const others = this.#cells.get(cell);
      if (others) others.push(shelf);
      else this.#cells.set(cell, [shelf]);
    });
  }

  #isCarved(asset: string): boolean {
    return this.#kit.idOf(asset) !== undefined;
  }

  awaitedFor(id: string): string | null {
    const asset = this.#byName.get(partsOf(id).shelf)?.placement.asset;
    return asset && !this.#isCarved(asset) ? asset : null;
  }

  homeOf(id: string): ThingSpot | null {
    const { shelf: name, good } = partsOf(id);
    const shelf = this.#byName.get(name);
    const spec = goodSpec(id);
    return shelf && spec ? spotOf(shelf, this.#kit.goodsOf(shelf.placement.asset)[good]!, spec.rests.put.roll === 0 ? spec.rests.put.lift : 0) : null;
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
    if (!this.#isCarved(shelf.placement.asset)) return [];
    const colliders = collideLoose([shelf.placement]);
    const goods = this.#kit.goodsOf(shelf.placement.asset).flatMap(({ foot }, i): LooseGood[] => {
      const id = idOf(shelf.name, i);
      const [spec, spot] = [goodSpec(id)!, this.homeOf(id)!];
      return foot[1] > ARM_REACH ? [] : [{ id, spec, spot, colliders, isVacant: false }];
    });
    this.#lying.set(shelf, goods);
    return goods;
  }

  bodies(isAway: (id: string) => boolean): Collider[] {
    return collideLoose([...this.#byName.values()].flatMap(({ name, placement }) => (isAway(idOf(name, 0)) ? [] : [placement])));
  }

  misses(asset: string): boolean {
    return [...this.#emptied].some((name) => this.#byName.get(name)!.placement.asset === asset);
  }

  empty(away: Iterable<string>): void {
    const missing = new Map<string, PackedGood[]>();
    for (const id of away) {
      const { shelf, good } = partsOf(id);
      const known = this.#byName.get(shelf);
      const taken = known && this.#kit.goodsOf(known.placement.asset)[good];
      if (taken) missing.set(shelf, [...(missing.get(shelf) ?? []), taken]);
    }
    for (const name of new Set([...this.#emptied, ...missing.keys()])) {
      const { batch, index } = this.#byName.get(name)!;
      batch.leaveOut(index, missing.get(name) ?? []);
    }
    this.#emptied = new Set(missing.keys());
  }
}
