import type { ThingSpot } from "@t3-office/protocol";
import * as THREE from "three";
import { type Perch, perchOn } from "../world/perches.ts";
import { GROUND_Y } from "../world/cityPlan.ts";
import { POND } from "../world/parkLayout.ts";
import type { Placement } from "../world/plan.ts";

export type GoalKind = "bin" | "pool";

interface Mouth extends Perch {
  readonly kind: GoalKind;
  readonly radius: number;
}

export interface Goal {
  readonly kind: GoalKind;
  readonly at: THREE.Vector3;
  readonly radius: number;
}

export interface Aim {
  readonly goal: Goal;
  readonly at: THREE.Vector3;
  readonly isIn: boolean;
}

export const MOUTHS = {
  litter_bin: [{ kind: "bin", at: [0, 0.82, 0], radius: 0.19 }],
  compost_bin: [{ kind: "bin", at: [0, 0.72, 0], radius: 0.42 }],
  fountain: [{ kind: "pool", at: [0, 0.466, 0], radius: 1.5 }],
} satisfies Readonly<Record<string, readonly Mouth[]>>;
const ON_THE_WATER = 0.035;
const FROM_THE_SHORE = 0.7;
const FURTHEST = 9;
const FORGIVES = 0.42;
const TEMPTS = 1.3;
const LEVEL = 0.12;

export function goalsOn(placements: readonly Placement[], pond: { readonly x: number; readonly z: number } | null): Goal[] {
  const water: Goal[] = pond ? [{ kind: "pool", radius: POND.halfWidth * FROM_THE_SHORE, at: new THREE.Vector3(pond.x, GROUND_Y + ON_THE_WATER, pond.z) }] : [];
  const mouths = perchOn<Mouth>(MOUTHS, placements).map(({ perch: { kind, radius }, spot: { x, y, z } }) => ({ kind, radius, at: new THREE.Vector3(x, y, z) }));
  return [...mouths, ...water];
}

function aimAt(goal: Goal, from: THREE.Vector3, yaw: number): Aim | null {
  const [ahead, side] = [new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))];
  const to = goal.at.clone().sub(from);
  const [along, miss] = [to.dot(ahead), Math.abs(to.dot(side))];
  const isPool = goal.kind === "pool";
  const range = isPool && miss < goal.radius ? along - Math.sqrt(goal.radius ** 2 - miss ** 2) : along;
  if (range < 0 || range > FURTHEST || miss > (isPool ? goal.radius * 0.95 : TEMPTS)) return null;
  const isIn = isPool || miss < FORGIVES;
  const at = isIn && !isPool ? goal.at.clone() : from.clone().addScaledVector(ahead, range).setY(goal.at.y);
  return { goal, at, isIn };
}

export function findAim(goals: readonly Goal[], kind: GoalKind, from: THREE.Vector3, yaw: number): Aim | null {
  const aims = goals.filter((goal) => goal.kind === kind).flatMap((goal) => aimAt(goal, from, yaw) ?? []);
  return aims.sort((a, b) => a.at.distanceTo(from) - b.at.distanceTo(from))[0] ?? null;
}

export function goalAt(goals: readonly Goal[], { at: [x, y, z] }: ThingSpot): Goal | null {
  return goals.find(({ kind, at, radius }) => Math.hypot(x - at.x, z - at.z) < radius + 0.05 && (kind === "bin" ? y < at.y : Math.abs(y - at.y) < LEVEL)) ?? null;
}
