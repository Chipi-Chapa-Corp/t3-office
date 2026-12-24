import * as THREE from "three";
import type { Hold, Pose } from "./thing.ts";

const NEARBY = 1.15;
const SAME_FLOOR = 0.6;
const HALFWAY = 0.5;
const FURTHEST = { body: 0.24, view: 0.1 } as const;
const LEAN = { perMetre: 0.28, most: 0.24 } as const;
const ALONE = 0.01;

const turn = new THREE.Quaternion();
const tilt = new THREE.Quaternion();
const axis = new THREE.Vector3();
const angles = new THREE.Euler();

export function towardsGuest({ x, y, z }: THREE.Vector3, yaw: number, others: Iterable<THREE.Vector3>, into: THREE.Vector2): THREE.Vector2 {
  let nearest = NEARBY;
  into.set(0, 0);
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  for (const guest of others) {
    const [dx, dz] = [guest.x - x, guest.z - z];
    const away = Math.hypot(dx, dz);
    if (away >= nearest || Math.abs(guest.y - y) > SAME_FLOOR) continue;
    nearest = away;
    into.set(dx * cos - dz * sin, dx * sin + dz * cos);
  }
  return into;
}

function lend({ at: [x, y, z], turn: [pitch, heading, roll] }: Pose, towards: THREE.Vector2, furthest: number): Pose {
  const away = towards.length();
  const shift = Math.min(furthest, away * HALFWAY) / away;
  tilt.setFromAxisAngle(axis.set(towards.y / away, 0, -towards.x / away), Math.min(LEAN.most, away * LEAN.perMetre));
  angles.setFromQuaternion(tilt.multiply(turn.setFromEuler(angles.set(pitch, heading, roll, "YXZ"))));
  return { at: [x + towards.x * shift, y, z + towards.y * shift], turn: [angles.x, angles.y, angles.z] };
}

export function holdOver(hold: Hold, towards: THREE.Vector2): Hold {
  if (towards.length() < ALONE) return hold;
  return { ...hold, ...lend(hold, towards, FURTHEST.body), view: lend(hold.view, towards, FURTHEST.view) };
}
