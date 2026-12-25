import { type Collider, createCollider, WORLD_SCALE } from "@t3-office/protocol";
import { Doorbell, EmptyFlat } from "../../venues/doorbell.ts";
import type { Premises } from "../../venues/premises.ts";
import { type Flat, PARTITION, THICK } from "../../world/houses/housePlan.ts";
import { HOUSES } from "../../world/houses/open/addresses.ts";
import { BLOCK_Y } from "../../world/levels.ts";
import { type Address, type Building, toWorldSpot } from "../../world/plan.ts";
import { isWithin, OUT } from "./outings.ts";

const ON_THE_FLOOR = 0.5;
const IN_THE_HOUSE = { open: 14, close: 24 } as const;

export function flatAt(address: Address, id: string): Flat {
  return HOUSES[address].plan.flats.find((flat) => flat.id === id)!;
}

function shutDoor(building: Building, { x, z, turn, w, h }: Flat["door"], floor: number): Collider {
  const spot = toWorldSpot(building, x, z);
  return { ...createCollider(spot.x / WORLD_SCALE, spot.z / WORLD_SCALE, w / 2 / WORLD_SCALE, PARTITION / 2 / WORLD_SCALE, floor + h, building.rotY + turn), bottom: floor };
}

export function flatsIn(buildings: readonly Building[]): Premises[] {
  return buildings.flatMap((building) => {
    if (!building.address) return [];
    const { plan, tenants } = HOUSES[building.address];
    return plan.flats.flatMap((flat) => {
      const name = tenants[flat.id];
      if (!name) return [];
      const { door, parts } = flat;
      const { y, height } = plan.storeys[door.storey]!;
      const stance = { x: building.x, y: BLOCK_Y + y, z: building.z, rotY: building.rotY };
      const room = { halfWidth: building.w / 2 - THICK.party, back: THICK.street - building.d, front: -THICK.street, height, deep: ON_THE_FLOOR, doorX: door.x, paint: 0, seed: building.seed, parts: parts.map(({ x0, x1, z0, z1 }) => ({ quad: { x0, x1, z0, z1 }, low: 0, high: height })) };
      return [{ key: flat, name, quarter: "flats", folder: name, stance, entry: stance, reach: IN_THE_HOUSE, room, doorways: [shutDoor(building, door, y)], knockAt: { x: door.x, z: door.z, isOut: (hour) => isWithin(hour, OUT[name]) } }];
    });
  });
}

export function emptyFlatsIn(buildings: readonly Building[]): EmptyFlat[] {
  return buildings.flatMap(({ address, x, z, rotY }) => {
    if (!address) return [];
    const { plan, tenants } = HOUSES[address];
    return plan.flats.filter(({ id }) => !tenants[id]).map(({ id, door }) => new EmptyFlat(new Doorbell(`${address}-${id}-door`, { x, y: BLOCK_Y + plan.storeys[door.storey]!.y, z, rotY }, { x: door.x, z: door.z, isOut: () => false })));
  });
}
