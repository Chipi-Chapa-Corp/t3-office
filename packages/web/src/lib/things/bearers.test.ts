import { encodeLook, lookOfIdentity } from "@t3-office/protocol";
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "../people/skeleton.ts";
import { ThingBearers } from "./bearers.ts";
import { KINDS } from "./catalog.ts";
import type { Hold, ThingSpec } from "./thing.ts";
import { EMPTY_SKY, IN_THE_OPEN } from "./testing/standWith.ts";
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
  const bounces: number[] = [];
  const bearers = new ThingBearers(store, EMPTY_SKY, (_id, { y }) => bounces.push(y));
  const id = `${kind}:one`;
  store.update({ id, step: isUsed ? 1 : 0, place: { type: "held", by: "me", isUsed } });
  const pose = (seconds: number, pace: number) => {
    for (let time = 0; time < seconds; time += DT) {
      vi.advanceTimersByTime(DT * 1000);
      root.position.x += Math.sin(YAW) * pace * DT;
      root.position.z += Math.cos(YAW) * pace * DT;
      root.updateMatrixWorld(true);
      bearers.pose("me", { body, distance: pace * DT, yaw: YAW, slope: 0, isAloft: false, dt: DT, view: null, isGesturing: false, around: IN_THE_OPEN });
    }
    root.updateMatrixWorld(true);
    return bearers.carriageOf("me", id)!;
  };
  return { root, body, store, bearers, bounces, id, pose };
}

function heldAs({ carry, use }: ThingSpec, isUsed: boolean): Hold | null {
  if (carry.type !== "held") return null;
  if (!isUsed) return carry;
  if (use.type === "raise") return use.hold(1);
  if (use.type === "throw") return use.windUp;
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
        expect(hand.distanceTo(new THREE.Vector3(...grip.at).applyMatrix4(matrix)), i === 0 ? "right hand" : "left hand").toBeLessThan(GRASPED);
      });
    });
  },
);

it("a balloon trails behind whoever runs with it and swings upright again when they stop", () => {
  const { pose } = standHolding("party_balloon", false);
  expect(pose(2, 5).motion.swing[1]).toBeLessThan(-0.3);
  expect(Math.hypot(...pose(4, 0).motion.swing)).toBeLessThan(0.02);
});

describe.each(Object.entries(KINDS).filter(([, { use }]) => use.type === "consume" && use.isMeal))("a bite of the %s", (kind) => {
  it("stays at the mouth, or in a hand at the mouth, long enough to be seen, and goes down again", () => {
    const { body, pose } = standHolding(kind, true);
    let atTheMouth = 0;
    for (let time = 0; time < 1.4; time += DT) {
      const { matrix } = pose(DT, 0);
      const mouth = body.gait.head.getWorldPosition(new THREE.Vector3());
      const food = [new THREE.Vector3().setFromMatrixPosition(matrix), ...body.arms.map(({ hand }) => hand.getWorldPosition(new THREE.Vector3()))];
      if (food.some((spot) => spot.distanceTo(mouth) < NEAR_THE_MOUTH)) atTheMouth += DT;
    }
    expect(atTheMouth).toBeGreaterThan(0.25);
    expect(pose(1, 0).motion.used).toBeLessThan(0.05);
  });
});

it("somebody else is seen bouncing the basketball on the floor while they walk, and with it in both hands when they stand", () => {
  const { root, body, bounces, pose } = standHolding("basketball", false);
  pose(3, 3);
  expect(bounces.length).toBeGreaterThanOrEqual(4);
  for (const y of bounces) expect(y - root.position.y).toBeLessThan(0.3);
  const { matrix } = pose(1.5, 0);
  const grips = heldAs(KINDS.basketball!, false)!.hands;
  body.arms.forEach(({ hand }, i) => {
    expect(hand.getWorldPosition(new THREE.Vector3()).distanceTo(new THREE.Vector3(...grips[i]!.at).applyMatrix4(matrix))).toBeLessThan(GRASPED);
  });
  const before = bounces.length;
  pose(2, 0);
  expect(bounces).toHaveLength(before);
});

it("the leg of whoever stands at a kicked ball swings for a moment, but not at a ball in the air", () => {
  const { root, body, bearers, pose } = standHolding("apple", false);
  const { rotation } = body.legs[0].hip;
  const swungBy = (height: number, seconds: number) => {
    pose(1, 0);
    bearers.kickFrom([root.position.x + Math.sin(YAW) * 0.5, root.position.y + height, root.position.z + Math.cos(YAW) * 0.5], 1);
    for (let time = 0; time < seconds; time += DT) {
      rotation.x = 0;
      pose(DT, 0);
    }
    return -rotation.x;
  };
  expect(swungBy(0.14, 0.1)).toBeGreaterThan(0.6);
  expect(swungBy(1.4, 0.1)).toBeLessThan(0.1);
  expect(Math.abs(swungBy(0.14, 0.6))).toBeLessThan(0.1);
});

it("the arm follows a throw through and is down again half a second later, however long the frisbee flies", () => {
  const { body, store, bearers, id, pose } = standHolding("frisbee", false);
  pose(1, 0);
  const flight = Array.from({ length: 60 }, (_, i) => ({ at: [i * 0.5, 1.2, 0] as [number, number, number], turn: [0, 0, 0, 1] as [number, number, number, number] }));
  store.update({ id, step: 0, place: { type: "left", since: 0, frame: { area: "street", isEast: false, isSouth: false }, spot: flight.at(-1)!, flight } });
  const handAfter = (seconds: number) => {
    pose(seconds, 0);
    return body.arms[0].hand.getWorldPosition(new THREE.Vector3()).y;
  };
  const [thrown, swinging] = [handAfter(0.05), handAfter(0.2)];
  expect(swinging).toBeLessThan(thrown - 0.1);
  handAfter(0.3);
  expect(bearers.hasHandsOut("me")).toBe(false);
  expect(store.isAirborne(id)).toBe(true);
});

it("a self-portrait shows the face and the hat of whoever takes it, and not the inside of the head of a friend at the lens", () => {
  const { root, body, store, bearers, pose } = standHolding("instant_camera", true);
  const friend = standHolding("apple", false);
  store.update({ id: "straw_hat:one", step: 0, place: { type: "worn", by: "me" } });
  store.update({ id: "straw_hat:two", step: 0, place: { type: "worn", by: "friend" } });
  const lens = new THREE.Vector3(root.position.x + Math.sin(YAW) * 0.7, root.position.y + 1.5, root.position.z + Math.cos(YAW) * 0.7);
  const isSeen = (avatarId: string, { gait }: typeof body) => [gait.head.visible, bearers.carriageOf(avatarId, avatarId === "me" ? "straw_hat:one" : "straw_hat:two") !== null];
  const standAt = (away: number) => {
    friend.root.position.set(root.position.x + Math.sin(YAW) * away, root.position.y, root.position.z + Math.cos(YAW) * away);
    friend.root.updateMatrixWorld(true);
    const still = { distance: 0, yaw: YAW, slope: 0, isAloft: false, dt: DT, isGesturing: false, around: IN_THE_OPEN };
    bearers.pose("me", { ...still, body, view: new THREE.Matrix4() });
    bearers.pose("friend", { ...still, body: friend.body, view: null });
  };
  pose(1, 0);
  for (const [away, isInTheShot] of [[0.8, false], [1.4, true]] as const) {
    standAt(away);
    expect(isSeen("me", body)).toEqual([false, false]);
    expect(isSeen("friend", friend.body)).toEqual([true, true]);
    bearers.poseForPhoto(lens);
    expect(isSeen("me", body)).toEqual([true, true]);
    expect(isSeen("friend", friend.body)).toEqual([isInTheShot, isInTheShot]);
  }
});
