import { encodeLook } from "@t3-office/protocol";
import type { Skeleton } from "../../../../people/skeleton.ts";
import { JUNO } from "../../../homes/juno.ts";

export const JUNO_AGAIN = encodeLook(JUNO);

const REACH = { shoulder: -0.72, elbow: -0.75, dip: 0.16 } as const;
const LOOKS_ROUND = 0.9;
const WAVES_FOR = 3.4;

export function playAlong(skeleton: Skeleton, clock: number, step: number, tapped: number, heardAt: number | null): void {
  const since = heardAt === null ? 0 : clock - heardAt;
  const turned = Math.min(1, since / 1.2);
  const isWaving = since > 1 && since < 1 + WAVES_FOR;
  skeleton.body.rotation.set(0, turned * 0.35, 0);
  skeleton.spine.rotation.set(0.1 - turned * 0.06, 0, Math.sin(clock * 2.6) * 0.025);
  skeleton.head.rotation.set(0.24 * (1 - turned) + Math.sin(clock * 5.2) * 0.04, turned * LOOKS_ROUND, 0);
  for (const [i, [shoulder, elbow]] of ([[skeleton.leftArm, skeleton.leftElbow], [skeleton.rightArm, skeleton.rightElbow]] as const).entries()) {
    const press = step % 2 === i ? tapped : 0;
    shoulder.rotation.set(REACH.shoulder + press * REACH.dip, 0, (i === 0 ? 1 : -1) * 0.08);
    elbow.rotation.x = REACH.elbow + press * REACH.dip;
  }
  if (!isWaving) return;
  skeleton.leftArm.rotation.set(-0.4, 0, 0.6);
  skeleton.leftElbow.rotation.x = -2.1 + Math.sin(clock * 9) * 0.25;
}
