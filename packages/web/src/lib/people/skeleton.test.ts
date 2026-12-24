import { defaultLook, encodeLook } from "@t3-office/protocol";
import { expect, it } from "vitest";
import { capture, createSkeleton, strikePose } from "./skeleton.ts";

it("gives somebody else exactly the pose that was captured, whatever the first one does next", () => {
  const [original, echo] = [createSkeleton(encodeLook(defaultLook("Ada"))), createSkeleton(encodeLook(defaultLook("Ada")))];
  original.leftArm.rotation.set(-1.2, 0.3, 0.1);
  original.body.position.y = 0.4;
  original.head.rotation.y = 0.7;
  const pose = capture(original);
  original.leftArm.rotation.set(0, 0, 0);
  original.body.position.y = 0;
  strikePose(echo, pose);
  expect(echo.leftArm.rotation.x).toBeCloseTo(-1.2);
  expect(echo.body.position.y).toBeCloseTo(0.4);
  expect(echo.head.rotation.y).toBeCloseTo(0.7);
});
