import * as THREE from "three";
import { encodeLook, lookOfIdentity } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "../people/skeleton.ts";
import { ThingBearers } from "./bearers.ts";
import { EMPTY_SKY, IN_THE_OPEN } from "./testing/standWith.ts";
import { ThingStore } from "./thingStore.ts";

const id = "bicycle:entrance-1";
const PARTS = ["head", "leftKnee", "rightKnee", "leftAnkle", "rightAnkle", "leftElbow", "rightElbow"] as const;
const MOVED = ["body", "spine", "neck", "leftLeg", "rightLeg", "leftArm", "rightArm", ...PARTS] as const;
const ANKLES = [PARTS.indexOf("leftAnkle"), PARTS.indexOf("rightAnkle")];

function person(height: "petite" | "towering") {
  const skeleton = createSkeleton(encodeLook({ ...lookOfIdentity("somebody"), height }));
  const root = new THREE.Group().add(skeleton.root);
  root.updateMatrixWorld(true);
  return { root, skeleton, body: bearerBodyOf(gaitBodyOf(root, skeleton), skeleton) };
}

describe("getting on and off", () => {
  it("starts a flight from the saddle in the pose the rider had, and never leaves the body behind", () => {
    const { root, skeleton: { body: hips, leftArm: arm }, body } = person("towering");
    const store = new ThingStore();
    const bearers = new ThingBearers(store, EMPTY_SKY, () => undefined);
    const frame = () => {
      bearers.pose("me", { body, distance: 0, yaw: 0, slope: 0, isAloft: false, dt: 1 / 60, view: null, isGesturing: false, around: IN_THE_OPEN });
      root.updateMatrixWorld(true);
    };
    root.updateMatrixWorld(true);
    store.update({ id, step: 0, place: { type: "held", by: "me", isUsed: true } });
    for (let i = 0; i < 60; i += 1) frame();
    const [seat, grip] = [hips.position.clone(), arm.quaternion.clone()];
    store.update({ id, step: 0, place: { type: "gone", since: 0, departure: null } });
    for (let i = 0; i < 24; i += 1) {
      root.position.z += 8 / 60;
      arm.quaternion.identity();
      frame();
      if (i === 0) {
        expect(hips.position.distanceTo(seat)).toBeLessThan(0.2);
        expect(arm.quaternion.angleTo(grip)).toBeLessThan(0.1);
      }
      expect(hips.position.length()).toBeLessThan(seat.length() + 0.35);
    }
  });

  it.each([[30, -0.46, "towering"], [60, 0.46, "petite"], [144, -0.46, "petite"]] as const)("is one smooth movement that ends exactly in the seat and exactly on the feet, with the far leg over the saddle, at %i fps from %f m for somebody %s", (fps, from, height) => {
    const dt = 1 / fps;
    const { root, skeleton, body } = person(height);
    const parts = PARTS.map((name) => skeleton[name]);
    const store = new ThingStore();
    const bearers = new ThingBearers(store, EMPTY_SKY, () => undefined);
    const where = () => parts.map((part) => part.getWorldPosition(new THREE.Vector3()));
    const own = MOVED.map((name) => skeleton[name]).map((joint) => ({ joint, at: joint.position.clone(), turn: joint.quaternion.clone() }));
    const frame = () => {
      for (const { joint, at, turn } of own) {
        joint.position.copy(at);
        joint.quaternion.copy(turn);
      }
      bearers.pose("me", { body, distance: 0, yaw: 0, slope: 0, isAloft: false, dt, view: null, isGesturing: false, around: IN_THE_OPEN });
      root.updateMatrixWorld(true);
      return where();
    };
    let highest = [0, 0];
    const [far, near] = from < 0 ? [1, 0] : [0, 1];
    const fastest = (x: number, seconds: number) => {
      let before = where();
      root.position.x = x;
      let worst = 0;
      highest = [0, 0];
      for (let time = 0; time < seconds; time += dt) {
        const now = frame();
        highest = highest.map((y, i) => Math.max(y, now[ANKLES[i]!]!.y));
        now.forEach((at, i) => (worst = Math.max(worst, at.distanceTo(before[i]!) / dt)));
        before = now;
      }
      return worst;
    };
    root.position.set(from, 0, 0);
    root.updateMatrixWorld(true);
    const standing = frame();

    store.update({ id, step: 0, place: { type: "held", by: "me", isUsed: true } });
    expect(fastest(0, 1)).toBeLessThan(11);
    expect(highest[far]!).toBeGreaterThan(0.8);
    expect(highest[near]!).toBeLessThan(0.7);
    const seated = frame();
    expect(frame().every((at, i) => at.distanceTo(seated[i]!) < 1e-6)).toBe(true);
    expect(seated[0]!.y).toBeGreaterThan(1.2);

    store.update({ id, step: 0, place: { type: "gone", since: 0, departure: null } });
    expect(fastest(from, 1)).toBeLessThan(11);
    expect(highest[far]!).toBeGreaterThan(0.8);
    expect(highest[near]!).toBeLessThan(0.7);
    frame().forEach((at, i) => expect(at.distanceTo(standing[i]!)).toBeLessThan(0.02));
  });
});
