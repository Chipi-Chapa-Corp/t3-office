import { FLIGHT_STEP_MS, type ThingSpot } from "@t3-office/protocol";
import * as THREE from "three";
import { GRAVITY, type Launch, spotOf } from "./flight.ts";
import type { Aim, GoalKind } from "./goals.ts";

const STEP = FLIGHT_STEP_MS / 1000;
const RISES = { least: 0.3, perMetre: 0.12 };
const FLIPS_PER_SECOND: Readonly<Record<GoalKind, number>> = { bin: 1.4, pool: 4 };
const DROP = { steps: 4, depth: 0.5 } as const;

const across = new THREE.Vector3();
const flip = new THREE.Quaternion();
const FLAT = new THREE.Quaternion();

export function arcTo(from: THREE.Vector3, to: THREE.Vector3, { least, perMetre } = RISES): { readonly velocity: THREE.Vector3; readonly seconds: number } {
  const apex = Math.max(from.y, to.y) + least + Math.hypot(to.x - from.x, to.z - from.z) * perMetre;
  const rise = Math.sqrt(2 * GRAVITY * (apex - from.y));
  const seconds = rise / GRAVITY + Math.sqrt((2 * (apex - to.y)) / GRAVITY);
  return { velocity: new THREE.Vector3((to.x - from.x) / seconds, rise, (to.z - from.z) / seconds), seconds };
}

export function lob({ at: from, turn }: Pick<Launch, "at" | "turn">, { at: to, goal: { kind } }: Aim): ThingSpot[] {
  const { velocity, seconds } = arcTo(from, to);
  const steps = Math.ceil(seconds / STEP);
  const flips = Math.max(1, Math.round(seconds * FLIPS_PER_SECOND[kind]));
  across.set(velocity.z, 0, -velocity.x).normalize();
  const path = Array.from({ length: steps + 1 }, (_, i) => {
    const time = (i / steps) * seconds;
    const at = from.clone().addScaledVector(velocity, time);
    at.y -= (GRAVITY / 2) * time ** 2;
    const lying = turn.clone().slerp(FLAT, i / steps);
    return spotOf(at, lying.premultiply(flip.setFromAxisAngle(across, (i / steps) * flips * Math.PI * 2)));
  });
  if (kind === "pool") return path;
  const last = path.at(-1)!;
  const sunk = Array.from({ length: DROP.steps }, (_, i): ThingSpot => ({ ...last, at: [last.at[0], last.at[1] - ((i + 1) / DROP.steps) * DROP.depth, last.at[2]] }));
  return [...path, ...sunk];
}
