import * as THREE from "three";
import { CANOPY } from "./kinds/umbrella.ts";
import type { Hold, Pose } from "./thing.ts";

const NEARBY = 1.15;
const SAME_FLOOR = 0.6;
const FURTHEST = { body: 0.26, view: 0.1 } as const;
const STEEPEST = 0.32;
const ALONE = 0.01;

const turn = new THREE.Quaternion();
const tilt = new THREE.Quaternion();
const axis = new THREE.Vector3();
const angles = new THREE.Euler();
const hand = new THREE.Vector3();
const grip = new THREE.Vector3();
const lean = new THREE.Vector2();

const turnOf = ([pitch, yaw, roll]: Pose["turn"]) => turn.setFromEuler(angles.set(pitch, yaw, roll, "YXZ"));

export function leanOver({ at, turn: held, hands }: Hold, { x, y, z }: THREE.Vector3, yaw: number, others: Iterable<THREE.Vector3>): THREE.Vector2 {
  hand.set(...hands[0]!.at).applyQuaternion(turnOf(held)).add(grip.set(...at));
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  let nearest = NEARBY;
  lean.set(0, 0);
  for (const guest of others) {
    const [dx, dz] = [guest.x - x, guest.z - z];
    const away = Math.hypot(dx, dz);
    if (away >= nearest || Math.abs(guest.y - y) > SAME_FLOOR) continue;
    nearest = away;
    lean.set((dx * cos - dz * sin) / 2 - hand.x, (dx * sin + dz * cos) / 2 - hand.z);
  }
  return lean;
}

function lend({ at, turn: held }: Pose, over: THREE.Vector2, furthest: number): Pose {
  const away = over.length();
  const shift = Math.min(furthest, away);
  const reach = CANOPY.apex - grip.z;
  tilt.setFromAxisAngle(axis.set(over.y / away, 0, -over.x / away), Math.min(STEEPEST, Math.asin(Math.min(1, (away - shift) / reach))));
  hand.copy(grip).applyQuaternion(turnOf(held));
  angles.setFromQuaternion(tilt.multiply(turn));
  const raised = axis.copy(grip).applyQuaternion(tilt);
  return {
    at: [at[0] + hand.x - raised.x + (over.x / away) * shift, at[1] + hand.y - raised.y, at[2] + hand.z - raised.z + (over.y / away) * shift],
    turn: [angles.x, angles.y, angles.z],
  };
}

export function holdOver(hold: Hold, over: THREE.Vector2): Hold {
  if (over.length() < ALONE) return hold;
  grip.set(...hold.hands[0]!.at);
  return { ...hold, ...lend(hold, over, FURTHEST.body), view: lend(hold.view, over, FURTHEST.view) };
}
