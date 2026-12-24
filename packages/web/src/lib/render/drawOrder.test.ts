import * as THREE from "three";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { toWorldX, toWorldZ } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { buildVisibleWorld } from "../physics/testing/visibleWorld.ts";

const JUST_ABOVE_FLOOR = 0.02;
const DOWN = new THREE.Vector3(0, -1, 0);

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

it("draws a floor before the ground it hides, so hidden ground costs no shading", () => {
  const layout = createMap(3, 2);
  const { root } = buildVisibleWorld(layout, []);
  const solid: THREE.Object3D[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.Mesh && !Array.isArray(object.material) && !object.material.transparent) solid.push(object);
  });
  for (const { x, y, w, h } of [layout.hallwayRect, ...layout.rooms.map(({ rect }) => rect)]) {
    const above = new THREE.Vector3(toWorldX(x + w * 0.37), JUST_ABOVE_FLOOR, toWorldZ(y + h * 0.61));
    const [floor, ...hidden] = new THREE.Raycaster(above, DOWN).intersectObjects(solid, false);
    expect(hidden.length).toBeGreaterThan(0);
    for (const { object } of hidden) expect(object.renderOrder).toBeGreaterThan(floor!.object.renderOrder);
  }
});
