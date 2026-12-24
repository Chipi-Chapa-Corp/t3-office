import * as THREE from "three";
import type { RaisedBlock } from "./architecture.ts";
import { BUILDING_LIFT, GROUND_Y } from "./cityPlan.ts";
import { orderPatterns, orderTown } from "./kit.ts";
import { KitBatch } from "./kitBatch.ts";
import type { Kit } from "./kitMesh.ts";
import type { Building } from "./plan.ts";
import { wrapTown } from "./townMesh.ts";

export class Town {
  readonly root = new THREE.Group();
  #ordered: readonly Building[] | null = null;
  #delivered: readonly RaisedBlock[] | null = null;
  #walls: THREE.Group | null = null;
  #props: KitBatch | null = null;
  #isSettled = false;

  get isSettled(): boolean {
    return this.#isSettled;
  }

  sync(buildings: readonly Building[], kit: Kit | null): boolean {
    if (this.#ordered !== buildings) this.#order(buildings);
    if (!this.#delivered || !kit) return false;
    this.#raze();
    this.#walls = wrapTown(this.#delivered);
    this.#props = new KitBatch(kit, this.#delivered.flatMap(({ outdoors }) => outdoors), "street");
    this.root.add(this.#walls, this.#props.root);
    this.root.updateMatrixWorld(true);
    this.#delivered = null;
    this.#isSettled = true;
    return true;
  }

  refine(eye: THREE.Vector3): void {
    this.#props?.refine(eye);
  }

  dispose(): void {
    this.#ordered = null;
    this.#raze();
    this.root.removeFromParent();
  }

  #order(buildings: readonly Building[]): void {
    this.#ordered = buildings;
    Promise.all([orderTown({ buildings, groundY: GROUND_Y + BUILDING_LIFT }), orderPatterns()]).then(
      ([blocks]) => {
        if (this.#ordered === buildings) this.#delivered = blocks;
      },
      (failure: unknown) => {
        this.#isSettled = true;
        throw failure;
      },
    );
  }

  #raze(): void {
    this.root.clear();
    this.#props?.dispose();
    this.#walls?.traverse((part) => part instanceof THREE.Mesh && part.geometry.dispose());
  }
}
