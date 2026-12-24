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
  const overThighs = carriedBy("rightSkirt").map((point) => skeleton.rightLeg.worldToLocal(point)).filter(({ y }) => y < -0.12 && y > -KNEE_DROP);
  const gaps = overThighs.map(({ y, z }) => z - body.leg(1, -y, 0, 0)[2]);
  expect(gaps.length).toBeGreaterThan(20);
  const [lowest, highest] = [Math.min(...gaps), Math.max(...gaps)];
  expect(lowest > 0 && highest < LYING, `cloth from ${lowest} to ${highest} above the thighs`).toBe(true);
});

it.each(GARMENTS.flatMap((garment) => ["walk", "run"].map((pace) => ({ ...garment, pace }))))("cloth lies on the raised knee and hangs down over the other leg: $outer over $bottom at a $pace", ({ pace, ...outfit }) => {
  const look = { ...lookOfIdentity("model"), ...outfit };
  const body = shapeBody(look);
  const { skeleton, carriedBy } = fit(look);
  const legs = [
    { side: -1, bone: "leftSkirt", hip: skeleton.leftLeg },
    { side: 1, bone: "rightSkirt", hip: skeleton.rightLeg },
  ] as const;
  const [deepest, apart]: [number[], number[]] = [[], []];
  for (const _ of play(pace, skeleton)) {
    const cloth = legs.map(({ side, bone, hip }) => {
      const points = carriedBy(bone);
      const height = points.reduce((sum, { y }) => sum + y, 0) / points.length;
      const gaps = points.map((point) => hip.worldToLocal(point)).filter(({ y }) => y < -0.08 && y > -KNEE_DROP).map(({ x, y, z }) => {
        const [front, back] = [body.leg(side, -y, 0, 0)[2], body.leg(side, -y, 0, Math.PI)[2]];
        return Math.hypot(x, z - (front + back) / 2) - (front - back) / 2;
      });
      return { height, pitch: -hip.rotation.x, gap: Math.min(...gaps) };
    }).sort((a, b) => a.pitch - b.pitch);
    const [behind, ahead] = [cloth[0]!, cloth[1]!];
    deepest.push(-ahead.gap);
    if (ahead.pitch - behind.pitch > 0.6) apart.push(ahead.height - behind.height);
  }
  expect(apart.length).toBeGreaterThan(0);
  expect(Math.min(...apart)).toBeGreaterThan(0.04);
  expect(Math.max(...deepest)).toBeLessThan(0.012);
});
