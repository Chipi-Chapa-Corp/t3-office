import type { OfficeLayout } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { createAcousticMap, DOORWAY, EARTH, getFloor, hearSound, pickSpotOutside, ROOM_ECHO, WINDOWS } from "./acoustics.ts";

const REACH = 20;
const room = (id: string, x: number, y: number, doorY: number): OfficeLayout["rooms"][number] => ({
  id,
  hostId: "host",
  projectId: id,
  projectName: id,
  threadId: id,
  title: id,
  status: "idle",
  ownerName: "",
  ownerUserId: null,
  ownerColor: "#fff",
  unlocked: true,
  isPrivate: false,
  hostEnabled: true,
  rect: { x, y, w: 200, h: 200 },
  doorRect: { x: x + 80, y: doorY, w: 40, h: 0 },
  mainDeskZoneId: id,
  cubicleZoneIds: [],
});
const layout: OfficeLayout = {
  width: 1000,
  height: 700,
  hallwayRect: { x: 0, y: 200, w: 1000, h: 100 },
  rooms: [room("west", 0, 0, 200), room("east", 200, 0, 200), room("south", 0, 300, 300)],
  zones: [],
  quarters: [],
  newRoomDoor: {
    id: "new",
    kind: "new_room",
    title: "",
    subtitle: null,
    hostId: null,
    projectId: null,
    threadId: null,
    rect: { x: 900, y: 0, w: 100, h: 200 },
  } as unknown as OfficeLayout["newRoomDoor"],
};
const map = createAcousticMap(layout, []);
const listenFrom = (x: number, z: number, yaw = 0) => ({ x, z, yaw });
const hear = (listener: ReturnType<typeof listenFrom>, x: number, z: number, reach = REACH) =>
  hearSound(map, listener, { x, z }, reach);

describe("how sound travels through the office", () => {
  it("fades with distance and falls silent out of reach", () => {
    const gains = [1, 5, 9, 14].map((distance) => hear(listenFrom(1, 10), 1 + distance, 10)!.gain);
    expect(gains[0]).toBeGreaterThan(0.95);
    expect(gains).toEqual([...new Set(gains)].sort((a, b) => b - a));
    expect(hear(listenFrom(1, 10), 21.5, 10)).toBeNull();
  });

  it("comes from the side it is on, whichever way the camera looks", () => {
    expect(hear(listenFrom(20, 10), 25, 10)!.pan).toBeGreaterThan(0.5);
    expect(hear(listenFrom(20, 10), 15, 10)!.pan).toBeLessThan(-0.5);
    expect(hear(listenFrom(20, 10, Math.PI), 25, 10)!.pan).toBeLessThan(-0.5);
    expect(hear(listenFrom(20, 10), 20, 10)!.pan).toBe(0);
  });

  it("reaches the hall through the doorway: softer, duller and from the door", () => {
    const inHall = listenFrom(10, 10);
    const behindDoor = hear(inHall, 4, 5)!;
    const inTheOpen = hear(inHall, 4, 10)!;
    expect(behindDoor.gain).toBeLessThan(inTheOpen.gain);
    expect(behindDoor.cutoff).toBeLessThan(inTheOpen.cutoff / 2);
    expect(behindDoor.pan).toBeLessThan(0);
    expect(hear(listenFrom(1, 10), 7, 5)!.pan).toBeGreaterThan(0);
  });

  it("leaves only a muffled trace of a neighbour behind the wall", () => {
    const sameRoom = hear(listenFrom(7, 4), 5, 4)!;
    const nextRoom = hear(listenFrom(7, 4), 9, 4)!;
    expect(nextRoom.gain).toBeLessThan(sameRoom.gain * 0.35);
    expect(nextRoom.cutoff).toBeLessThan(sameRoom.cutoff / 5);
  });

  it("rings more in the hall than in a room and never outdoors", () => {
    const hall = hear(listenFrom(20, 10), 21, 10)!;
    const office = hear(listenFrom(4, 4), 5, 4)!;
    const street = hear(listenFrom(20, 40), 21, 40)!;
    expect(hall.echo).toBeGreaterThan(office.echo);
    expect(office.echo).toBeGreaterThan(0);
    expect(street.echo).toBe(0);
  });

  it("dulls the street behind the windows", () => {
    const outside = hear(listenFrom(20, 16), 20, 22, 60)!;
    const inside = hear(listenFrom(20, 10), 20, 16, 60)!;
    expect(inside.gain).toBeLessThan(outside.gain / 2);
    expect(inside.cutoff).toBeLessThan(outside.cutoff / 5);
  });

  it("lets distant thunder through a window as well as through the open air", () => {
    const outside = hear(listenFrom(20, 16), 20, 96, 400)!;
    const inside = hear(listenFrom(20, 10), 20, 90, 400)!;
    expect(inside.cutoff).toBeCloseTo(outside.cutoff);
  });

  it("knows what is underfoot", () => {
    expect(getFloor(map, { x: 4, z: 4 }, "grass")).toBe("wood");
    expect(getFloor(map, { x: 20, z: 10 }, "grass")).toBe("stone");
    expect(getFloor(map, { x: map.terrace.minX, z: map.terrace.minZ }, "grass")).toBe("wood");
    expect(getFloor(map, { x: 20, z: 13.5 }, "grass")).toBe("grass");
    expect(getFloor(map, { x: 20, z: 13.5 }, "stone")).toBe("stone");
  });

  it("shelters whoever steps into a shop", () => {
    const shop = { minX: 60, maxX: 68, minY: -1, maxY: 3, minZ: 0, maxZ: 8, door: { x: 64, z: 8 }, doorway: WINDOWS, facade: WINDOWS, floor: "stone", echo: ROOM_ECHO } as const;
    const city = createAcousticMap(layout, [shop]);
    expect(getFloor(city, { x: 64, z: 4 }, "grass")).toBe("stone");
    const street = { x: 64, z: 14 };
    const inside = hearSound(city, listenFrom(64, 4), street, REACH)!;
    const outside = hearSound(map, listenFrom(64, 4), street, REACH)!;
    expect(inside.gain).toBeLessThan(outside.gain);
    expect(inside.cutoff).toBeLessThan(outside.cutoff / 5);
  });

  it("lets a library be dead and a bowling hall ring", () => {
    const hearIn = (echo: number) => {
      const hall = { minX: 60, maxX: 68, minY: -1, maxY: 8, minZ: 0, maxZ: 8, door: { x: 64, z: 8 }, doorway: WINDOWS, facade: WINDOWS, floor: "wood", echo } as const;
      return hearSound(createAcousticMap(layout, [hall]), listenFrom(64, 4), { x: 65, z: 4 }, REACH)!;
    };
    const [dead, ringing] = [hearIn(0.05), hearIn(0.34)];
    expect(dead.echo).toBeLessThan(ringing.echo / 5);
    expect(dead.gain).toBe(ringing.gain);
  });

  it("lets a cellar out only through its door, and hears nobody a storey above", () => {
    const cellar = { minX: 60, maxX: 68, minY: -4, maxY: -1, minZ: 0, maxZ: 8, door: { x: 68, y: -4, z: 4 }, facade: EARTH, floor: "stone", echo: ROOM_ECHO } as const;
    const listenThrough = (doorway: typeof DOORWAY, listener: { x: number; y: number; z: number }) =>
      hearSound(createAcousticMap(layout, [{ ...cellar, doorway }]), { ...listener, yaw: 0 }, { x: 64, y: -4, z: 4 }, REACH)!;
    const byTheDoor = { x: 70, y: -4, z: 4 };
    const inside = listenThrough(DOORWAY, { x: 65, y: -4, z: 4 });
    const open = listenThrough(DOORWAY, byTheDoor);
    const overhead = listenThrough(DOORWAY, { x: 58, y: 0, z: 4 });
    expect(inside.gain).toBeGreaterThan(open.gain);
    expect(open.cutoff).toBeGreaterThan(listenThrough({ gain: 0.6, cutoff: 300 }, byTheDoor).cutoff);
    expect(open.gain).toBeGreaterThan(overhead.gain * 2);
  });

  it("never seats a bird indoors", () => {
    for (let angle = 0; angle < 6.3; angle += 0.1) {
      expect(getFloor(map, pickSpotOutside(map, { x: 10, z: 10 }, angle, 6), "grass")).not.toBe("wood");
    }
  });
});
