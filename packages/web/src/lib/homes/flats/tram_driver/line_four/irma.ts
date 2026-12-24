import { defaultLook, encodeLook } from "@t3-office/protocol";
import type { Skeleton } from "../../../../people/skeleton.ts";
import { bendLegs, lowerOnto } from "../../../../sitting3d.ts";
import { UPRIGHT } from "../../../../world/seatPoses.ts";
import { STILL } from "../../../../world/sways.ts";

const BENCH = 0.46;
const WAVES_FOR = 3.2;
const LOOKS_ROUND = 0.75;

export const IRMA = encodeLook({
  ...defaultLook("Irma"),
  skin: 0xf7d3ba,
  build: "slim",
  glasses: "round",
  hair: "bun",
  hairColor: 0xe4e2de,
  top: "blazer",
  topColor: 0x24304a,
  topAccent: 0xe2a63d,
  bottom: "skirt",
  bottomColor: 0x24304a,
  shoes: "loafers",
  shoesColor: 0x5a4336,
});

export function restOnTheBench(skeleton: Skeleton, clock: number, joinedAt: number | null): void {
  const seat = { floor: 0, height: BENCH, posture: UPRIGHT };
  skeleton.body.rotation.set(0, 0, 0);
  lowerOnto(seat, skeleton, 0, STILL);
  const { leg, knee } = bendLegs(seat, STILL);
  for (const hip of [skeleton.leftLeg, skeleton.rightLeg]) hip.rotation.x = leg;
  for (const joint of [skeleton.leftKnee, skeleton.rightKnee]) joint.rotation.x = knee;
  for (const [shoulder, elbow] of [[skeleton.leftArm, skeleton.leftElbow], [skeleton.rightArm, skeleton.rightElbow]] as const) {
    shoulder.rotation.set(UPRIGHT.arm, 0, 0);
    elbow.rotation.x = UPRIGHT.elbow;
  }
  const since = joinedAt === null ? 0 : clock - joinedAt;
  const near = Math.min(1, since / 1.5);
  skeleton.head.rotation.set(Math.sin(clock * 0.7) * 0.02 + near * 0.04, near * LOOKS_ROUND + Math.sin(clock * 0.31) * 0.08 * (1 - near), 0);
  if (since > 1 && since < 1 + WAVES_FOR) {
    skeleton.leftArm.rotation.set(-0.5, 0, 0.5);
    skeleton.leftElbow.rotation.x = -2 + Math.sin(clock * 9) * 0.22;
  }
}
