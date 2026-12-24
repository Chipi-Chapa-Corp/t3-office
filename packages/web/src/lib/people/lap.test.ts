import { expect, it } from "vitest";
import { LOOK_OPTIONS, type Look, lookOfIdentity } from "@t3-office/protocol";
import { KNEE_DROP, shapeBody } from "./anatomy.ts";
import { fit } from "./testing/pokes.ts";
import { play } from "./testing/poses.ts";

const LYING = 0.045;

const GARMENTS: readonly Partial<Look>[] = [
  { top: "knit", bottom: "chinos", outer: "raincoat" },
  { top: "knit", bottom: "chinos", outer: "apron" },
  { top: "tee", bottom: "skirt", outer: "none" },
];

it.each(GARMENTS.flatMap((garment) => LOOK_OPTIONS.build.map((build) => ({ ...garment, build }))))("cloth lies on the lap of somebody seated: $outer over $bottom, $build", (outfit) => {
  const look = { ...lookOfIdentity("model"), ...outfit };
  const body = shapeBody(look);
  const { skeleton, carriedBy } = fit(look);
  Array.from(play("sit", skeleton));
  const overThighs = carriedBy("skirtFront").map((point) => skeleton.rightLeg.worldToLocal(point)).filter(({ y }) => y < -0.12 && y > -KNEE_DROP);
  const gaps = overThighs.map(({ y, z }) => z - body.leg(1, -y, 0, 0)[2]);
  expect(gaps.length).toBeGreaterThan(20);
  const [lowest, highest] = [Math.min(...gaps), Math.max(...gaps)];
  expect(lowest > 0 && highest < LYING, `cloth from ${lowest} to ${highest} above the thighs`).toBe(true);
});
