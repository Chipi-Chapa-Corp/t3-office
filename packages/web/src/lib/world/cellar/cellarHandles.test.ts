import { type CellarState, distanceToCollider, encodeLook, getOfficeFootprint, type Handle, HANDLES, LEVERS, lookOfIdentity, PLAIN_CELLAR, WORLD_SCALE } from "@t3-office/protocol";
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
import { LEVER_ACROSS } from "./leverPlan.ts";

const layout = createMap(3, 3);
const { cellar } = planPlace(layout, getOfficeFootprint(layout)).plan;
const fittings = furnishCellar(cellar);
const [handles, solids] = [new CellarHandles(cellar, fittings), collideProps(fittings)];
const STRIDE = 0.1;
const MID_PULL_MS = 310;
const FINGERS = 0.35;
const EASY_TO_FIND = 25;
const ELBOW_ROOM = 0.1;

function pullFrom(x: number, z: number, handle: Handle, isOn: boolean): { readonly miss: number; readonly squeeze: number } {
  const skeleton = createSkeleton(encodeLook(lookOfIdentity("somebody")));
  const root = new THREE.Group().add(skeleton.root);
  const state: CellarState = { ...PLAIN_CELLAR, [handle]: { isOn, at: 0, pulls: 1, by: "ann" } };
  const grip = handles.gripOf(handle, state, MID_PULL_MS).clone();
  root.position.set(x, cellar.y, z);
  handles.stepUp("ann", root.position, state, MID_PULL_MS);
  root.rotation.y = Math.atan2(grip.x - x, grip.z - z);
  root.updateMatrixWorld(true);
  const body = bearerBodyOf(gaitBodyOf(root, skeleton), skeleton);
  handles.reach("ann", body, state, MID_PULL_MS);
  root.updateMatrixWorld(true);
  const squeeze = Math.min(...solids.map((solid) => distanceToCollider(solid, root.position.x / WORLD_SCALE, root.position.z / WORLD_SCALE) * WORLD_SCALE));
  return { miss: body.arms[0].hand.getWorldPosition(new THREE.Vector3()).distanceTo(grip), squeeze };
}

it("offers the key only from where a step brings the hand to the handle, with nothing in between", () => {
  const pulls = new Map<Handle, ReturnType<typeof pullFrom>[]>();
  for (let across = -cellar.halfWidth; across < cellar.halfWidth; across += STRIDE) {
    for (let out = cellar.back; out < SHOP.front; out += STRIDE) {
      const { x, z } = toWorldSpot(cellar, across, out);
      if (solids.some((solid) => distanceToCollider(solid, x / WORLD_SCALE, z / WORLD_SCALE) < PLAYER_COLLISION_RADIUS)) continue;
      handles.deedNear({ x, z }, 0, PLAIN_CELLAR, (handle) => pulls.set(handle, [...(pulls.get(handle) ?? []), pullFrom(x, z, handle, true), pullFrom(x, z, handle, false)]))?.press();
    }
  }
  expect(new Set(pulls.keys())).toEqual(new Set(HANDLES));
  for (const [handle, all] of pulls) {
    expect(Math.max(...all.map(({ miss }) => miss)), handle).toBeLessThan(FINGERS);
    expect(Math.min(...all.map(({ squeeze }) => squeeze)), handle).toBeGreaterThan(ELBOW_ROOM);
    expect(all.length / 2, handle).toBeGreaterThan(EASY_TO_FIND);
  }
});

it("names each lever to somebody who stands a metre before it", () => {
  const titles = LEVERS.map((lever) => {
    const at = toWorldSpot(cellar, LEVER_ACROSS[lever], cellar.back + 1.1);
    const { x, z } = handles.spotOf(lever);
    return handles.deedNear(at, Math.atan2(x - at.x, z - at.z), PLAIN_CELLAR, () => undefined)?.hint.title;
  });
  expect(titles).toEqual(["Lights out", "Music", "Mirror ball", "Fog", "Laundry"]);
});

it("puts the body back where it stood once the lever is pulled", () => {
  const { x, z } = toWorldSpot(cellar, LEVER_ACROSS.music, cellar.back + 1.2);
  const state: CellarState = { ...PLAIN_CELLAR, music: { isOn: true, at: 0, pulls: 1, by: "ann" } };
  const stepOf = (avatarId: string, now: number) => {
    const position = new THREE.Vector3(x, cellar.y, z);
    handles.stepUp(avatarId, position, state, now);
    return Math.hypot(position.x - x, position.z - z);
  };
  expect(stepOf("ann", MID_PULL_MS)).toBeGreaterThan(0.3);
  expect(stepOf("ann", 2_000)).toBe(0);
  expect(stepOf("bob", MID_PULL_MS)).toBe(0);
});
