import * as THREE from "three";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { Actor } from "../../people/testing/actor.ts";
import { Doll } from "../../people/testing/doll.ts";
import { LOOKS } from "../../people/testing/looks.ts";
import { lowerOnto } from "../../sitting3d.ts";
import { cutsBetween, solidOfCarving } from "../../things/testing/clearance.ts";
import { STILL } from "../../world/sways.ts";
import { MODELS } from "./models.ts";
import { AT_THE_WHEEL, leanOverWheel } from "./potter.ts";

const DEEPEST = 0.026;
const SEAT = { floor: 0, height: AT_THE_WHEEL.at[1], posture: AT_THE_WHEEL.posture } as const;
const FULL_KICK = 0.6;
const wheelFromSeat = new THREE.Matrix4().makeTranslation(0, 0, -AT_THE_WHEEL.at[2]);

beforeAll(() => void vi.useFakeTimers({ toFake: ["performance"] }));
afterAll(() => void vi.useRealTimers());

it("lets everybody throw and kick with their legs around the wheel, never through it", () => {
  const parts = (["wheel", "wheel_head"] as const).map((name) => [name, solidOfCarving(MODELS[name])] as const);
  const wrong = Object.entries(LOOKS).flatMap(([dress, look]) =>
    [false, true].flatMap((isWorking) => {
      const { skeleton, root, body } = new Actor(look);
      lowerOnto(SEAT, skeleton, 0, STILL);
      leanOverWheel(skeleton, isWorking, FULL_KICK, 0);
      root.updateMatrixWorld(true);
      const doll = new Doll(look, skeleton);
      return parts.flatMap(([name, solid]) => cutsBetween(solid, wheelFromSeat, body, doll).filter(({ limb, depth }) => limb === "legs" && depth > DEEPEST).map(({ depth }) => `${dress}${isWorking ? " kicking" : ""}: ${(depth * 100).toFixed(1)} cm inside ${name}`));
    }),
  );
  expect(wrong).toEqual([]);
}, 60_000);
