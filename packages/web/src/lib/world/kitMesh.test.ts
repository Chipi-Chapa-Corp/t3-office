import * as THREE from "three";
import { expect, it } from "vitest";
import { VIEW_MARGIN } from "../render/viewVolume.ts";
import { type Kit, KitMesh } from "./kitMesh.ts";

let seed = 5;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const between = (from: number, to: number) => from + random() * (to - from);

function drawn(mesh: KitMesh | THREE.BatchedMesh): number[][] {
  const { _multiDrawCount, _multiDrawStarts, _multiDrawCounts, _indirectTexture } = mesh as KitMesh;
  const instances = _indirectTexture.image.data as Uint32Array;
  return Array.from({ length: _multiDrawCount }, (_, draw) => [instances[draw]!, _multiDrawStarts[draw]!, _multiDrawCounts[draw]!]);
}

function stockOf(store: THREE.BatchedMesh): Pick<Kit, "geometry" | "ranges"> {
  const { _geometryInfo: ranges } = store as unknown as { readonly _geometryInfo: Kit["ranges"] };
  return { geometry: store.geometry, ranges };
}

it("draws everything Three.js would from any place, and nothing far outside, while the camera drifts and pieces move, change shape and hide", () => {
  const shapes = [new THREE.BoxGeometry(2, 1, 4), new THREE.SphereGeometry(1.5), new THREE.ConeGeometry(1, 5)];
  const vertices = shapes.reduce((total, shape) => total + shape.attributes.position!.count, 0);
  const indices = shapes.reduce((total, shape) => total + shape.index!.count, 0);
  const material = new THREE.MeshBasicMaterial();
  const reference = new THREE.BatchedMesh(200, vertices, indices, material);
  reference.sortObjects = false;
  shapes.forEach((shape) => reference.addGeometry(shape));
  const kit = new KitMesh(stockOf(reference), 200, material);
  const matrix = new THREE.Matrix4();
  const place = () => {
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(between(0, 6), between(0, 6), between(0, 6)));
    const spot = new THREE.Vector3(between(-60, 60), between(-5, 5), between(-60, 60));
    return matrix.compose(spot, turn, new THREE.Vector3(between(0.2, 3), between(0.2, 3), between(0.2, 3)));
  };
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
    if (step % 7 === 6) kit.drawNearestFirst(camera.position);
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

it("draws the nearest pieces first once it is told where the eye is", () => {
  const shape = new THREE.BoxGeometry();
  const material = new THREE.MeshBasicMaterial();
  const store = new THREE.BatchedMesh(1, shape.attributes.position!.count, shape.index!.count, material);
  store.addGeometry(shape);
  const kit = new KitMesh(stockOf(store), 60, material);
  const spots = Array.from({ length: 60 }, () => new THREE.Vector3(between(-20, 20), 0, between(-60, -5)));
  for (const { x, y, z } of spots) kit.setMatrixAt(kit.addInstance(0), new THREE.Matrix4().makeTranslation(x, y, z));
  const camera = new THREE.PerspectiveCamera(70, 1.6, 0.1, 100);
  camera.updateMatrixWorld();
  kit.drawNearestFirst(camera.position);
  kit.onBeforeRender({} as never, undefined as never, camera);
  const distances = drawn(kit).map(([instance]) => Math.floor(spots[instance!]!.lengthSq()));
  expect(distances.length).toBeGreaterThan(20);
  expect(distances).toEqual(distances.toSorted((a, b) => a - b));
});

it("sends its order to the graphics card even when only the first piece is drawn", () => {
  const shape = new THREE.BoxGeometry();
  const material = new THREE.MeshBasicMaterial();
  const store = new THREE.BatchedMesh(1, shape.attributes.position!.count, shape.index!.count, material);
  store.addGeometry(shape);
  const kit = new KitMesh(stockOf(store), 1, material);
  kit.setMatrixAt(kit.addInstance(0), new THREE.Matrix4());
  expect(kit._indirectTexture.version).toBeGreaterThan(0);
});

it("leaves goods out of a shelf, keeps drawing all the rest and nothing twice, and puts them back", () => {
  const shelf = new THREE.BoxGeometry(1, 1, 1, 4, 4, 4);
  const corners = shelf.index!.count;
  const store = new THREE.BatchedMesh(1, shelf.attributes.position!.count, corners, new THREE.MeshBasicMaterial());
  store.addGeometry(shelf);
  const mesh = new KitMesh(stockOf(store), 3, new THREE.MeshBasicMaterial());
  for (let instance = 0; instance < 3; instance += 1) mesh.setMatrixAt(mesh.addInstance(0), new THREE.Matrix4().makeTranslation(instance * 2, 0, 0));
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.set(2, 0, 20);
  camera.updateMatrixWorld();
  const shownOf = (wanted: number): number[] => {
    mesh.onBeforeRender(null as never, null as never, camera);
    const bytes = shelf.index!.array.BYTES_PER_ELEMENT;
    return drawn(mesh)
      .flatMap(([instance, start, count]) => (instance === wanted ? Array.from({ length: count! }, (_, i) => start! / bytes + i) : []))
      .sort((a, b) => a - b);
  };
  const whole = Array.from({ length: corners }, (_, i) => i);
  const singles = Array.from({ length: Math.floor(corners / 6) }, (_, i) => ({ start: i * 6, count: 3 }));
  for (const gaps of [[{ start: 6, count: 9 }], [{ start: 30, count: 6 }, { start: 0, count: 12 }, { start: 12, count: 3 }], [{ start: corners - 6, count: 6 }], singles, [{ start: 0, count: corners }], []]) {
    mesh.leaveOut(1, gaps);
    expect(shownOf(1)).toEqual(whole.filter((corner) => !gaps.some(({ start, count }) => corner >= start && corner < start + count)));
    expect(shownOf(0)).toEqual(whole);
    expect(shownOf(2)).toEqual(whole);
  }
  mesh.leaveOut(1, singles);
  mesh.setVisibleAt(1, false);
  expect(shownOf(1)).toEqual([]);
});
