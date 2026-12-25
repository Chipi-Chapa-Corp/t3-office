import * as THREE from "three";
import { turnBetween } from "../gait3d.ts";
import type { Offering } from "../offers/offer.ts";

const [REACH, SAME_FLOOR, FACING] = [1.5, 0.6, 0.7];
const OVERHEAD = 2.2;

export function friendBefore(feet: THREE.Vector3, facing: number, company: Iterable<readonly [id: string, at: THREE.Vector3]>, selfId: string): readonly [id: string, at: THREE.Vector3] | null {
  const before = [...company].filter(([id, { x, y, z }]) => id !== selfId && Math.abs(y - feet.y) < SAME_FLOOR && Math.hypot(x - feet.x, z - feet.z) < REACH && Math.abs(turnBetween(facing, Math.atan2(x - feet.x, z - feet.z))) < FACING);
  return before.toSorted(([, a], [, b]) => a.distanceTo(feet) - b.distanceTo(feet))[0] ?? null;
}

export const offerGift: Offering = ({ self, selfId, feet, handsWorld, props: { avatarStore }, things: { hands, bearers }, body }) => {
  if (!feet || self.sittingOnId) return null;
  const friend = friendBefore(feet, self.angle, bearers.company(), selfId);
  const gift = friend && hands.giftFor(friend[0], handsWorld);
  if (!gift) return null;
  const [id, { x, y, z }] = friend;
  const press = () => {
    body.tellWhereIAm();
    hands.give(gift, id, handsWorld);
  };
  return { label: { at: [x, y + OVERHEAD, z], keys: [["E", `Give it to ${avatarStore.get(id)!.name}`]] }, press };
};
