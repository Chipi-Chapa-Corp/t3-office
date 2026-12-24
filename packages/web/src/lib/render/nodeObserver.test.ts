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

it("leaves the scene of the running office alone when an updated office loads next to it", async () => {
  const mesh = new THREE.Mesh();
  const { material, geometry } = mesh;
  mesh.castShadow = true;
  const listener = createListener();
  observeNode(mesh, listener);
  vi.resetModules();
  vi.doMock("three", () => THREE);
  const updated = await import("./nodeObserver.ts");
  expect(updated.observeNode).not.toBe(observeNode);
  expect(mesh).toMatchObject({ visible: true, castShadow: true, receiveShadow: false });
  expect(mesh.material).toBe(material);
  expect(mesh.geometry).toBe(geometry);
  mesh.visible = false;
  expect(listener.onVisibilityChange).toHaveBeenCalledTimes(1);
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
