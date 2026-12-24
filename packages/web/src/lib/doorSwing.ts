import { type Stance, toLocalSpot } from "./world/plan.ts";

export interface SwingDoor {
  readonly maxOpenRad: number;
  currentAngle: number;
  holdOpenSec: number;
  lastSwingDir: 1 | -1;
}

export interface DoorActorProximity {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly vx: number;
  readonly vz: number;
}

const REACH = { still: 1.1, moving: 3.4 } as const;
const PASSAGE = 0.85;
const SAME_LEVEL = 1.5;
const HOLD_OPEN_SECONDS = 0.28;
const NEARLY_CLOSED = 0.18;
const OPENING_RATE = 9.5;
const CLOSING_RATE = 3.8;

export function pushedBy(doorway: Stance, actors: readonly DoorActorProximity[]): 1 | -1 | null {
  for (const { x, y, z, vx, vz } of actors) {
    if (Math.abs(y - doorway.y) > SAME_LEVEL) continue;
    if (Math.abs(x - doorway.x) + Math.abs(z - doorway.z) > (REACH.moving + PASSAGE) * 2) continue;
    const { across, out } = toLocalSpot(doorway, x, z);
    const side = out > 0 ? -1 : 1;
    if (Math.hypot(across, out) < REACH.still) return side;
    const heading = toLocalSpot({ ...doorway, x: 0, z: 0 }, vx, vz);
    const isApproaching = heading.out * out < 0 && Math.abs(out) < REACH.moving;
    if (isApproaching && Math.abs(across - (heading.across * out) / heading.out) < PASSAGE) return side;
  }
  return null;
}

export function swingDoor(door: SwingDoor, pushedTo: 1 | -1 | null, dt: number): boolean {
  if (pushedTo !== null) {
    if (Math.abs(door.currentAngle) <= NEARLY_CLOSED) door.lastSwingDir = pushedTo;
    door.holdOpenSec = HOLD_OPEN_SECONDS;
  } else if (door.holdOpenSec > 0) {
    door.holdOpenSec = Math.max(0, door.holdOpenSec - dt);
  }
  const target = door.holdOpenSec > 0 ? door.lastSwingDir * door.maxOpenRad : 0;
  const rate = Math.abs(target) > Math.abs(door.currentAngle) ? OPENING_RATE : CLOSING_RATE;
  const before = door.currentAngle;
  const next = before + (target - before) * (1 - Math.exp(-rate * dt));
  door.currentAngle = Math.abs(target - next) < 0.0015 ? target : next;
  return Math.abs(door.currentAngle - before) >= 1e-5;
}
