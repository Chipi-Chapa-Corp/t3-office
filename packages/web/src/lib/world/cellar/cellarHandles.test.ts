import { type CellarState, distanceToCollider, encodeLook, getOfficeFootprint, type Handle, HANDLES, lookOfIdentity, PLAIN_CELLAR, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { expect, it } from "vitest";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "../../people/skeleton.ts";
import { createMap } from "../../physics/testing/officeMap.ts";
import { PLAYER_COLLISION_RADIUS } from "../../playerMotion.ts";
import { planPlace } from "../place.ts";
import { toWorldSpot } from "../plan.ts";
import { SHOP } from "../shopPlan.ts";
import { collideProps } from "../solids.ts";
import { furnishCellar } from "./cellarFittings.ts";
import { CellarHandles } from "./cellarHandles.ts";

const layout = createMap(3, 3);
const { cellar } = planPlace(layout, getOfficeFootprint(layout)).plan;
const fittings = furnishCellar(cellar);
const [handles, solids] = [new CellarHandles(cellar, fittings), collideProps(fittings)];
const STRIDE = 0.1;
const MID_PULL_MS = 310;
const FINGERS = 0.35;
const EASY_TO_FIND = 12;

function missFrom(x: number, z: number, handle: Handle, isOn: boolean): number {
  const skeleton = createSkeleton(encodeLook(lookOfIdentity("somebody")));
  const root = new THREE.Group().add(skeleton.root);
  const state: CellarState = { ...PLAIN_CELLAR, [handle]: { isOn, at: 0, pulls: 1, by: "ann" } };
  const grip = handles.gripOf(handle, state, MID_PULL_MS).clone();
  root.position.set(x, cellar.y, z);
  root.rotation.y = Math.atan2(grip.x - x, grip.z - z);
  root.updateMatrixWorld(true);
  const body = bearerBodyOf(gaitBodyOf(root, skeleton), skeleton);
  handles.reach("ann", body, state, MID_PULL_MS);
  root.updateMatrixWorld(true);
  return body.arms[0].hand.getWorldPosition(new THREE.Vector3()).distanceTo(grip);
}

it("offers the key only where the hand gets to the handle", () => {
  const misses = new Map<Handle, number[]>();
  for (let across = -cellar.halfWidth; across < cellar.halfWidth; across += STRIDE) {
    for (let out = cellar.back; out < SHOP.front; out += STRIDE) {
      const { x, z } = toWorldSpot(cellar, across, out);
      if (solids.some((solid) => distanceToCollider(solid, x / WORLD_SCALE, z / WORLD_SCALE) < PLAYER_COLLISION_RADIUS)) continue;
      handles.deedNear(x, z, PLAIN_CELLAR, (handle) => misses.set(handle, [...(misses.get(handle) ?? []), missFrom(x, z, handle, true), missFrom(x, z, handle, false)]))?.press();
    }
  }
  expect(new Set(misses.keys())).toEqual(new Set(HANDLES));
  for (const [handle, all] of misses) {
    expect(Math.max(...all), handle).toBeLessThan(FINGERS);
    expect(all.length / 2, handle).toBeGreaterThan(EASY_TO_FIND);
  }
});
