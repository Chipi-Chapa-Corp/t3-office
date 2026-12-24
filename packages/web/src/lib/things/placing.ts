import { BODY_SLAB, type Collider, distanceToCollider, type ThingSpot, WORLD_SCALE } from "@t3-office/protocol";
import type { Stance } from "./spots.ts";
import { collideThing, overlap, restOn } from "./spots.ts";
import type { ThingRest, ThingSpec } from "./thing.ts";

const FURTHEST = 2.2;
const STEP = 0.2;
const DIRECTIONS = 12;
const STEEPEST = 0.22;
const EVEN = 0.03;
const HIGHEST_SHELF = 1.35;
const ON_THE_EDGE = 0.5;
const TURNS = [0, 0.5, -0.5, Math.PI / 2] as const;

export interface PlacingWorld {
  readonly colliders: readonly Collider[];
  readonly rise: number;
  groundAt(x: number, z: number, below?: number): number;
}

export type Wish = Pick<Stance, "x" | "z" | "yaw">;

export function standAt({ halfLength }: ThingSpec, x: number, z: number, yaw: number, { groundAt }: PlacingWorld): Stance | null {
  const reach = halfLength * 0.6;
  const [dx, dz] = [Math.sin(yaw) * reach, Math.cos(yaw) * reach];
  const [front, rear, middle] = [groundAt(x + dx, z + dz), groundAt(x - dx, z - dz), groundAt(x, z)];
  if (Math.abs(front - rear) > STEEPEST || middle - (front + rear) / 2 > EVEN) return null;
  return { x, y: (front + rear) / 2, z, yaw, pitch: Math.atan2(rear - front, reach * 2) };
}

function standSolid(spec: ThingSpec, rest: ThingRest, { x, z, yaw }: Wish, world: PlacingWorld): ThingSpot | null {
  for (const turned of TURNS) {
    const stance = standAt(spec, x, z, yaw + turned, world);
    if (!stance) continue;
    const spot = restOn(rest, stance);
    const own = collideThing(spec.model, spot);
    if (!world.colliders.some((other) => own.some((part) => other.top > Math.max(world.rise, stance.y) + EVEN && other.bottom < stance.y + BODY_SLAB.to && overlap(part, other)))) return spot;
  }
  return null;
}

function laySmall(spec: ThingSpec, rest: ThingRest, { x, z, yaw }: Wish, world: PlacingWorld): ThingSpot | null {
  const stance = standAt(spec, x, z, yaw, world);
  if (!stance) return null;
  const near = world.colliders
    .filter(({ bottom }) => bottom < stance.y + BODY_SLAB.to)
    .map((collider) => ({ top: collider.top, gap: distanceToCollider(collider, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE }))
    .filter(({ gap }) => gap < spec.halfLength);
  const y = Math.max(stance.y, ...near.filter(({ top, gap }) => top <= world.rise + HIGHEST_SHELF && gap <= -spec.halfLength * ON_THE_EDGE).map(({ top }) => top));
  if (near.some(({ top }) => top > y + EVEN)) return null;
  return restOn(rest, y === stance.y ? stance : { ...stance, y, pitch: 0 });
}

export function findSpot(spec: ThingSpec, rest: ThingRest, wish: Wish, world: PlacingWorld): ThingSpot | null {
  const place = spec.isSolid ? standSolid : laySmall;
  for (let away = 0; away <= FURTHEST; away += STEP) {
    for (let k = 0; k < (away === 0 ? 1 : DIRECTIONS); k += 1) {
      const angle = wish.yaw + (k / DIRECTIONS) * Math.PI * 2;
      const spot = place(spec, rest, { ...wish, x: wish.x + Math.sin(angle) * away, z: wish.z + Math.cos(angle) * away }, world);
      if (spot) return spot;
    }
  }
  return null;
}
