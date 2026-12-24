import { setFlagsFromString } from "node:v8";
import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { forgetNode, observeMotion, observeNode } from "./nodeObserver.ts";

setFlagsFromString("--allow-natives-syntax");
const hasFastProperties = new Function("object", "return %HasFastProperties(object)") as (object: object) => boolean;

function createListener() {
  return { onVisibilityChange: vi.fn(), onAppearanceChange: vi.fn() };
}

it("does not slow down the nodes it watches", () => {
  const mesh = new THREE.Mesh();
  const listener = createListener();
  observeNode(mesh, listener);
  observeMotion(mesh, { onMove: () => undefined });
  forgetNode(mesh, listener);
  expect(hasFastProperties(mesh)).toBe(true);
});

it("reports real changes to the latest listener only", () => {
  const mesh = new THREE.Mesh();
  const [previous, current] = [createListener(), createListener()];
  observeNode(mesh, previous);
  observeNode(mesh, current);
  forgetNode(mesh, previous);
  mesh.visible = true;
  expect(current.onVisibilityChange).not.toHaveBeenCalled();
  mesh.visible = false;
  mesh.castShadow = true;
  mesh.material = new THREE.MeshBasicMaterial();
  expect(current.onVisibilityChange).toHaveBeenCalledTimes(1);
  expect(current.onAppearanceChange).toHaveBeenCalledTimes(2);
  expect(previous.onVisibilityChange).not.toHaveBeenCalled();
  forgetNode(mesh, current);
  mesh.visible = true;
  expect(current.onVisibilityChange).toHaveBeenCalledTimes(1);
});
