import type { Collider, ThingPlace, ThingSpot } from "@t3-office/protocol";
import * as THREE from "three";
import type { Kit } from "../world/kit.ts";
import { KitBatch } from "../world/kitBatch.ts";
import type { Placement } from "../world/plan.ts";
import { moveSpot, type ThingAreas } from "./areas.ts";
import { paintOf, specOf } from "./catalog.ts";
import { homeSpot } from "./homes.ts";
import { collideThing, matrixOf, restingAs } from "./spots.ts";
import { AT_REST, type ThingHome, type ThingMotion, type ThingSpec } from "./thing.ts";
import type { ThingStore } from "./thingStore.ts";

export interface RestingThing {
  readonly id: string;
  readonly spec: ThingSpec;
  readonly spot: ThingSpot;
  readonly colliders: readonly Collider[];
}

interface HeldThing {
  readonly by: string;
  readonly spec: ThingSpec;
  readonly first: number;
}

export interface Carriage {
  readonly matrix: THREE.Matrix4;
  readonly motion: ThingMotion;
}

const pieceMatrix = new THREE.Matrix4();

function lay(asset: string, id: string, spec: ThingSpec): Placement {
  return { asset, x: 0, y: 0, z: 0, rotY: 0, scale: 1, tint: paintOf(id, spec) };
}

export class ThingStage {
  readonly root = new THREE.Group();
  readonly #store: ThingStore;
  readonly #carriageOf: (avatarId: string) => Carriage | null;
  #homes: readonly ThingHome[] = [];
  #areas: ThingAreas | null = null;
  #homeBatch: { readonly batch: KitBatch; readonly first: number } | null = null;
  #moved: KitBatch | null = null;
  #resting: readonly RestingThing[] = [];
  #held: readonly HeldThing[] = [];
  #colliders: readonly Collider[] = [];
  #drawn: { readonly version: number; readonly kit: Kit | null } | null = null;

  constructor(store: ThingStore, carriageOf: (avatarId: string) => Carriage | null) {
    this.#store = store;
    this.#carriageOf = carriageOf;
    this.root.userData.staticWorld = true;
  }

  get resting(): readonly RestingThing[] {
    return this.#resting;
  }

  get colliders(): readonly Collider[] {
    return this.#colliders;
  }

  settle(homes: readonly ThingHome[], areas: ThingAreas): void {
    this.#homes = homes;
    this.#areas = areas;
    this.#drawn = null;
  }

  attachHomes(batch: KitBatch, first: number): void {
    this.#homeBatch = { batch, first };
    this.#drawn = null;
  }

  refresh(kit: Kit | null): boolean {
    const { version } = this.#store;
    if (!this.#areas || (this.#drawn?.version === version && this.#drawn.kit === kit)) return false;
    this.#drawn = { version, kit };
    const resting: RestingThing[] = [];
    const held: HeldThing[] = [];
    const placements: Placement[] = [];
    const still: { readonly first: number; readonly matrices: readonly THREE.Matrix4[] }[] = [];
    this.#homes.forEach((home, i) => {
      const isHome = this.#store.get(home.id) === null;
      this.#homeBatch?.batch.setVisible(this.#homeBatch.first + i, isHome);
      if (isHome) resting.push(this.#rest(home.id, specOf(home.id)!, homeSpot(home)));
    });
    for (const [id, place] of this.#store.entries()) {
      const spec = specOf(id);
      if (!spec) continue;
      const first = placements.length;
      if (place.type === "held") {
        held.push({ by: place.by, spec, first });
        placements.push(...spec.pieces(AT_REST).map(({ asset }) => lay(asset, id, spec)));
        continue;
      }
      const spot = this.#locate(place);
      if (!spot) continue;
      resting.push(this.#rest(id, spec, spot));
      const pieces = spec.pieces(restingAs(spot, spec).motion);
      placements.push(...pieces.map(({ asset }) => lay(asset, id, spec)));
      still.push({ first, matrices: pieces.map(({ matrix }) => matrixOf(spot).multiply(matrix)) });
    }
    this.#resting = resting;
    this.#colliders = resting.flatMap(({ colliders }) => colliders);
    this.#held = held;
    if (kit) this.#draw(kit, placements);
    for (const { first, matrices } of still) matrices.forEach((matrix, i) => this.#moved?.pose(first + i, matrix));
    this.carry();
    return true;
  }

  carry(): boolean {
    for (const { by, spec, first } of this.#held) {
      const carriage = this.#carriageOf(by);
      spec.pieces(carriage?.motion ?? AT_REST).forEach(({ matrix }, i) => {
        this.#moved?.setVisible(first + i, carriage !== null);
        if (carriage) this.#moved?.pose(first + i, pieceMatrix.multiplyMatrices(carriage.matrix, matrix));
      });
    }
    return this.#held.length > 0;
  }

  dispose(): void {
    this.#moved?.dispose();
  }

  #rest(id: string, spec: ThingSpec, spot: ThingSpot): RestingThing {
    return { id, spec, spot, colliders: collideThing(spec.model, spot) };
  }

  #locate({ frame, spot }: Extract<ThingPlace, { type: "left" }>): ThingSpot | null {
    const origin = this.#areas!.originOf(frame);
    return origin && moveSpot(spot, origin, 1);
  }

  #draw(kit: Kit, placements: readonly Placement[]): void {
    this.#moved?.dispose();
    this.root.clear();
    this.#moved = placements.length > 0 ? new KitBatch(kit, placements, "street") : null;
    if (this.#moved) this.root.add(this.#moved.root);
    this.root.updateMatrixWorld(true);
  }
}
