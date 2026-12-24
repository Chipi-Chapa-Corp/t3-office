import { type Collider, WORLD_SCALE } from "@t3-office/protocol";

export interface Block {
  readonly x: number;
  readonly z: number;
  readonly halfW: number;
  readonly halfL: number;
  readonly round: number;
  readonly sin: number;
  readonly cos: number;
}

export interface MovingBlock extends Block {
  readonly vx: number;
  readonly vz: number;
}

export interface Bump {
  readonly atX: number;
  readonly atZ: number;
  readonly awayX: number;
  readonly awayZ: number;
  readonly depth: number;
}

const TOUCHING = 1e-6;
const CORNERS = [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const;

export function blockAt(x: number, z: number, yaw: number, halfW: number, halfL: number, round: number): Block {
  return { x, z, halfW: halfW - round, halfL: halfL - round, round, sin: Math.sin(yaw), cos: Math.cos(yaw) };
}

export function blockOf({ x, y, halfW, halfH, round, sin, cos }: Collider): Block {
  return { x: x * WORLD_SCALE, z: y * WORLD_SCALE, halfW: halfW * WORLD_SCALE, halfL: halfH * WORLD_SCALE, round: round * WORLD_SCALE, sin, cos };
}

export function cornersOf({ x, z, halfW, halfL, sin, cos }: Block): readonly (readonly [x: number, z: number])[] {
  return CORNERS.map(([side, ahead]) => [x + cos * halfW * side + sin * halfL * ahead, z - sin * halfW * side + cos * halfL * ahead]);
}

function pressOut(px: number, pz: number, { x, z, halfW, halfL, sin, cos }: Block, reach: number): Bump | null {
  const [dx, dz] = [px - x, pz - z];
  const side = dx * cos - dz * sin;
  const ahead = dx * sin + dz * cos;
  const aside = side - Math.max(-halfW, Math.min(halfW, side));
  const beyond = ahead - Math.max(-halfL, Math.min(halfL, ahead));
  const away = Math.hypot(aside, beyond);
  if (away >= reach) return null;
  const press = (nSide: number, nAhead: number, depth: number): Bump => ({ atX: px, atZ: pz, awayX: nSide * cos + nAhead * sin, awayZ: nAhead * cos - nSide * sin, depth });
  if (away > TOUCHING) return press(aside / away, beyond / away, reach - away);
  const [outSide, outAhead] = [halfW - Math.abs(side), halfL - Math.abs(ahead)];
  return outSide < outAhead ? press(side < 0 ? -1 : 1, 0, outSide + reach) : press(0, ahead < 0 ? -1 : 1, outAhead + reach);
}

export function isNear(a: Block, b: Block): boolean {
  const reach = a.halfW + a.halfL + a.round + b.halfW + b.halfL + b.round;
  return Math.abs(a.x - b.x) < reach && Math.abs(a.z - b.z) < reach;
}

export function findBumps(car: Block, other: Block): Bump[] {
  if (!isNear(car, other)) return [];
  const reach = car.round + other.round;
  const own = cornersOf(car).flatMap(([x, z]) => pressOut(x, z, other, reach) ?? []);
  const theirs = cornersOf(other).flatMap(([x, z]) => {
    const bump = pressOut(x, z, car, reach);
    return bump ? [{ ...bump, awayX: -bump.awayX, awayZ: -bump.awayZ }] : [];
  });
  return [...own, ...theirs];
}
