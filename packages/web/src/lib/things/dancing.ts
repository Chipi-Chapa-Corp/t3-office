import * as THREE from "three";
import { turnAbout } from "../bodySway3d.ts";
import type { BearerBody } from "./bearerBody.ts";
import type { Beat } from "./effects/boomboxes.ts";
import { reachTo } from "./holding.ts";

const NOD = 0.24;
const BOUNCE = 0.024;
const ROCK = 0.06;
const JOINS_IN = 0.4;
const FISTS = { aside: 0.24, up: 1.12, ahead: 0.3, pump: 0.13 } as const;

const fist = new THREE.Vector3();

export function dance({ gait: { root, bodyPivot, neck, head }, arms }: BearerBody, yaw: number, { beat, closeness }: Beat, hasFreeHands: boolean): void {
  const keen = Math.min(1, closeness * 2);
  const dip = Math.cos(beat * Math.PI * 2) * 0.5 + 0.5;
  const side = Math.sin(beat * Math.PI);
  turnAbout(neck, head.position.y, NOD * dip * keen, 0, ROCK * side * keen);
  bodyPivot.position.y += BOUNCE * (1 - dip) * keen;
  if (!hasFreeHands || closeness < JOINS_IN) return;
  const share = Math.min(1, (closeness - JOINS_IN) * 4);
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  ([-1, 1] as const).forEach((hand, i) => {
    const aside = hand * FISTS.aside + side * 0.05;
    fist.set(root.position.x + aside * cos + FISTS.ahead * sin, root.position.y + FISTS.up + hand * side * FISTS.pump, root.position.z - aside * sin + FISTS.ahead * cos);
    reachTo(arms[i]!, fist, share, hand);
  });
}
