import { Masonry, type Opening } from "./masonry.ts";
import type { Building, Placement } from "./plan.ts";
import { type Glazing, GLAZING } from "./facadeShader.ts";

export const DOOR_ZONE = 3.1;
export const STOREY = 2.75;
export const TRIM = 0xe6dccb;
export const SHOP_ROOM = { depth: 3.7, height: 2.86, wall: 0.16, floor: 0.05 } as const;

export function heightOf({ kind, floors, roof }: Building): number {
  if (kind === "mural") return 2.4;
  if (kind === "tower" || kind === "far") return (floors + 1) * STOREY;
  if (kind === "civic" || kind === "cinema") return 8.4;
  return DOOR_ZONE + (floors - 1) * STOREY + (roof === "flat" ? 0.4 : 1.9);
}

export class Site {
  readonly stone = new Masonry();
  readonly glass = new Masonry();
  readonly shade = new Masonry();
  indoors: Placement[] = [];
  outdoors: Placement[] = [];
  trim: number = TRIM;

  clear(x: number, z: number): void {
    for (const part of [this.stone, this.glass, this.shade]) part.clear(x, z);
    this.indoors = [];
    this.outdoors = [];
  }

  open({ x, z, rotY }: Building, groundY: number): void {
    this.trim = TRIM;
    for (const part of [this.stone, this.glass, this.shade]) part.stand(x, groundY, z, rotY);
  }

  within(x: number, y: number, z: number, turn: number, draw: () => void, lean?: number): void {
    const inGlass = () => this.glass.within(x, y, z, turn, draw, lean);
    const inShade = () => this.shade.within(x, y, z, turn, inGlass, lean);
    this.stone.within(x, y, z, turn, inShade, lean);
  }

  put(list: Placement[], asset: string, x: number, y: number, z: number, turn = 0, tint = 0xffffff, scale: Placement["scale"] = 1): void {
    const spot = this.stone.at(x, y, z);
    list.push({ asset, x: spot.x, y: spot.y, z: spot.z, rotY: spot.turn + turn, scale, tint, isShadowless: true });
  }

  glaze({ x, y, w, h, arch = 0 }: Opening, z: number, room: { readonly width: number; readonly sill: number; readonly seed: number }, glazing: Glazing, joinery: number): void {
    this.stone.upright(x - w / 2, x + w / 2, y, y + h, z, {
      kind: "pane",
      color: joinery,
      plan: [room.width, GLAZING[glazing] + Math.min(0.099, arch / (w / 2) / 10), room.sill, room.seed],
    });
  }
}
