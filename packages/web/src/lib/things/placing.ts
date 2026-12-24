import type { Collider, ThingSpot } from "@t3-office/protocol";
import type { Stance } from "./spots.ts";
import { collideThing, overlap, restOn } from "./spots.ts";
import type { ThingRest, ThingSpec } from "./thing.ts";

const FURTHEST = 2.2;
const STEP = 0.2;
const DIRECTIONS = 12;
const STEEPEST = 0.22;
const EVEN = 0.03;
const TURNS = [0, 0.5, -0.5, Math.PI / 2] as const;

export interface PlacingWorld {
  readonly colliders: readonly Collider[];
  groundAt(x: number, z: number): number;
}

function standAt({ halfLength }: ThingSpec, x: number, z: number, yaw: number, { groundAt }: PlacingWorld): Stance | null {
  const reach = halfLength * 0.6;
  const [dx, dz] = [Math.sin(yaw) * reach, Math.cos(yaw) * reach];
  const [front, rear, middle] = [groundAt(x + dx, z + dz), groundAt(x - dx, z - dz), groundAt(x, z)];
  if (Math.abs(front - rear) > STEEPEST || middle - (front + rear) / 2 > EVEN) return null;
  return { x, y: (front + rear) / 2, z, yaw, pitch: Math.atan2(rear - front, reach * 2) };
}

export function findSpot(spec: ThingSpec, rest: ThingRest, wish: { readonly x: number; readonly z: number; readonly yaw: number }, world: PlacingWorld): ThingSpot | null {
  for (let away = 0; away <= FURTHEST; away += STEP) {
    for (let k = 0; k < (away === 0 ? 1 : DIRECTIONS); k += 1) {
      const angle = wish.yaw + (k / DIRECTIONS) * Math.PI * 2;
      for (const turned of TURNS) {
        const stance = standAt(spec, wish.x + Math.sin(angle) * away, wish.z + Math.cos(angle) * away, wish.yaw + turned, world);
        if (!stance) continue;
        const spot = restOn(rest, stance);
        const own = collideThing(spec.model, spot);
        if (!world.colliders.some((other) => own.some((part) => other.top > Math.max(0, stance.y) + EVEN && overlap(part, other)))) return spot;
      }
    }
  }
  return null;
}
