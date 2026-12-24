import type { OfficeLayout, OfficeRoom, OfficeZone } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { layoutLookKey, layoutShapeKey } from "./layoutKeys.ts";

const room: OfficeRoom = {
  id: "room",
  hostId: "host",
  threadId: "thread",
  projectId: "project",
  title: "New Thread",
  projectName: "project",
  status: "running",
  ownerName: "Owner",
  ownerUserId: null,
  ownerColor: "#38bdf8",
  unlocked: false,
  isPrivate: false,
  hostEnabled: true,
  rect: { x: 100, y: 80, w: 320, h: 280 },
  doorRect: { x: 220, y: 348, w: 80, h: 24 },
  mainDeskZoneId: "main",
  cubicleZoneIds: ["worker"],
};

const worker: OfficeZone = {
  id: "worker",
  kind: "cubicle",
  rect: { x: 120, y: 100, w: 90, h: 80 },
  roomId: "room",
  hostId: "host",
  threadId: "thread",
  targetThreadId: "worker-thread",
  subagentId: "worker",
  label: "Worker",
  subtitle: null,
  status: "running",
  provider: "claude",
  writable: true,
  accentColor: "#38bdf8",
  agentSeat: { x: 160, y: 140 },
};

const layout: OfficeLayout = {
  width: 1200,
  height: 900,
  hallwayRect: { x: 60, y: 400, w: 900, h: 140 },
  rooms: [room],
  zones: [worker],
  quarters: [],
  newRoomDoor: { ...worker, id: "door", kind: "new_room_door", rect: { x: 1000, y: 410, w: 120, h: 110 } },
};

describe("layout keys", () => {
  it.each<[string, OfficeLayout]>([
    ["a thread is renamed", { ...layout, rooms: [{ ...room, title: "Fix the login" }] }],
    ["a subagent is renamed", { ...layout, zones: [{ ...worker, label: "Tester" }] }],
    ["an agent finishes", { ...layout, zones: [{ ...worker, status: "idle" }] }],
    ["a room is unlocked", { ...layout, rooms: [{ ...room, unlocked: true }] }],
  ])("refresh the look without rebuilding the office when %s", (_, next) => {
    expect(layoutShapeKey(next)).toBe(layoutShapeKey(layout));
    expect(layoutLookKey(next)).not.toBe(layoutLookKey(layout));
  });

  it.each<[string, OfficeLayout]>([
    ["a room moves", { ...layout, rooms: [{ ...room, rect: { ...room.rect, x: 500 } }] }],
    ["a subagent leaves", { ...layout, zones: [] }],
    ["the owner changes colour", { ...layout, rooms: [{ ...room, ownerColor: "#f00" }] }],
  ])("rebuild the office when %s", (_, next) => {
    expect(layoutShapeKey(next)).not.toBe(layoutShapeKey(layout));
  });
});
