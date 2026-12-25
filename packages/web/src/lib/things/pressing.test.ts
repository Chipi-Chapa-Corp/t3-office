import { encodeLook, WorkBenchSchema } from "@t3-office/protocol";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { BenchStore } from "../benchStore.ts";
import { type Side, SIDES } from "../people/anatomy.ts";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "../people/skeleton.ts";
import { LOOKS } from "../people/testing/looks.ts";
import type { KitBatch } from "../world/kitBatch.ts";
import { Usables } from "./usables.ts";

const PRESSED = 0.3;
const OVER = 0.9;
const TOUCHING = 0.03;
const HANGS = 0.9;
const NEAR_ENOUGH = 0.45;

function standBefore(asset: string, look: keyof typeof LOOKS, away: number, yaw = 0) {
  let now = 10_000;
  const skeleton = createSkeleton(encodeLook(LOOKS[look]!));
  const root = new THREE.Group().add(skeleton.root);
  const body = bearerBodyOf(gaitBodyOf(root, skeleton), skeleton);
  root.position.set(3, 0, 4 - away);
  root.rotation.y = yaw;
  root.updateMatrixWorld(true);
  const benches = new BenchStore(() => undefined, () => now);
  const uses = new Usables(benches, vi.fn(), vi.fn());
  uses.attach("street", [{ asset, x: 3, y: 0, z: 4, rotY: 0, scale: 1 }], {} as KitBatch, () => true);
  const { id, work } = WorkBenchSchema.parse(uses.near(3, 4)[0]!.press!.request);
  const handsAfter = (seconds: number, sides: readonly Side[] = SIDES) => {
    now = 10_000;
    benches.hear({ id, work, by: "me", at: now });
    now += seconds * 1000;
    for (const { shoulder, elbow } of body.arms) for (const joint of [shoulder, elbow]) joint.rotation.set(0, 0, 0);
    uses.pose("me", body, sides);
    root.updateMatrixWorld(true);
    return body.arms.map(({ hand }) => hand.getWorldPosition(new THREE.Vector3()));
  };
  return { uses, handsAfter };
}

describe("somebody who presses a thing", () => {
  it.each(Object.keys(LOOKS))("lays a hand on it and takes the hand back: %s", (look) => {
    const { uses, handsAfter } = standBefore("mailbox", look, 0.25 + NEAR_ENOUGH);
    const reached = handsAfter(PRESSED).filter(({ y }) => y > HANGS);
    expect(uses.isPressing("me")).toBe(true);
    expect(reached).toHaveLength(1);
    expect(Math.abs(reached[0]!.y - 1)).toBeLessThan(TOUCHING);
    expect(Math.abs(reached[0]!.z - 3.75)).toBeLessThan(TOUCHING);
    expect(handsAfter(OVER).filter(({ y }) => y > HANGS)).toEqual([]);
    expect(uses.isPressing("me")).toBe(false);
  });

  it("uses the hand that is free, and none when both are full", () => {
    const { handsAfter } = standBefore("lamp", "tee", NEAR_ENOUGH);
    const hanging = handsAfter(OVER);
    SIDES.forEach((side, i) => {
      const hands = handsAfter(PRESSED, [side]);
      expect(hands[i]!.y).toBeGreaterThan(hanging[i]!.y + 0.3);
      expect(hands[1 - i]).toEqual(hanging[1 - i]);
    });
    expect(handsAfter(PRESSED, [])).toEqual(hanging);
  });

  it("does not twist an arm back to a thing behind", () => {
    const { handsAfter } = standBefore("lamp", "tee", NEAR_ENOUGH, Math.PI);
    expect(handsAfter(PRESSED)).toEqual(handsAfter(OVER));
  });
});
