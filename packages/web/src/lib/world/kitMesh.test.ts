import * as THREE from "three";
import { expect, it } from "vitest";
import { KitMesh } from "./kitMesh.ts";

let seed = 5;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const between = (from: number, to: number) => from + random() * (to - from);

function drawn(mesh: KitMesh | THREE.BatchedMesh): number[][] {
  const { _multiDrawCount, _multiDrawStarts, _multiDrawCounts, _indirectTexture } = mesh as KitMesh;
  const instances = _indirectTexture.image.data as Uint32Array;
  return Array.from({ length: _multiDrawCount }, (_, draw) => [instances[draw]!, _multiDrawStarts[draw]!, _multiDrawCounts[draw]!]);
}

it("draws exactly what Three.js would from any place, also after pieces move and hide", () => {
  const shapes = [new THREE.BoxGeometry(2, 1, 4), new THREE.SphereGeometry(1.5), new THREE.ConeGeometry(1, 5)];
  const vertices = shapes.reduce((total, shape) => total + shape.attributes.position!.count, 0);
  const indices = shapes.reduce((total, shape) => total + shape.index!.count, 0);
  const material = new THREE.MeshBasicMaterial();
  const kit = new KitMesh(200, vertices, indices, material);
  const reference = new THREE.BatchedMesh(200, vertices, indices, material);
  reference.sortObjects = false;
  const matrix = new THREE.Matrix4();
  const place = () => {
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(between(0, 6), between(0, 6), between(0, 6)));
    const spot = new THREE.Vector3(between(-60, 60), between(-5, 5), between(-60, 60));
    return matrix.compose(spot, turn, new THREE.Vector3(between(0.2, 3), between(0.2, 3), between(0.2, 3)));
  };
  for (const mesh of [kit, reference]) shapes.forEach((shape) => mesh.addGeometry(shape));
  for (let instance = 0; instance < 200; instance += 1) {
    place();
    for (const mesh of [kit, reference]) mesh.setMatrixAt(mesh.addInstance(instance % shapes.length), matrix);
  }
  const camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, 80);
  for (let step = 0; step < 60; step += 1) {
    if (step % 3 === 0) {
      camera.position.set(between(-40, 40), between(1, 30), between(-40, 40));
      camera.lookAt(between(-40, 40), 0, between(-40, 40));
      camera.updateMatrixWorld();
    }
    if (step % 3 === 1) {
      place();
      for (const mesh of [kit, reference]) mesh.setMatrixAt(step, matrix);
    }
    if (step % 3 === 2) for (const mesh of [kit, reference]) mesh.setVisibleAt(step, false);
    for (const mesh of [kit, reference]) {
      mesh.onBeforeRender({} as never, undefined as never, camera, mesh.geometry, material, undefined as never);
    }
    expect(drawn(kit).length).toBeGreaterThan(0);
    expect(drawn(kit)).toEqual(drawn(reference));
  }
});
