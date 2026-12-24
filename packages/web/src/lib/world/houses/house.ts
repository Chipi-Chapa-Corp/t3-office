import type { Glazing } from "../facadeShader.ts";
import type { Finish, Opening } from "../masonry.ts";
import type { Building } from "../plan.ts";
import { DOOR_ZONE, type Site, STOREY } from "../site.ts";

export const REVEAL = 0.2;
export const TOWER = { reach: 1.95, inset: 0.8, apothem: 1.4 } as const;
const TOUCHING = 0.3;
const PASSAGE = 4.6;
const OVERLAP = 0.4;
const PARALLEL = 0.02;
const NEARBY = 32;

export type Side = -1 | 1;

export interface Flank {
  readonly gap: number;
  readonly height: number;
}

export interface Lot {
  readonly number: number;
  readonly left: Flank;
  readonly right: Flank;
}

export interface House {
  readonly b: Building;
  readonly lot: Lot;
  readonly turret: 0 | Side;
  readonly rnd: () => number;
  readonly finish: Finish;
  readonly top: number;
  readonly joinery: number;
  readonly shutter: number;
  readonly cloth: number;
  readonly sash: number;
  readonly glazing: Glazing;
  readonly character: number;
}

export interface Hole {
  readonly w: number;
  readonly h: number;
  readonly sill: number;
  readonly arch: number;
}

export interface Front {
  readonly w: number;
  readonly columns: number;
  readonly isStreet: boolean;
}

export interface Pane extends Opening {
  readonly column: number;
  readonly floor: number;
}

export type Dress = (site: Site, house: House, front: Front) => void;

export function eavesOf({ kind, floors }: Building): number {
  return kind === "cinema" || kind === "civic" ? 8.4 : DOOR_ZONE + (floors - 1) * STOREY;
}

export function isTouching({ gap }: Flank): boolean {
  return gap < TOUCHING;
}

export function isOpen({ gap }: Flank): boolean {
  return gap > PASSAGE;
}

function flankOf(b: Building, rows: readonly Building[], side: Side): Flank {
  const [cos, sin] = [Math.cos(b.rotY), Math.sin(b.rotY)];
  let flank: Flank = { gap: Infinity, height: 0 };
  for (const other of rows) {
    if (other === b || Math.abs(other.x - b.x) + Math.abs(other.z - b.z) > NEARBY) continue;
    const [turnCos, turnSin] = [Math.abs(Math.cos(other.rotY - b.rotY)), Math.abs(Math.sin(other.rotY - b.rotY))];
    const [dx, dz] = [other.x - (Math.sin(other.rotY) * other.d) / 2 - b.x, other.z - (Math.cos(other.rotY) * other.d) / 2 - b.z];
    const [along, away] = [dx * cos - dz * sin, dx * sin + dz * cos + b.d / 2];
    const between = along * side - b.w / 2 - (turnCos * other.w + turnSin * other.d) / 2;
    const overlap = (b.d + turnSin * other.w + turnCos * other.d) / 2 - Math.abs(away);
    if (overlap < OVERLAP || between < -TOUCHING) continue;
    const gap = turnSin < PARALLEL && overlap > b.d - OVERLAP ? between : Math.max(between, TOUCHING);
    if (gap < flank.gap) flank = { gap, height: eavesOf(other) };
  }
  return flank;
}

export function surveyLots(buildings: readonly Building[]): ReadonlyMap<Building, Lot> {
  const rows = buildings.filter(({ kind }) => kind === "shop" || kind === "cinema" || kind === "civic");
  return new Map(rows.map((b, i) => [b, { number: i * 2 + 1, left: flankOf(b, rows, -1), right: flankOf(b, rows, 1) }]));
}

export interface Reveal {
  readonly depth: number;
  readonly color: number;
}

type Shape = (floor: number, column: number) => Hole | null;

export function raiseStorey(site: Site, house: House, { w, columns }: Front, floor: number, reveal: Reveal, shape: Shape): readonly Pane[] {
  const bay = w / columns;
  const y = DOOR_ZONE + (floor - 1) * STOREY;
  const panes = Array.from({ length: columns }, (_, column): Pane | null => {
    const hole = shape(floor, column);
    return hole && { x: (column + 0.5) * bay - w / 2, y: y + hole.sill, w: hole.w, h: hole.h, arch: hole.arch, floor, column };
  }).filter((pane) => pane !== null);
  site.stone.pierced({ x0: -w / 2, x1: w / 2, y0: y, y1: y + STOREY }, panes, house.finish, reveal);
  return panes;
}

export function raiseStoreys(site: Site, house: House, front: Front, reveal: Reveal, shape: Shape, dress: (pane: Pane) => void): void {
  for (let floor = 1; floor < house.b.floors; floor += 1) raiseStorey(site, house, front, floor, reveal, shape).forEach(dress);
}

export function glazePane(site: Site, house: House, pane: Pane, width: number, depth = REVEAL): void {
  site.glaze(pane, -depth, { width, sill: pane.y - DOOR_ZONE - (pane.floor - 1) * STOREY, seed: house.rnd() }, house.glazing, house.sash);
}
