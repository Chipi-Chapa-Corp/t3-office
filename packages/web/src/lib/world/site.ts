import { Masonry, type Opening } from "./masonry.ts";
import { type Building, type Placement, toWorldSpot } from "./plan.ts";
import { type Glazing, GLAZING } from "./facadeShader.ts";
import { seeded } from "./random.ts";

export const DOOR_ZONE = 3.1;
export const STOREY = 2.75;
export const TRIM = 0xe6dccb;
export const JOINERY = [0x2f3f5c, 0x3d5a4c, 0x743c38, 0x3a3d45, 0xa8743a, 0x54708a, 0x2f5a5e, 0x6a4058] as const;

export function joineryOf({ kind, seed }: Building): number {
  return kind === "cinema" ? JOINERY[2] : JOINERY[Math.floor(seeded(seed)() * JOINERY.length)]!;
}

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
  outdoors: Placement[] = [];
  #building: Building | null = null;
  #groundY = 0;

  clear(x: number, z: number): void {
    for (const part of [this.stone, this.glass, this.shade]) part.clear(x, z);
    this.outdoors = [];
  }

  open(building: Building, groundY: number): void {
    this.#building = building;
    this.#groundY = groundY;
    for (const part of [this.stone, this.glass, this.shade]) part.stand(building.x, groundY, building.z, building.rotY);
  }

  hang(asset: string, x: number, y: number, z: number, scale: Placement["scale"] = 1): void {
    const building = this.#building!;
    this.outdoors.push({ asset, ...toWorldSpot(building, x, z), y: this.#groundY + y, rotY: building.rotY, scale, isShadowless: true });
  }

  glaze({ x, y, w, h, arch = 0 }: Opening, z: number, room: { readonly width: number; readonly sill: number; readonly seed: number }, glazing: Glazing, joinery: number): void {
    this.stone.upright(x - w / 2, x + w / 2, y, y + h, z, {
      kind: "pane",
      color: joinery,
      plan: [room.width, GLAZING[glazing] + Math.min(0.099, arch / (w / 2) / 10), room.sill, room.seed],
    });
  }
}
