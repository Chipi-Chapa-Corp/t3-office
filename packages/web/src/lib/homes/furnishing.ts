import { type Placement, type Quad, toWorldSpot } from "../world/plan.ts";
import type { RoomLamp } from "../world/shopRooms.ts";
import { type Side, wallOf } from "./flat.ts";

export interface Setting {
  readonly out?: number;
  readonly up?: number;
  readonly turn?: number;
  readonly tint?: number;
  readonly scale?: Placement["scale"];
}

export class Furnishing {
  readonly placements: Placement[] = [];
  readonly lamps: RoomLamp[] = [];

  stand(asset: string, x: number, z: number, { up = 0, turn = 0, tint, scale = 1 }: Omit<Setting, "out"> = {}): void {
    this.placements.push({ asset, x, y: up, z, rotY: turn, scale, isShadowless: true, ...(tint === undefined ? {} : { tint }) });
  }

  against(room: Quad, side: Side, along: number, asset: string, { out = 0, turn = 0, ...setting }: Setting = {}): void {
    const wall = wallOf(room, side);
    const { x, z } = toWorldSpot(wall, along < 0 ? wall.length + along : along, out);
    this.stand(asset, x, z, { ...setting, turn: wall.rotY + turn });
  }

  light(x: number, y: number, z: number, color: number, strength: number, reach = 6): void {
    this.lamps.push({ x, y, z, color, strength, reach });
  }
}
