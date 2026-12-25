import * as THREE from "three";
import type { BearerBody } from "../things/bearerBody.ts";
import { mix } from "../world/sculptor.ts";
import { settleHips } from "./hips.ts";

const STANDS_FOR = 0.95;
const DROP = 0.64;
const LEAN = { least: 0.75, most: 1.25 } as const;
const GAP = { raised: 0.58, floor: 0.73 } as const;
const SHUFFLES_BACK = 0.11;

const lowOf = ({ y }: THREE.Vector3) => THREE.MathUtils.clamp(1 - y / STANDS_FOR, 0, 1);

export function stepTowards(position: THREE.Vector3, spot: THREE.Vector3, share: number): void {
  const [x, z] = [spot.x - position.x, spot.z - position.z];
  const away = Math.hypot(x, z);
  const step = (Math.max(-SHUFFLES_BACK, away - mix(GAP.raised, GAP.floor, lowOf(spot))) / away) * share;
  position.x += x * step;
  position.z += z * step;
}

export function crouchTo(body: BearerBody, spot: THREE.Vector3, share: number): void {
  const low = lowOf(spot);
  settleHips(body, { drop: DROP * low * share, twist: 0, lean: mix(LEAN.least, LEAN.most, low) * share, tucked: 0, lifts: [0, 0] });
}
