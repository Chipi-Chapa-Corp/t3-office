import * as THREE from "three";
import { shopGlass } from "../world/glass.ts";
import type { Fixture } from "../world/kitBatch.ts";
import { type Stance, toWorldSpot } from "../world/plan.ts";
import type { Pane } from "./venue.ts";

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

export function glazeRoom(shop: Stance, panes: readonly Pane[]): Fixture {
  const root = new THREE.Group();
  const [square, round] = [new THREE.PlaneGeometry(1, 1), new THREE.CircleGeometry(0.5, ROUNDNESS)];
  const meshes = [
    { shape: square, own: panes.filter(({ isRound }) => !isRound) },
    { shape: round, own: panes.filter(({ isRound }) => isRound) },
  ].flatMap(({ shape, own }) => (own.length > 0 ? [glaze(shop, own, shape)] : []));
  for (const mesh of meshes) root.add(mesh);
  return {
    root,
    dispose() {
      for (const mesh of meshes) mesh.dispose();
      square.dispose();
      round.dispose();
    },
  };
}
