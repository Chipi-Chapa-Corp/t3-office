import * as THREE from "three";
import type { PackedKit } from "./kitFormat.ts";

export class Kit {
  readonly geometry = new THREE.BufferGeometry();
  readonly ranges: readonly object[];
  readonly #ids: ReadonlyMap<string, number>;

  constructor({ position, normal, tone, index, models }: PackedKit) {
    this.geometry.setAttribute("position", new THREE.BufferAttribute(position, 4, true));
    this.geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 4, true));
    this.geometry.setAttribute("tone", new THREE.BufferAttribute(tone, 4, true));
    this.geometry.setIndex(new THREE.BufferAttribute(index, 1));
    this.#ids = new Map(models.map(({ name }, id) => [name, id]));
    this.ranges = models.map(({ start, count, center, radius }) => ({ start, count, active: true, boundingSphere: new THREE.Sphere(new THREE.Vector3(...center), radius) }));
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

  override dispose(): this {
    this.geometry = new THREE.BufferGeometry();
    return super.dispose();
  }
}
