import { type Collider, type OfficeLayout, createCollider } from "@t3-office/protocol";
import { keepInWorld, moveCircleThroughOffice } from "./collisions.ts";
import { resolveSkateparkWallCollision } from "./skatepark3d.ts";

export const PLAYER_COLLISION_RADIUS = 9;
export const EDGE_MARGIN = 8;

const CHARACTER_RADIUS = 6;
const ELBOWS_OUT = 4;
const CHARACTER_HEIGHT = 1.9;

export interface MapPoint {
  readonly x: number;
  readonly y: number;
}

export function characterCollider({ x, y }: MapPoint, yaw: number): Collider {
  return createCollider(x, y, ELBOWS_OUT, 0, CHARACTER_HEIGHT, yaw, CHARACTER_RADIUS);
}

export function movePlayer(
  from: MapPoint,
  to: MapPoint,
  colliders: readonly Collider[],
  layout: OfficeLayout,
  elevation: number,
): { readonly x: number; readonly y: number; readonly hitWall: boolean } {
  const resolved = moveCircleThroughOffice(from, to, PLAYER_COLLISION_RADIUS, colliders, layout, elevation);
  const { x, y, hitWall } = resolveSkateparkWallCollision(from.x, from.y, resolved.x, resolved.y, elevation, layout);
  return { ...keepInWorld(x, y, layout, EDGE_MARGIN), hitWall };
}
