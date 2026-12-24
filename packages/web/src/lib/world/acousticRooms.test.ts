import { describe, expect, it } from "vitest";
import { type AcousticPoint, type AcousticRoom, createAcousticMap, hearSound } from "../audio/acoustics.ts";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { findAcousticRooms } from "./acousticRooms.ts";
import { hatchOf } from "./cellar/cellarPlan.ts";
import { Neighbourhood } from "./neighbourhood.ts";

const REACH = 24;
const EAR = 1.6;
const layout = createMap(3, 3);
const place = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
const rooms = findAcousticRooms(place);
const map = createAcousticMap(layout, rooms);
const [cellar, ...aboveGround] = rooms as [AcousticRoom, ...AcousticRoom[]];

const middleOf = ({ minX, maxX, minY, minZ, maxZ }: AcousticRoom) => ({ x: (minX + maxX) / 2, y: minY + EAR, z: (minZ + maxZ) / 2 });
const hear = (listener: AcousticPoint, source: AcousticPoint) => hearSound(map, { ...listener, yaw: 0 }, source, REACH);

function stepOut({ door, ...room }: AcousticRoom): AcousticPoint {
  const middle = middleOf({ door, ...room });
  const away = Math.hypot(door.x - middle.x, door.z - middle.z);
  return { x: door.x + ((door.x - middle.x) / away) * 1.5, y: door.y, z: door.z + ((door.z - middle.z) / away) * 1.5 };
}

describe("the rooms of the town", () => {
  it("are all known: the cellar, every shop, every hall and every storey of an open house", () => {
    const storeys = place.houses.list.flatMap((house) => house.rooms);
    expect(rooms).toHaveLength(1 + place.shops.list.length + place.shops.halls.length + storeys.length);
    expect(storeys.length).toBeGreaterThan(0);
  });

  it("keep their sounds behind the front, and are clear again inside", () => {
    for (const room of aboveGround) {
      const source = middleOf(room);
      const inside = hear({ ...source, x: source.x + 0.5 }, source)!;
      const outside = hear(stepOut(room), source);
      expect(inside.gain).toBeGreaterThan(0.95);
      expect(outside?.gain ?? 0).toBeLessThan(inside.gain / 2);
      expect(outside?.cutoff ?? 0).toBeLessThan(inside.cutoff / 5);
    }
  });

  it("let the party in the cellar out as a dull bass, clearer while the door stands open", () => {
    const party = middleOf(cellar);
    const hatch = hatchOf(place.plan.cellar);
    const byTheDoor = stepOut(cellar);
    const shut = hear(byTheDoor, party)!;
    expect(shut.cutoff).toBeLessThan(400);
    expect(shut.gain).toBeGreaterThan(0.05);
    for (let i = 0; i < 60; i += 1) place.cellarDoor.step([{ x: hatch.x, y: hatch.y, z: hatch.z, vx: 0, vz: 0 }], 1 / 60);
    expect(hear(byTheDoor, party)!.cutoff).toBeGreaterThan(shut.cutoff * 4);
  });
});
