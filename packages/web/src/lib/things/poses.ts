import * as THREE from "three";
import type { Vec } from "../world/sculptor.ts";
import type { Pose } from "./thing.ts";

export function gripped(hand: Vec, turn: Vec, grip: Vec): Pose {
  const offset = new THREE.Vector3(...grip).applyEuler(new THREE.Euler(...turn, "YXZ"));
  return { at: [hand[0] - offset.x, hand[1] - offset.y, hand[2] - offset.z], turn };
}
