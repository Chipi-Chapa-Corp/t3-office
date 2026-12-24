import * as THREE from "three";
import type { PackedKit } from "./kitFormat.ts";

export class Kit {
  readonly geometry = new THREE.BufferGeometry();
  readonly ranges: readonly object[];
  readonly #ids: ReadonlyMap<string, number>;

  constructor({ position, normal, tone, index, models }: PackedKit) {
    this.geometry.setAttribute("position", new THREE.BufferAttribute(position, 4, true));
    this.geometry.setAttribute("facing", new THREE.BufferAttribute(normal, 4, true));
    this.geometry.setAttribute("tone", new THREE.BufferAttribute(tone, 4, true));
    this.geometry.setIndex(new THREE.BufferAttribute(index, 1));
    this.#ids = new Map(models.map(({ name }, id) => [name, id]));
    this.ranges = models.map(({ start, count, low, high, radius }) => {
      const boundingBox = new THREE.Box3(new THREE.Vector3(...low), new THREE.Vector3(...high));
      return { start, count, active: true, boundingBox, boundingSphere: new THREE.Sphere(boundingBox.getCenter(new THREE.Vector3()), radius) };
    });
  }

  idOf(name: string): number | undefined {
    return this.#ids.get(name);
  }
}

export class KitMesh extends THREE.BatchedMesh {
  constructor({ geometry, ranges }: Kit, count: number, material: THREE.Material) {
    super(count, 0, 0, material);
    this.geometry = geometry;
    Object.assign(this, { _geometryInfo: ranges, _geometryCount: ranges.length, _geometryInitialized: true });
    this.sortObjects = false;
    this.frustumCulled = false;
    this.boundingSphere = new THREE.Sphere();
    this.userData.sharedMaterial = true;
  }

  override dispose(): void {
    this.geometry = new THREE.BufferGeometry();
    super.dispose();
  }
}
