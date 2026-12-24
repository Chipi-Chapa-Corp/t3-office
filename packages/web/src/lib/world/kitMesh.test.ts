import * as THREE from "three";
import { expect, it } from "vitest";
import { VIEW_MARGIN } from "../render/viewVolume.ts";
import { KitMesh } from "./kitMesh.ts";

let seed = 5;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const between = (from: number, to: number) => from + random() * (to - from);

function drawn(mesh: KitMesh | THREE.BatchedMesh): number[][] {
  const { _multiDrawCount, _multiDrawStarts, _multiDrawCounts, _indirectTexture } = mesh as KitMesh;
  const instances = _indirectTexture.image.data as Uint32Array;
  return Array.from({ length: _multiDrawCount }, (_, draw) => [instances[draw]!, _multiDrawStarts[draw]!, _multiDrawCounts[draw]!]);
}

it("draws everything Three.js would from any place, and nothing far outside, while the camera drifts and pieces move, change shape and hide", () => {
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
  let extras = 0;
  let total = 0;
  const sphere = new THREE.Sphere();
  const wide = new THREE.Frustum();
  for (let step = 0; step < 200; step += 1) {
    if (step % 30 === 0) {
      camera.position.set(between(-40, 40), between(1, 30), between(-40, 40));
      camera.lookAt(between(-40, 40), 0, between(-40, 40));
    }
    camera.position.x += between(-0.5, 0.5);
    camera.rotateY(between(-0.01, 0.01));
    camera.fov = Math.min(70, Math.max(20, camera.fov + between(-1, 1)));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (step % 3 === 1) {
      place();
      for (const mesh of [kit, reference]) mesh.setMatrixAt(step % 200, matrix);
    }
    if (step % 3 === 2) for (const mesh of [kit, reference]) mesh.setVisibleAt(step, false);
    if (step % 5 === 4) for (const mesh of [kit, reference]) mesh.setGeometryIdAt(step, step % shapes.length);
    for (const mesh of [kit, reference]) {
      mesh.onBeforeRender({} as never, undefined as never, camera, mesh.geometry, material, undefined as never);
    }
    const mine = drawn(kit);
    expect(mine).toEqual(expect.arrayContaining(drawn(reference)));
    wide.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const known = new Set(drawn(reference).map(([instance]) => instance));
    for (const [instance] of mine) {
      if (known.has(instance)) continue;
      kit.getMatrixAt(instance!, matrix);
      kit.getBoundingSphereAt(kit.getGeometryIdAt(instance!), sphere)!.applyMatrix4(matrix);
      sphere.radius += 4 * VIEW_MARGIN;
      expect(wide.intersectsSphere(sphere)).toBe(true);
      extras += 1;
    }
    total += mine.length;
  }
  expect(total).toBeGreaterThan(2000);
  expect(extras).toBeLessThan(total * 0.1);
});

it("bounds a packed shape exactly as Three.js does", () => {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.BufferAttribute(Int16Array.from([-20000, 500, 90, 1, 12000, -31000, 4, 1, 77, 8000, 32000, 1]), 4, true));
  shape.setIndex([0, 1, 2]);
  const [ours, theirs] = [KitMesh, THREE.BatchedMesh].map((Mesh) => {
    const mesh = new Mesh(1, 3, 3, new THREE.MeshBasicMaterial());
    return mesh.getBoundingSphereAt(mesh.addGeometry(shape), new THREE.Sphere())!;
  });
  expect(ours!.center.distanceTo(theirs!.center)).toBeCloseTo(0, 4);
  expect(ours!.radius).toBeCloseTo(theirs!.radius, 4);
});

it("sends its order to the graphics card even when only the first piece is drawn", () => {
  const shape = new THREE.BoxGeometry();
  const kit = new KitMesh(1, shape.attributes.position!.count, shape.index!.count, new THREE.MeshBasicMaterial());
  kit.setMatrixAt(kit.addInstance(kit.addGeometry(shape)), new THREE.Matrix4());
  expect(kit._indirectTexture.version).toBeGreaterThan(0);
});
