import * as THREE from "three";
import { publicAssetUrl } from "../appUrl.ts";
import type { Crowd } from "../people/crowd.ts";
import { unpackFigure } from "../people/figures.ts";
import { CAT_PACK, unpackCat } from "./catPack.ts";
import { POSES } from "./poses.ts";
import { type Pose, bendCat, createBones, writeCat } from "./rig.ts";

const NEAR = 7;

export class Zaplatka {
  readonly root = new THREE.Object3D();
  readonly #bones = createBones();
  pose: Pose = POSES.sit;
  #isNear = true;

  async enter(crowd: Crowd): Promise<void> {
    const response = await fetch(publicAssetUrl(`/${CAT_PACK}`));
    if (!response.ok) throw new Error(`The cat answered ${response.status}`);
    const { near, far } = unpackCat(await response.arrayBuffer());
    const write = (target: Float32Array, start: number) => writeCat(target, start, this.#bones, this.root.matrixWorld);
    crowd.admit({ isSeen: () => this.root.visible && this.#isNear, write }, unpackFigure(near));
    crowd.admit({ isSeen: () => this.root.visible && !this.#isNear, write }, unpackFigure(far));
  }

  step(eye: THREE.Vector3): void {
    this.root.updateMatrixWorld();
    this.#isNear = eye.distanceTo(this.root.position) < NEAR;
    bendCat(this.#bones, this.pose);
  }
}
