import * as THREE from "three";
import { type Fixture, KitBatch } from "../kitBatch.ts";
import { Kit } from "../kitMesh.ts";
import { openParcel, type Parcel } from "../parcel.ts";
import { wrapTown } from "../townMesh.ts";
import type { Stance } from "../plan.ts";
import type { FittedCellar } from "./cellar.worker.ts";
import { furnishCellar } from "./cellarFittings.ts";
import type { CellarParty } from "./cellarParty.ts";
import { type Cellar, isInCellar } from "./cellarPlan.ts";
import cellarUrl from "./cellar.worker.ts?worker&url";

const READY_WITHIN = 24;
const SEEN_WITHIN = 14;

function fitOut(cellar: Cellar): Promise<Parcel<FittedCellar>> {
  const worker = new Worker(cellarUrl, { type: "module" });
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<Parcel<FittedCellar>>) => resolve(data);
    worker.onerror = ({ message }) => reject(new Error(`The cellar was not fitted out: ${message}`));
    worker.postMessage(cellar);
  });
}

export class CellarRoom implements Fixture {
  readonly root = new THREE.Group();
  readonly #cellar: Cellar;
  readonly #party: CellarParty;
  #isOrdered = false;
  #isGone = false;
  #delivered: FittedCellar | null = null;
  #kit: Kit | null = null;
  #walls: THREE.Group | null = null;
  #goods: KitBatch | null = null;

  constructor(cellar: Cellar, party: CellarParty) {
    this.#cellar = cellar;
    this.#party = party;
  }

  get isFitted(): boolean {
    return this.#goods !== null;
  }

  approach({ x, y, z }: Pick<Stance, "x" | "y" | "z">, isOpen: boolean): boolean {
    const distance = Math.hypot(this.#cellar.x - x, this.#cellar.z - z);
    this.root.visible = distance < SEEN_WITHIN && (isOpen || isInCellar(this.#cellar, x, z, y));
    if (!this.#isOrdered && distance < READY_WITHIN) {
      this.#isOrdered = true;
      void fitOut(this.#cellar).then((parcel) => {
        if (!this.#isGone) this.#delivered = openParcel(parcel);
      });
    }
    if (!this.#delivered) return false;
    this.#moveIn(this.#delivered);
    this.#delivered = null;
    return true;
  }

  #moveIn({ shell, kit }: FittedCellar): void {
    this.#kit = new Kit(kit);
    this.#walls = wrapTown([shell], "indoors");
    const placements = furnishCellar(this.#cellar);
    this.#goods = new KitBatch(this.#kit, placements, "shop");
    this.#party.furnish(this.#goods, placements);
    this.root.add(this.#walls, this.#goods.root, this.#party.root);
    this.root.updateMatrixWorld(true);
  }

  dispose(): void {
    this.#isGone = true;
    this.#party.dispose();
    this.#goods?.dispose();
    this.#kit?.geometry.dispose();
    this.#walls?.traverse((part) => part instanceof THREE.Mesh && part.geometry.dispose());
  }
}
