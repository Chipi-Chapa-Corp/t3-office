import * as THREE from "three";
import { type Vec, along, unit } from "../world/sculptor.ts";
import type { Grip, Pose } from "./thing.ts";

export function gripped(hand: Vec, turn: Vec, grip: Vec): Pose {
  const offset = new THREE.Vector3(...grip).applyEuler(new THREE.Euler(...turn, "YXZ"));
  return { at: [hand[0] - offset.x, hand[1] - offset.y, hand[2] - offset.z], turn };
}

const FINGER = 0.05;
const FINGERTIP = 0.008;
const FULL_TURN = 1.9;
const env = (globalThis as unknown as { process: { env: Record<string, string> } }).process.env;
const [GAP, CURL] = [Number(env.GAP ?? 0), Number(env.CURL ?? 1)];

function curlAround(radius: number): number {
  return Math.asin(THREE.MathUtils.clamp((FINGER ** 2 - 2 * FINGERTIP * radius) / (2 * radius * FINGER), 0, 1)) / FULL_TURN;
}

export function clasp(axis: Vec, radius: number, from: Vec, fingers: Vec | null = null): Grip {
  const out = unit(from);
  return { at: along(axis, out, radius + GAP), palm: [-out[0], -out[1], -out[2]], fingers, fold: curlAround(radius) * CURL };
}
