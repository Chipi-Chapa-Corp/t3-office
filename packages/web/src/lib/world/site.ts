import { DECK, RAILING } from "../venues/mall/mallPlan.ts";
import { GALLERY } from "../venues/market_hall/marketPlan.ts";
import { ROOF } from "./houses/large/departmentPlan.ts";
import { EAVES } from "./houses/large/townHallPlan.ts";
import { Masonry, type Opening } from "./masonry.ts";
import { type Heading, Stance } from "./stance.ts";
import { type AccentKind, type Building, type LandmarkKind, type Placement } from "./plan.ts";
import { type Glazing, GLAZING, NIGHT_OWLS } from "./windows.ts";
import { seeded } from "./random.ts";

export const DOOR_ZONE = 3.1;
export const STOREY = 2.75;
export const TRIM = 0xe6dccb;
const SAME_WALL = 1.6;
const EDGE_ON = 0.2;
const GOLDEN = (Math.sqrt(5) - 1) / 2;
export const JOINERY = [0x2f3f5c, 0x3d5a4c, 0x743c38, 0x3a3d45, 0xa8743a, 0x54708a, 0x2f5a5e, 0x6a4058] as const;

export function joineryOf({ kind, seed }: Building): number {
  return kind === "cinema" ? JOINERY[2] : JOINERY[Math.floor(seeded(seed)() * JOINERY.length)]!;
}

const LANDMARK_HEIGHTS: Readonly<Record<LandmarkKind | AccentKind, number>> = { gate: 18, church: 14.2, water_tower: 22.4, skybridge: 8.3, barn: 6, cathedral: 36, minster: 36, belfry: 32, opera: 27, brewery: 28 };

function isLandmark(kind: Building["kind"]): kind is LandmarkKind | AccentKind {
  return kind in LANDMARK_HEIGHTS;
}

export function heightOf({ kind, floors, roof }: Building): number {
  if (isLandmark(kind)) return LANDMARK_HEIGHTS[kind];
  if (kind === "mural") return 2.4;
  if (kind === "shopping_centre") return DECK + RAILING;
  if (kind === "market_hall") return GALLERY.height;
  if (kind === "town_hall") return EAVES;
  if (kind === "department_store") return ROOF;
  if (kind === "backdrop" || kind === "horizon") return floors * STOREY;
  if (kind === "civic" || kind === "cinema") return 8.4;
  return DOOR_ZONE + (floors - 1) * STOREY + (roof === "flat" ? 0.4 : 1.9);
}

export interface Span {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

export interface Pane extends Heading {
  readonly w: number;
  readonly h: number;
  readonly arch: number;
}

export interface Alcove extends Heading {
  readonly half: number;
  readonly out: number;
  readonly sill: number;
  readonly hole: number;
}

export interface Ledge extends Heading {
  readonly w: number;
  readonly out: number;
}

export class Site {
  readonly stance = new Stance();
  readonly stone = new Masonry(this.stance, 8192);
  readonly glass = new Masonry(this.stance);
  readonly shade = new Masonry(this.stance);
  outdoors: Placement[] = [];
  panes: Pane[] = [];
  alcoves: Alcove[] = [];
  balconies: Ledge[] = [];
  #rooms = 0;
  #room = NaN;
  #openings: (readonly [Heading, Heading])[] = [];
  trim: number = TRIM;

  clear(x: number, z: number): void {
    this.stance.settle(x, z);
    for (const part of [this.stone, this.glass, this.shade]) part.open();
    this.outdoors = [];
  }

  open({ x, z, rotY, seed }: Building, groundY: number): void {
    this.trim = TRIM;
    this.#rooms = seed;
    this.#room = NaN;
    this.#openings = [];
    this.panes = [];
    this.alcoves = [];
    this.balconies = [];
    this.stance.stand(x, groundY, z, rotY);
  }

  within(x: number, y: number, z: number, turn: number, draw: () => void, lean?: number): void {
    this.stance.within(x, y, z, turn, draw, lean);
  }

  hang(asset: string, x: number, y: number, z: number, scale: Placement["scale"] = 1, turn = 0): void {
    const spot = this.stance.at(x, y, z);
    this.outdoors.push({ asset, x: spot.x, y: spot.y, z: spot.z, rotY: spot.turn + turn, scale, isShadowless: true });
  }

  keepClear({ x, y, w, h }: Opening, z: number): void {
    this.#openings.push([this.stance.at(x - w / 2, y, z), this.stance.at(x + w / 2, y + h, z)]);
  }

  openingsHere(): readonly Span[] {
    const here = this.stance.at(0, 0, 0);
    const [cos, sin] = [Math.cos(here.turn), Math.sin(here.turn)];
    const along = ({ x, z }: Heading) => (x - here.x) * cos - (z - here.z) * sin;
    const out = ({ x, z }: Heading) => (x - here.x) * sin + (z - here.z) * cos;
    return this.#openings
      .filter(([low, high]) => Math.max(Math.abs(out(low)), Math.abs(out(high))) < SAME_WALL && Math.abs(along(high) - along(low)) > EDGE_ON)
      .map(([low, high]) => ({ x0: Math.min(along(low), along(high)), x1: Math.max(along(low), along(high)), y0: low.y - here.y, y1: high.y - here.y }));
  }

  glaze({ x, y, w, h, arch = 0 }: Opening, z: number, room: { readonly width: number; readonly sill: number; readonly seed: number }, glazing: Glazing, joinery: number): void {
    this.keepClear({ x, y, w, h }, z);
    this.panes.push({ ...this.stance.at(x, y, z), w, h, arch });
    if (room.seed !== this.#room) this.#rooms += 1;
    this.#room = room.seed;
    const isOwl = (this.#rooms * GOLDEN) % 1 < NIGHT_OWLS;
    this.stone.upright(x - w / 2, x + w / 2, y, y + h, z, {
      kind: "pane",
      color: joinery,
      plan: [room.width, GLAZING[glazing] + Math.min(0.099, arch / (w / 2) / 10), room.sill, isOwl ? 1 - NIGHT_OWLS * (1 - room.seed) : room.seed * (1 - NIGHT_OWLS)],
    });
  }
}
