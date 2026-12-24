import * as THREE from "three";
import type { Lamp } from "../render/lampVolume.ts";
import { type Placement, type Room, type Stance, toWorldSpot } from "./plan.ts";

const STEPS = 24;
const DAYLIGHT = { color: 0xe4eefb, strength: 5, reach: 10, decay: 0.8, height: 1.45, inwards: 0.15 } as const;
const BOUNCE = { reach: 3.2, decay: 0.35, strength: 0.7 } as const;
const HUNG = {
  lamp_dome: { drop: 0.72, color: 0xffcf8e, strength: 5, cast: "shaded" },
  lamp_globe: { drop: 0.63, color: 0xffdcae, strength: 1.5, cast: "bare" },
  lamp_neon: { drop: 0.24, color: 0xd9a6e0, strength: 1.8, cast: "bare" },
  chandelier: { drop: 0.6, color: 0xffd092, strength: 3, cast: "bare" },
} as const satisfies Readonly<Record<string, Pick<Lamp, "color" | "strength" | "cast"> & { readonly drop: number }>>;
const BULB = { reach: 6, decay: 1.5 } as const;
const PLAIN = { height: 2.2, reach: 9, color: 0xffd296, strength: 3 } as const;
const PLASTER = new THREE.Color(0xfff0dc);
const tint = new THREE.Color();
const BRICK: RoomTones = { wall: 0x9a6a50, floor: 0x7d6a58 };
const DUSKY = 0.46;
const FROM_WALLS = 2.8;

export type Walls = Stance & Pick<Room, "halfWidth" | "back" | "height">;

export interface RoomTones {
  readonly wall: number;
  readonly floor: number;
}

export function behindWalls(room: Walls): Pick<Lamp, "decay" | "room"> {
  const { rotY, halfWidth, back, height, y } = room;
  return { decay: 1.3, room: { ...toWorldSpot(room, 0, back / 2), rotY, halfWidth, halfDepth: -back / 2, floor: y, ceiling: y + height } };
}

const isHung = (asset: string): asset is keyof typeof HUNG => asset in HUNG;

export function hungIn(room: Walls, placements: readonly Placement[]): Lamp[] {
  const walls = behindWalls(room);
  return placements.flatMap(({ asset, x, y, z }) => {
    if (!isHung(asset)) return [];
    const { drop, ...light } = HUNG[asset];
    return [{ ...walls, ...BULB, ...light, x, y: y - drop, z }];
  });
}

export function lampsIn(room: Walls): Lamp[] {
  const { height, ...lamp } = PLAIN;
  const lamps = [0.3, 0.75].map((share): Lamp => ({ ...lamp, ...behindWalls(room), ...toWorldSpot(room, 0, room.back * share), y: room.y + height }));
  return [...lamps, ...new RoomAir(room, BRICK).lightAt(0)];
}

export class RoomAir {
  readonly #shineAt: (day: number) => readonly Lamp[];
  #day = -1;
  #light: readonly Lamp[] = [];

  constructor(room: Walls, { wall, floor }: RoomTones, throughWindows: number = DAYLIGHT.strength) {
    const walls = behindWalls(room);
    const middle = { ...walls, ...toWorldSpot(room, 0, room.back / 2), y: room.y + room.height / 2, reach: Math.hypot(room.halfWidth, room.back / 2) + 1 };
    const window = { ...walls, ...toWorldSpot(room, 0, -DAYLIGHT.inwards), y: room.y + DAYLIGHT.height, color: DAYLIGHT.color, reach: DAYLIGHT.reach, decay: DAYLIGHT.decay };
    const plaster = tint.setHex(wall).lerp(PLASTER, 0.45).getHex();
    this.#shineAt = (day) => {
      const light = DUSKY + (1 - DUSKY) * day;
      return [
        { ...middle, color: plaster, strength: FROM_WALLS * light, cast: "room" },
        { ...middle, color: floor, decay: BOUNCE.decay, strength: BOUNCE.strength * light, cast: "floor" },
        { ...window, strength: throughWindows * day, cast: "window" },
      ];
    };
  }

  lightAt(daylight: number): readonly Lamp[] {
    const day = Math.ceil(daylight * STEPS) / STEPS;
    if (day !== this.#day) {
      this.#day = day;
      this.#light = this.#shineAt(day);
    }
    return this.#light;
  }
}

export const dimmed = (lamps: readonly Lamp[], share: number): Lamp[] => lamps.map((lamp) => ({ ...lamp, strength: lamp.strength * share }));
