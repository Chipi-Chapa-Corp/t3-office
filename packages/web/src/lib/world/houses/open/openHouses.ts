import type { DoorActorProximity } from "../../../doorSwing.ts";
import type { Lamp } from "../../../render/lampVolume.ts";
import { type FloorPlan, STEP } from "../../floors.ts";
import { BLOCK_Y } from "../../levels.ts";
import { boundsOf, type Building, type Footing, inQuad, type Quad, type Room, type Stance, toLocalSpot, toWorldSpot } from "../../plan.ts";
import { SHOP } from "../../shopPlan.ts";
import { behindWalls, RoomAir } from "../../roomLight.ts";
import { joineryOf } from "../../site.ts";
import { floorHouse } from "../houseFloors.ts";
import { type Doorway, type Flat, type HousePlan, PARTITION, THICK } from "../housePlan.ts";
import { REVEAL } from "../house.ts";
import { BACK_REVEAL } from "../yard.ts";
import { HOUSES, type Tenants } from "./addresses.ts";
import { HouseDoor } from "./houseDoor.ts";

const HALFWAY_UP = 1.3;
const DOORSTEP = 0.1;
const TONES = { wall: 0xe8dcc6, floor: 0xa8835c } as const;
const LAMP = { under: 0.35, reach: 5.5, color: 0xffd9a0, strength: 2.6 } as const;

export class OpenHouse {
  readonly floors: FloorPlan;
  readonly entrance: HouseDoor;
  readonly flatDoors: readonly HouseDoor[];
  readonly rooms: readonly Room[];
  readonly #stairs: readonly Room[];
  readonly #walls: ReturnType<typeof behindWalls>;
  readonly #air: readonly RoomAir[];
  readonly #cover: Quad;

  constructor(
    readonly building: Building,
    readonly plan: HousePlan,
    readonly tenants: Tenants,
  ) {
    const { x, z, rotY, w, d } = building;
    const [halfWidth, back] = [w / 2 - THICK.party, THICK.street - d];
    this.rooms = plan.storeys.map(({ y, height }) => ({ x, y: BLOCK_Y + y, z, rotY, building, halfWidth, back, height, canopy: SHOP.canopy }));
    const [ground, top] = [this.rooms[0]!, this.rooms.at(-1)!];
    this.#walls = behindWalls({ ...ground, height: top.y + top.height - ground.y });
    this.#air = this.rooms.map((room) => new RoomAir(room, TONES, 0));
    const { x0, x1, z1 } = plan.stair;
    this.#stairs = this.rooms.map((room, storey) => {
      const front = storey === 0 ? 0 : z1 + PARTITION - SHOP.front;
      return { ...room, ...toWorldSpot(building, (x0 + x1) / 2, front), halfWidth: (x1 - x0) / 2, back: back - front, canopy: storey === 0 ? SHOP.canopy : 0 };
    });
    const isFromYard = plan.stair.from === "yard";
    this.#cover = boundsOf(building, [-halfWidth, halfWidth], [isFromYard ? -d : back, 0]);
    this.floors = floorHouse(building, plan);
    const { entry } = plan.stair;
    const color = joineryOf(building);
    this.entrance = new HouseDoor({ doorway: this.#hang({ ...entry, z: isFromYard ? BACK_REVEAL - d : -REVEAL }, entry.storey), w: entry.w, color, opens: "in" });
    this.flatDoors = plan.flats.map(({ door }) => new HouseDoor({ doorway: this.#hang(door, door.storey), w: door.w, color, opens: "out" }));
  }

  storeyAt(x: number, z: number, y: number): number | null {
    if (!inQuad(this.#cover, x, z, DOORSTEP)) return null;
    const { entry, from, lowest } = this.plan.stair;
    const { across, out } = toLocalSpot(this.building, x, z);
    const { halfWidth, back, y: ground, height } = this.rooms[entry.storey]!;
    const outside = from === "yard" ? -this.building.d - out : out;
    const isInDoorway = outside < DOORSTEP && Math.abs(across - entry.x) < entry.w / 2 && y < ground + height;
    if (!isInDoorway && (Math.abs(across) > halfWidth || out < back || out > -THICK.street)) return null;
    const storey = this.rooms.findLastIndex((room) => y > room.y - HALFWAY_UP);
    return storey < lowest || y < BLOCK_Y - STEP ? null : storey;
  }

  roomAt(x: number, z: number, storey: number): Room {
    const { x0, x1, z1 } = this.plan.stair;
    const { across, out } = toLocalSpot(this.building, x, z);
    const isOnStairs = across > x0 - PARTITION / 2 && across < x1 + PARTITION / 2 && (storey === 0 || out < z1);
    return (isOnStairs ? this.#stairs : this.rooms)[storey]!;
  }

  get cover(): Quad {
    return this.#cover;
  }

  lampsOn(storey: number, daylight: number): Lamp[] {
    const { stair, storeys } = this.plan;
    const { y, height } = storeys[storey]!;
    const { under, ...lamp } = LAMP;
    const lamps = stair.halls.filter((hall) => hall.storey === storey).map(({ x0, x1, z0, z1 }) => ({ ...lamp, ...this.#walls, ...toWorldSpot(this.building, (x0 + x1) / 2, (z0 + z1) / 2), y: BLOCK_Y + y + height - under }));
    return [...lamps, ...this.#air.flatMap((air) => air.lightAt(daylight))];
  }

  stepDoors(actors: readonly DoorActorProximity[], isLocked: (flat: Flat) => boolean, dt: number): void {
    this.entrance.step(actors, dt);
    this.plan.flats.forEach((flat, i) => {
      if (this.tenants[flat.id]) this.flatDoors[i]!.step(isLocked(flat) ? [] : actors, dt);
    });
  }

  #hang({ x, z, turn }: Pick<Doorway, "x" | "z" | "turn">, storey: number): Stance {
    const { building } = this;
    return { ...toWorldSpot(building, x, z), y: BLOCK_Y + this.plan.storeys[storey]!.y, rotY: building.rotY + turn };
  }
}

export class OpenHouses {
  constructor(readonly list: readonly OpenHouse[]) {}

  static among(buildings: readonly Building[]): OpenHouses {
    return new OpenHouses(buildings.flatMap((building) => (building.address ? [new OpenHouse(building, HOUSES[building.address].plan, HOUSES[building.address].tenants)] : [])));
  }

  planFloors(): FloorPlan[] {
    return this.list.map(({ floors }) => floors);
  }

  roomAt(x: number, z: number, y: number): Room | null {
    return this.#at(x, z, y, (house, storey) => house.roomAt(x, z, storey));
  }

  coverAt(x: number, z: number, y: number): Quad | null {
    return this.#at(x, z, y, ({ cover }) => cover);
  }

  lampsNear(x: number, z: number, y: number, daylight: number): readonly Lamp[] {
    return this.#at(x, z, y, (house, storey) => house.lampsOn(storey, daylight)) ?? [];
  }

  follow(before: OpenHouses, { x, y, z }: Pick<Stance, "x" | "y" | "z">): Pick<Footing, "x" | "z"> | null {
    const left = before.list.find((house) => house.storeyAt(x, z, y) !== null)?.building;
    const now = left && this.list.find(({ building }) => building.address === left.address)?.building;
    if (!now) return null;
    const { across, out } = toLocalSpot(left, x, z);
    return toWorldSpot(now, across, out);
  }

  stepDoors(actors: readonly DoorActorProximity[], isLocked: (flat: Flat) => boolean, dt: number): void {
    for (const house of this.list) house.stepDoors(actors, isLocked, dt);
  }

  #at<T>(x: number, z: number, y: number, read: (house: OpenHouse, storey: number) => T): T | null {
    for (const house of this.list) {
      const storey = house.storeyAt(x, z, y);
      if (storey !== null) return read(house, storey);
    }
    return null;
  }
}
