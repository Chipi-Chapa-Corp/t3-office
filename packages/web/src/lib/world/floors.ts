import { BODY_SLAB } from "@t3-office/protocol";
import { boundsOf, inQuad, type Quad, type Stance, toLocalSpot, toWorldSpot } from "./plan.ts";

export const GROUND_FLOOR = 0;
export const STEP = 0.25;
export const SAME_STOREY = 2.5;
const STRIDE = 0.12;
const FOOTPRINT = 0.3;
const SLOPE_UNDER_FOOT = 0.45;
const TOUCH = 0.001;
const BESIDE = 0.6;
const ARRIVED = 0.1;
const AROUND = [[-FOOTPRINT, 0], [FOOTPRINT, 0], [0, -FOOTPRINT], [0, FOOTPRINT]] as const;
const STILL = { across: 0, out: 0 } as const;

export type Corners = readonly [backLeft: number, backRight: number, frontLeft: number, frontRight: number];

export interface Drift {
  readonly across: number;
  readonly out: number;
}

export interface FloorPiece {
  readonly quad: Quad;
  readonly rise: Corners;
  readonly treads?: number;
  readonly lift?: (clock: number) => number;
  readonly drift?: (clock: number) => Drift;
}

export interface FloorPlan extends Stance {
  readonly pits: readonly Quad[];
  readonly pieces: readonly FloorPiece[];
}

export interface Foothold {
  readonly x: number;
  readonly z: number;
  readonly floor: number;
}

interface Surface {
  readonly floor: number;
  readonly y: number;
}

interface Site {
  readonly plan: FloorPlan;
  readonly cover: Quad;
}

export function flat(quad: Quad, rise: number): FloorPiece {
  return slope(quad, rise, rise);
}

export function slope(quad: Quad, back: number, front: number): FloorPiece {
  return { quad, rise: [back, back, front, front] };
}

function shareAlong(from: number, to: number, at: number, treads: number | undefined): number {
  const share = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return treads === undefined ? share : Math.min(treads - 1, Math.floor(share * treads)) / (treads - 1);
}

export function riseOn({ quad, rise, treads, lift }: FloorPiece, across: number, out: number, clock: number): number {
  const [backLeft, backRight, frontLeft, frontRight] = rise;
  const toRight = shareAlong(quad.x0, quad.x1, across, treads);
  const toFront = shareAlong(quad.z0, quad.z1, out, treads);
  const back = backLeft + (backRight - backLeft) * toRight;
  const front = frontLeft + (frontRight - frontLeft) * toRight;
  return back + (front - back) * toFront + (lift?.(clock) ?? 0);
}

function outlineOf(plan: FloorPlan): Quad {
  const quads = [...plan.pits, ...plan.pieces.map(({ quad }) => quad)];
  return boundsOf(
    plan,
    [Math.min(...quads.map(({ x0 }) => x0)), Math.max(...quads.map(({ x1 }) => x1))],
    [Math.min(...quads.map(({ z0 }) => z0)), Math.max(...quads.map(({ z1 }) => z1))],
  );
}

const siteOf = (plan: FloorPlan): Site => ({ plan, cover: outlineOf(plan) });

export class Floors {
  readonly #own: readonly Site[];
  #town: readonly Site[];
  #elsewhere: Site | null = null;

  constructor(
    plans: readonly FloorPlan[],
    readonly groundAt: (x: number, z: number) => number,
  ) {
    this.#own = plans.map(siteOf);
    this.#town = this.#own;
  }

  extend(plans: readonly FloorPlan[]): void {
    this.#town = [...this.#own, ...plans.map(siteOf)];
  }

  stand(plan: FloorPlan | null): void {
    if (this.#elsewhere?.plan !== (plan ?? undefined)) this.#elsewhere = plan && siteOf(plan);
  }

  get #sites(): readonly Site[] {
    return this.#elsewhere ? [this.#elsewhere] : this.#town;
  }

  riseOf({ x, z, floor }: Foothold, clock: number): number {
    const plan = this.#planOf(x, z, floor);
    return plan ? this.#riseIn(plan, floor, x, z, clock) : 0;
  }

  levelOf({ x, z, floor }: Foothold, clock: number, at: { readonly x: number; readonly z: number } = { x, z }): number {
    const plan = this.#planOf(x, z, floor);
    return plan ? plan.y + this.#riseIn(plan, floor, at.x, at.z, clock) : this.groundAt(at.x, at.z);
  }

  levelUnderway(at: { readonly x: number; readonly z: number }, to: Foothold, before: number, clock: number): number | null {
    if (!this.#sites.some(({ cover }) => inQuad(cover, at.x, at.z))) return null;
    const left = Math.hypot(to.x - at.x, to.z - at.z);
    if (left < ARRIVED) return this.levelOf(to, clock, at);
    const goal = this.levelOf(to, clock);
    const levels = this.#surfacesAt(at.x, at.z, clock).map(({ y }) => y).filter((y) => Math.abs(y - goal) <= left + STEP);
    const underFoot = levels.filter((y) => Math.abs(y - before) <= SLOPE_UNDER_FOOT);
    if (underFoot.length > 0) return Math.max(...underFoot);
    if (levels.length > 0) return levels.reduce((best, y) => (Math.abs(y - before) < Math.abs(best - before) ? y : best));
    return Math.min(goal + left, Math.max(goal - left, before));
  }

  driftOf({ x, z, floor }: Foothold, clock: number): { readonly x: number; readonly z: number } {
    const plan = this.#planOf(x, z, floor);
    const { across, out } = plan?.pieces[floor - 1]!.drift?.(clock) ?? STILL;
    return toWorldSpot({ x: 0, z: 0, rotY: plan?.rotY ?? 0 }, across, out);
  }

  under(x: number, y: number, z: number, clock: number): Surface {
    const below = this.#surfacesAt(x, z, clock).filter((surface) => surface.y <= y + STEP);
    return below.reduce((best, surface) => (surface.y > best.y ? surface : best), below[0] ?? { floor: GROUND_FLOOR, y: this.groundAt(x, z) });
  }

  walk(from: Foothold, to: { readonly x: number; readonly z: number }, clock: number): Foothold {
    const near = this.#sites.find(({ cover }) => inQuad(cover, from.x, from.z, FOOTPRINT) || inQuad(cover, to.x, to.z, FOOTPRINT));
    if (!near) return { x: to.x, z: to.z, floor: GROUND_FLOOR };
    const way = toLocalSpot({ x: 0, z: 0, rotY: near.plan.rotY }, to.x - from.x, to.z - from.z);
    const strides = Math.ceil(Math.hypot(way.across, way.out) / STRIDE);
    let at = this.#settle(from, clock);
    for (let i = 0; i < strides; i += 1) at = this.#stride(at, near.plan.rotY, way.across / strides, way.out / strides, clock);
    return at;
  }

  #settle(at: Foothold, clock: number): Foothold {
    if (this.#surfacesAt(at.x, at.z, clock).some(({ floor }) => floor === at.floor)) return at;
    return { ...at, floor: this.under(at.x, this.levelOf(at, clock), at.z, clock).floor };
  }

  #stride(at: Foothold, rotY: number, across: number, out: number, clock: number): Foothold {
    for (const [a, o] of [[across, out], [across, 0], [0, out]] as const) {
      const { x, z } = toWorldSpot({ ...at, rotY }, a, o);
      const next = this.#stepOnto(at, x, z, rotY, clock);
      if (next) return next;
    }
    return at;
  }

  #planOf(x: number, z: number, floor: number): FloorPlan | null {
    if (floor === GROUND_FLOOR) return null;
    const holds = (reach: number) => this.#sites.find(({ plan, cover }) => {
      const piece = plan.pieces[floor - 1];
      if (!piece || !inQuad(cover, x, z, reach * 2)) return false;
      const { across, out } = toLocalSpot(plan, x, z);
      return inQuad(piece.quad, across, out, reach);
    });
    return (holds(TOUCH) ?? holds(BESIDE))?.plan ?? null;
  }

  #riseIn(plan: FloorPlan, floor: number, x: number, z: number, clock: number): number {
    const { across, out } = toLocalSpot(plan, x, z);
    return riseOn(plan.pieces[floor - 1]!, across, out, clock);
  }

  #surfacesAt(x: number, z: number, clock: number): Surface[] {
    const surfaces: Surface[] = [];
    let isDug = false;
    for (const { plan, cover } of this.#sites) {
      if (!inQuad(cover, x, z, TOUCH)) continue;
      const { across, out } = toLocalSpot(plan, x, z);
      isDug ||= plan.pits.some((pit) => inQuad(pit, across, out));
      plan.pieces.forEach((piece, i) => {
        if (inQuad(piece.quad, across, out, TOUCH)) surfaces.push({ floor: i + 1, y: plan.y + riseOn(piece, across, out, clock) });
      });
    }
    if (!isDug) surfaces.push({ floor: GROUND_FLOOR, y: this.groundAt(x, z) });
    return surfaces;
  }

  #stepOnto(from: Foothold, x: number, z: number, rotY: number, clock: number): Foothold | null {
    const level = this.levelOf(from, clock);
    const reachable = this.#surfacesAt(x, z, clock).filter(({ floor, y }) => floor === from.floor || Math.abs(y - level) <= STEP);
    const [next] = reachable.toSorted((a, b) => b.y - a.y || b.floor - a.floor);
    if (!next) return null;
    return this.#discomfortAt(x, z, next.y, rotY, clock) <= this.#discomfortAt(from.x, from.z, level, rotY, clock) ? { x, z, floor: next.floor } : null;
  }

  #discomfortAt(x: number, z: number, level: number, rotY: number, clock: number): number {
    const isUnderSomething = this.#surfacesAt(x, z, clock).some(({ y }) => y > level + STEP && y < level + BODY_SLAB.to);
    const overhanging = AROUND.filter(([across, out]) => {
      const foot = toWorldSpot({ x, z, rotY }, across, out);
      return !this.#surfacesAt(foot.x, foot.z, clock).some(({ y }) => Math.abs(y - level) <= SLOPE_UNDER_FOOT);
    });
    return overhanging.length + (isUnderSomething ? 1 : 0);
  }
}
