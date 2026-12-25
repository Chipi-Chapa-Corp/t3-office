import * as THREE from "three";
import { shopGlass } from "../world/glass.ts";
import type { Fixture } from "../world/kitBatch.ts";
import { type Stance, toWorldSpot } from "../world/plan.ts";
import type { Pane, Sheet } from "./venue.ts";

const ROUNDNESS = 20;

function glaze(shop: Stance, panes: readonly Pane[], shape: THREE.BufferGeometry): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(shape, shopGlass, panes.length);
  mesh.userData.sharedMaterial = true;
  mesh.frustumCulled = false;
  const [spot, turned, size] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
  for (const [i, { at: [across, up, out], turn = 0, pitch = 0, size: [width, height] }] of panes.entries()) {
    const { x, z } = toWorldSpot(shop, across, out);
    turned.setFromEuler(new THREE.Euler(pitch, shop.rotY + turn, 0, "YXZ"));
    mesh.setMatrixAt(i, new THREE.Matrix4().compose(spot.set(x, shop.y + up, z), turned, size.set(width, height, 1)));
  }
  return mesh;
}

function joinSheets({ x, y, z, rotY }: Stance, sheets: readonly Sheet[]): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(sheets.flat(2), 3));
  geometry.setIndex(sheets.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((corner) => i * 4 + corner)));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, shopGlass);
  mesh.userData.sharedMaterial = true;
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  return mesh;
}

export function glazeRoom(shop: Stance, panes: readonly Pane[], sheets: readonly Sheet[]): Fixture {
  const root = new THREE.Group();
  const [square, round] = [new THREE.PlaneGeometry(1, 1), new THREE.CircleGeometry(0.5, ROUNDNESS)];
  const meshes = [
    { shape: square, own: panes.filter(({ isRound }) => !isRound) },
    { shape: round, own: panes.filter(({ isRound }) => isRound) },
  ].flatMap(({ shape, own }) => (own.length > 0 ? [glaze(shop, own, shape)] : []));
  const joined = sheets.length > 0 ? [joinSheets(shop, sheets)] : [];
  for (const mesh of [...meshes, ...joined]) root.add(mesh);
  return {
    root,
    dispose() {
      for (const mesh of meshes) mesh.dispose();
      for (const { geometry } of joined) geometry.dispose();
      square.dispose();
      round.dispose();
    },
  };
}
