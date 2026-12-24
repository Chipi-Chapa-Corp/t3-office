import * as THREE from "three";
import type { Shelves } from "../../things/goods.ts";
import type { RaisedBlock } from "../architecture.ts";
import { type Fixture, KitBatch } from "../kitBatch.ts";
import type { Kit } from "../kitMesh.ts";
import { openParcel, type Parcel } from "../parcel.ts";
import type { Stance } from "../plan.ts";
import { wrapTown } from "../townMesh.ts";
import cellarUrl from "./cellar.worker.ts?worker&url";
import { furnishCellar } from "./cellarFittings.ts";
import type { CellarParty } from "./cellarParty.ts";
import { type Cellar, isInCellar } from "./cellarPlan.ts";

const READY_WITHIN = 24;
const SEEN_WITHIN = 14;

function raise(cellar: Cellar): Promise<Parcel<RaisedBlock>> {
  const worker = new Worker(cellarUrl, { type: "module" });
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<Parcel<RaisedBlock>>) => resolve(data);
    worker.onerror = ({ message }) => reject(new Error(`The cellar was not raised: ${message}`));
    worker.postMessage(cellar);
  });
}

export class CellarRoom implements Fixture {
  readonly root = new THREE.Group();
  readonly #cellar: Cellar;
  readonly #party: CellarParty;
  readonly #goods: KitBatch;
  #isOrdered = false;
  #isGone = false;
  #delivered: RaisedBlock | null = null;
  #walls: Fixture | null = null;

  constructor(cellar: Cellar, party: CellarParty, kit: Kit, shelves: Shelves) {
    [this.#cellar, this.#party] = [cellar, party];
    const placements = furnishCellar(cellar);
    this.#goods = new KitBatch(kit, placements, "shop");
    shelves.add(placements, this.#goods);
    party.furnish(this.#goods, placements);
    this.root.add(this.#goods.root, party.root);
  }

  get isFitted(): boolean {
    return this.#walls !== null;
  }

  approach({ x, y, z }: Pick<Stance, "x" | "y" | "z">, isOpen: boolean): boolean {
    const distance = Math.hypot(this.#cellar.x - x, this.#cellar.z - z);
    this.root.visible = this.isFitted && distance < SEEN_WITHIN && (isOpen || isInCellar(this.#cellar, x, z, y));
    if (!this.#isOrdered && distance < READY_WITHIN) {
      this.#isOrdered = true;
      void raise(this.#cellar).then((parcel) => {
        if (!this.#isGone) this.#delivered = openParcel(parcel);
      });
    }
    if (!this.#delivered) return false;
    this.#walls = wrapTown([this.#delivered], "indoors");
    this.#delivered = null;
    this.root.add(this.#walls.root);
    this.root.updateMatrixWorld(true);
    return true;
  }

  dispose(): void {
    this.#isGone = true;
    this.#party.dispose();
    this.#goods.dispose();
    this.#walls?.dispose();
  }
}
