import * as THREE from "three";
import { expect, it } from "vitest";
import { CameraView } from "./cameraView.ts";

function lookingDownAt(x: number): CameraView {
  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 200);
  camera.position.set(x, 24, 0.01);
  camera.lookAt(x, 0, 0);
  camera.updateMatrixWorld();
  const view = new CameraView();
  view.update(camera);
  return view;
}

it("sees actors on screen and just past its edge, not far ones", () => {
  const view = lookingDownAt(0);
  expect(view.seesActorAt(0, 0)).toBe(true);
  expect(view.seesActorAt(15, 0)).toBe(true);
  expect(view.seesActorAt(40, 0)).toBe(false);
});

it("still sees an actor that left while its last drawn pose is on screen", () => {
  const actor = new THREE.Group();
  actor.updateMatrixWorld(true);
  actor.position.x = 100;
  expect(lookingDownAt(0).seesActor(actor)).toBe(true);
  actor.updateMatrixWorld(true);
  expect(lookingDownAt(0).seesActor(actor)).toBe(false);
});
