import { encodeLook, lookOfIdentity } from "@t3-office/protocol";
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "../people/skeleton.ts";
import { ThingBearers } from "./bearers.ts";
import { KINDS } from "./catalog.ts";
import type { Hold, ThingSpec } from "./thing.ts";
import { ThingStore } from "./thingStore.ts";

const DT = 1 / 30;
const ARM_LENGTH = 0.9;
const GRASPED = 0.06;
const YAW = 0.8;
const NEAR_THE_MOUTH = 0.42;

afterEach(() => {
  vi.useRealTimers();
});

function standHolding(kind: string, isUsed: boolean) {
  vi.useFakeTimers({ toFake: ["performance"] });
  const skeleton = createSkeleton(encodeLook(lookOfIdentity("somebody")));
  const root = new THREE.Group().add(skeleton.root);
  root.position.set(40, -0.36, 70);
  root.rotation.y = YAW;
  root.updateMatrixWorld(true);
  const body = bearerBodyOf(gaitBodyOf(root, skeleton), skeleton);
  const store = new ThingStore();
  const bearers = new ThingBearers(store);
  const id = `${kind}:one`;
  store.update({ id, step: isUsed ? 1 : 0, place: { type: "held", by: "me", isUsed } });
  const pose = (seconds: number, pace: number) => {
    for (let time = 0; time < seconds; time += DT) {
      vi.advanceTimersByTime(DT * 1000);
      root.position.x += Math.sin(YAW) * pace * DT;
      root.position.z += Math.cos(YAW) * pace * DT;
      root.updateMatrixWorld(true);
      bearers.pose("me", { body, distance: pace * DT, yaw: YAW, slope: 0, dt: DT, view: null });
    }
    root.updateMatrixWorld(true);
    return bearers.carriageOf("me", id)!;
  };
  return { root, body, pose };
}

function heldAs({ carry, use }: ThingSpec, isUsed: boolean): Hold | null {
  if (carry.type !== "held") return null;
  if (!isUsed) return carry;
  if (use.type === "raise") return use.hold(1);
  return use.type === "read" ? use.hold : null;
}

describe.each(Object.entries(KINDS).flatMap(([kind, spec]) => [false, true].flatMap((isUsed) => (heldAs(spec, isUsed) ? [{ kind, spec, isUsed }] : []))))(
  "$kind in the hands, used: $isUsed",
  ({ kind, spec, isUsed }) => {
    it("is where the person is, and the hands are on it", () => {
      const { root, body, pose } = standHolding(kind, isUsed);
      const { matrix } = pose(4, 0);
      const at = new THREE.Vector3().setFromMatrixPosition(matrix);
      expect(Math.hypot(at.x - root.position.x, at.z - root.position.z)).toBeLessThan(ARM_LENGTH);
      heldAs(spec, isUsed)!.hands.forEach((grip, i) => {
        if (!grip) return;
        const hand = body.arms[i]!.hand.getWorldPosition(new THREE.Vector3());
        expect(hand.distanceTo(new THREE.Vector3(...grip).applyMatrix4(matrix)), i === 0 ? "right hand" : "left hand").toBeLessThan(GRASPED);
      });
    });
  },
);

it("a balloon trails behind whoever runs with it and swings upright again when they stop", () => {
  const { pose } = standHolding("party_balloon", false);
  expect(pose(2, 5).motion.swing[1]).toBeLessThan(-0.3);
  expect(Math.hypot(...pose(4, 0).motion.swing)).toBeLessThan(0.02);
});

describe.each(Object.entries(KINDS).filter(([, { use }]) => use.type === "eat"))("a bite of the %s", (kind) => {
  it("stays at the mouth long enough to be seen, and the hand goes down again", () => {
    const { body, pose } = standHolding(kind, true);
    let atTheMouth = 0;
    for (let time = 0; time < 1.4; time += DT) {
      const { matrix } = pose(DT, 0);
      const mouth = body.gait.head.getWorldPosition(new THREE.Vector3());
      if (new THREE.Vector3().setFromMatrixPosition(matrix).distanceTo(mouth) < NEAR_THE_MOUTH) atTheMouth += DT;
    }
    expect(atTheMouth).toBeGreaterThan(0.25);
    expect(pose(1, 0).motion.used).toBeLessThan(0.05);
  });
});
