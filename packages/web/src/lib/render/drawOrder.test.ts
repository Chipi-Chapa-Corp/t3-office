import * as THREE from "three";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { buildOfficeWorld3D, toWorldX, toWorldZ } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { Neighbourhood } from "../world/neighbourhood.ts";
import { findZones, layOfficeFloor } from "../world/officePlan.ts";
import { laySurface } from "../world/surfaces.ts";

const JUST_ABOVE_FLOOR = 0.02;
const DOWN = new THREE.Vector3(0, -1, 0);

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

it("draws a floor before the ground it hides, so hidden ground costs no shading", () => {
  const layout = createMap(3, 2);
  const office = buildOfficeWorld3D(layout);
  const place = new Neighbourhood(layout, office.exteriorFootprint);
  const solid: THREE.Object3D[] = [layOfficeFloor(place.office, findZones(place.office, [])), ...place.ground].map(laySurface);
  office.root.updateMatrixWorld(true);
  office.root.traverse((object) => {
    if (object instanceof THREE.Mesh && !Array.isArray(object.material) && !object.material.transparent) solid.push(object);
  });
  for (const { x, y, w, h } of [layout.hallwayRect, ...layout.rooms.map(({ rect }) => rect)]) {
    const above = new THREE.Vector3(toWorldX(x + w * 0.37), JUST_ABOVE_FLOOR, toWorldZ(y + h * 0.61));
    const [floor, ...beneath] = new THREE.Raycaster(above, DOWN).intersectObjects(solid, false);
    const hidden = beneath.filter(({ object }) => object !== floor!.object);
    expect(hidden.length).toBeGreaterThan(0);
    for (const { object } of hidden) expect(object.renderOrder).toBeGreaterThan(floor!.object.renderOrder);
  }
});
