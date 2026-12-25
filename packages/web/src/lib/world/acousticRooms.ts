import { type AcousticRoom, type AcousticSpace, EARTH, type Passage, ROOM_ECHO, WINDOWS } from "../audio/acoustics.ts";
import { hatchOf } from "./cellar/cellarPlan.ts";
import { STEP } from "./floors.ts";
import { coverOf, type Hall } from "./halls.ts";
import type { OpenHouse } from "./houses/open/openHouses.ts";
import type { Neighbourhood } from "./neighbourhood.ts";
import { boundsOf, type Quad, type Room, toWorldSpot } from "./plan.ts";
import type { Shop } from "./shopPlan.ts";

const HATCHWAY = { gain: 0.6, shut: 260, ajar: 2600 } as const;
const THROUGH_THE_FRONT = { doorway: WINDOWS, facade: WINDOWS } as const;

function enclose({ x0, x1, z0, z1 }: Quad, floor: number, ceiling: number): AcousticSpace {
  return { minX: x0, maxX: x1, minY: floor - STEP, maxY: ceiling, minZ: z0, maxZ: z1 };
}

const coverRoom = (room: Room): Quad => boundsOf(room, [-room.halfWidth, room.halfWidth], [room.back, 0]);
const underfoot = ({ decor }: Shop | Hall): AcousticRoom["floor"] => (decor.floor === "tiles" ? "stone" : "wood");

function listenInShop(shop: Shop): AcousticRoom {
  return { ...enclose(coverRoom(shop), shop.y, shop.y + shop.height), ...THROUGH_THE_FRONT, door: { ...toWorldSpot(shop, shop.doorX, 0), y: shop.y }, floor: underfoot(shop), echo: ROOM_ECHO };
}

function listenInHall(hall: Hall): AcousticRoom {
  const { doors, echo, spaces, entrance } = hall.plan;
  const { x0, x1, z1 } = doors[0]!.quad;
  const lowest = Math.min(...spaces.map(({ low }) => low));
  return { ...enclose(coverOf(hall), hall.y + lowest, hall.y + hall.height), ...THROUGH_THE_FRONT, door: { ...toWorldSpot(hall, (x0 + x1) / 2, z1), y: hall.y + entrance }, floor: underfoot(hall), echo };
}

function listenInHouse({ rooms, cover, entrance }: OpenHouse): AcousticRoom[] {
  return rooms.map(({ y, height }) => ({ ...enclose(cover, y, y + height), ...THROUGH_THE_FRONT, door: entrance.hung.doorway, floor: "wood", echo: ROOM_ECHO }));
}

export function findAcousticRooms({ plan: { cellar }, cellarDoor, open: { shops }, houses }: Pick<Neighbourhood, "plan" | "cellarDoor" | "open" | "houses">): AcousticRoom[] {
  const { list, halls } = shops;
  return [
    {
      ...enclose(coverRoom(cellar), cellar.y, cellar.y + cellar.height),
      door: hatchOf(cellar),
      get doorway(): Passage {
        return { gain: HATCHWAY.gain, cutoff: HATCHWAY.shut + HATCHWAY.ajar * cellarDoor.openness };
      },
      facade: EARTH,
      floor: "stone",
      echo: ROOM_ECHO,
    },
    ...list.map(listenInShop),
    ...halls.map(listenInHall),
    ...houses.list.flatMap(listenInHouse),
  ];
}
