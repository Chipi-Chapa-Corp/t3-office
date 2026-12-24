import { Masonry, type Opening } from "./masonry.ts";
import { Stance } from "./stance.ts";
import { type AccentKind, type Building, type LandmarkKind, type Placement } from "./plan.ts";
import { type Glazing, GLAZING, NIGHT_OWLS } from "./facadeShader.ts";
import { seeded } from "./random.ts";

export const DOOR_ZONE = 3.1;
export const STOREY = 2.75;
export const TRIM = 0xe6dccb;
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
  if (kind === "backdrop" || kind === "horizon") return floors * STOREY;
  if (kind === "civic" || kind === "cinema") return 8.4;
  return DOOR_ZONE + (floors - 1) * STOREY + (roof === "flat" ? 0.4 : 1.9);
}

export class Site {
  readonly stance = new Stance();
  readonly stone = new Masonry(this.stance, 8192);
  readonly glass = new Masonry(this.stance);
  readonly shade = new Masonry(this.stance);
  outdoors: Placement[] = [];
  #rooms = 0;
  #room = NaN;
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
    this.stance.stand(x, groundY, z, rotY);
  }

  within(x: number, y: number, z: number, turn: number, draw: () => void, lean?: number): void {
    this.stance.within(x, y, z, turn, draw, lean);
  }

  hang(asset: string, x: number, y: number, z: number, scale: Placement["scale"] = 1, turn = 0): void {
    const spot = this.stance.at(x, y, z);
    this.outdoors.push({ asset, x: spot.x, y: spot.y, z: spot.z, rotY: spot.turn + turn, scale, isShadowless: true });
  }

  glaze({ x, y, w, h, arch = 0 }: Opening, z: number, room: { readonly width: number; readonly sill: number; readonly seed: number }, glazing: Glazing, joinery: number): void {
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
