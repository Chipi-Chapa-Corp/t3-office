import * as THREE from "three";
import type { ThingSpot } from "@t3-office/protocol";
import type { LeaningWorld, Search } from "./leaning.ts";
import { PHOTO } from "./kinds/photo.ts";
import type { Wish } from "./placing.ts";
import { CELL, MIDDLE, type Relief } from "./surface.ts";

const REACH = 1.6;
const LOWEST = 0.5;
const LEVELS = { eye: 1.55, partition: 0.95 } as const;
const HIGH = 1.5;
const BESIDE = 8;
const EVEN = 0.006;
const GAP = 0.016;
const SHIFTS = { across: 10, up: 5, step: 0.075 } as const;
const [HALF_WIDTH, HALF_HEIGHT] = [PHOTO.width / 2, PHOTO.height / 2].map((half) => Math.ceil(half / CELL)) as [number, number];
const CROOKED = 0.05;

const SLOTS = Array.from({ length: (SHIFTS.across * 2 + 1) * (SHIFTS.up * 2 + 1) }, (_, i) => ({
  across: ((i % (SHIFTS.across * 2 + 1)) - SHIFTS.across) * SHIFTS.step,
  up: (Math.floor(i / (SHIFTS.across * 2 + 1)) - SHIFTS.up) * SHIFTS.step,
})).sort((a, b) => Math.hypot(a.across, a.up) - Math.hypot(b.across, b.up));

const facing = (yaw: number) => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));

function depthOf(relief: Relief, column: number, row: number): number | null {
  let [near, far] = [Infinity, -Infinity];
  for (let i = -HALF_WIDTH; i <= HALF_WIDTH; i += 1) {
    for (let j = -HALF_HEIGHT; j <= HALF_HEIGHT; j += 1) {
      const depth = relief.ahead(column + i, row + j);
      near = Math.min(near, depth);
      far = Math.max(far, depth);
    }
    if (far - near > EVEN) return null;
  }
  return Number.isFinite(far) ? near : null;
}

export function* seekPin({ x, z, yaw }: Wish, pinned: readonly ThingSpot[], { groundAt, surfaceIn }: LeaningWorld): Search {
  const from = new THREE.Vector3(x, groundAt(x, z) + LOWEST, z);
  const surface = surfaceIn(new THREE.Box3().setFromCenterAndSize(from.clone().setY(from.y + HIGH / 2), new THREE.Vector3(REACH * 2, HIGH, REACH * 2)));
  yield null;
  yield* surface.cut();
  const look = (toward: THREE.Vector3) => surface.facing({ toward, from, front: x * toward.x + z * toward.z, furthest: x * toward.x + z * toward.z + REACH });
  const ahead = yield* look(facing(yaw));
  for (const level of Object.values(LEVELS)) {
    const row = Math.round((level - LOWEST) / CELL);
    const slope = (ahead.ahead(MIDDLE + BESIDE, row) - ahead.ahead(MIDDLE - BESIDE, row)) / (2 * BESIDE * CELL);
    if (!Number.isFinite(slope)) continue;
    yield null;
    const square = yaw - Math.atan(slope);
    const toward = facing(square);
    const wall = yield* look(toward);
    const away = x * toward.x + z * toward.z;
    for (const { across, up } of SLOTS) {
      const depth = depthOf(wall, MIDDLE + Math.round(across / CELL), row + Math.round(up / CELL));
      if (depth === null) continue;
      const at = from.clone().addScaledVector(toward, depth - away - PHOTO.thickness).add(new THREE.Vector3(toward.z * across, level - LOWEST + up, -toward.x * across));
      const isTaken = pinned.some(({ at: [px, py, pz] }) => Math.abs(py - at.y) < PHOTO.height + GAP && Math.hypot(px - at.x, pz - at.z) < PHOTO.width + GAP);
      if (isTaken) continue;
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, square + Math.PI, Math.sin(at.x * 7 + at.y * 11 + at.z * 5) * CROOKED, "YXZ"));
      return { at: [at.x, at.y, at.z], turn: [turn.x, turn.y, turn.z, turn.w] };
    }
  }
  return null;
}
