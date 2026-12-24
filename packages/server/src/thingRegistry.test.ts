import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { type PutThing, roomArea, type ThingFrame, WORLD_SCALE } from "@t3-office/protocol";
import { buildOfficeLayout } from "./layout.ts";
import { ABANDONED_AFTER_MS, HOLDER_GRACE_MS, ThingRegistry } from "./thingRegistry.ts";

const BICYCLE = "bicycle:entrance-1";
const layoutOf = (count: number) =>
  buildOfficeLayout(
    Array.from({ length: count }, (_, i) => ({
      id: `t-${i}`,
      hostId: "host",
      projectId: "project",
      projectName: "project",
      title: `Room ${i}`,
      status: "running",
      updatedAt: "2026-12-24T18:00:00Z",
      model: "model",
      provider: "claude",
      branch: null,
      lastActivity: null,
      subagents: [],
    })),
  );
const layout = layoutOf(2);
const folders: string[] = [];

function put(area: string, at: PutThing["spot"]["at"] = [1, 0, 1], corner: Partial<ThingFrame> = {}): PutThing {
  return { type: "put_thing", id: BICYCLE, frame: { area, isEast: false, isSouth: false, ...corner }, spot: { at, turn: [0, 0, 0, 1] } };
}

function open(present: readonly string[], stateFile: string | null = null) {
  let now = 1_000_000;
  const things = new ThingRegistry(stateFile, () => now);
  const surroundings = { layout, isPresent: (id: string) => present.includes(id) };
  return {
    things,
    after(ms: number, shape = layout) {
      things.sendHome({ ...surroundings, layout: shape });
      now += ms;
      return things.sendHome({ ...surroundings, layout: shape });
    },
  };
}

afterEach(() => {
  for (const folder of folders.splice(0)) fs.rmSync(folder, { recursive: true });
});

describe("things people move", () => {
  it("belong to one person at a time, and a person has one pair of hands", () => {
    const { things } = open(["ann", "bob"]);
    expect(things.take(BICYCLE, "ann", true)?.place).toEqual({ type: "held", by: "ann", isUsed: true });
    expect(things.take(BICYCLE, "bob", true)).toBeNull();
    expect(things.take("bicycle:entrance-2", "ann", true)).toBeNull();
    expect(things.use(BICYCLE, "bob", false)).toBeNull();
    expect(things.put(put("hall"), "bob")).toBeNull();
    expect(things.put(put("hall"), "ann")?.place.type).toBe("left");
    expect(things.take(BICYCLE, "bob", false)?.place).toMatchObject({ by: "bob" });
  });

  it("stay where they were left after a restart", () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "things-"));
    folders.push(folder);
    const file = path.join(folder, "things.json");
    const before = open(["ann"], file).things;
    const left = put("hall", [5, 0, 2]);
    before.take(BICYCLE, "ann", true);
    before.put(left, "ann");
    expect(open([], file).things.get(BICYCLE)?.place).toMatchObject({ type: "left", frame: left.frame, spot: left.spot });
  });

  it("wait for a holder who lost the connection, then go home", () => {
    const { things, after } = open(["bob"]);
    things.take(BICYCLE, "ann", true);
    things.take("bicycle:entrance-2", "bob", true);
    expect(after(HOLDER_GRACE_MS - 1)).toEqual([]);
    expect(things.heldBy("ann")?.id).toBe(BICYCLE);
    expect(after(1)).toEqual([BICYCLE]);
    expect(things.list().map(({ id }) => id)).toEqual(["bicycle:entrance-2"]);
  });

  it("go home from the street after a while but stay in the office", () => {
    const room = roomArea(layout.rooms[0]!.id);
    for (const [area, isLeft] of [["street", true], ["skatepark", true], ["hall", false], ["patio", false], [room, false]] as const) {
      const { things, after } = open(["ann"]);
      things.take(BICYCLE, "ann", false);
      things.put(put(area), "ann");
      expect(after(ABANDONED_AFTER_MS - 1)).toEqual([]);
      expect(after(1)).toEqual(isLeft ? [BICYCLE] : []);
    }
  });

  it("go home when their room is gone for good or another room was built over them, not while rooms are still loading", () => {
    const second = layout.rooms[1]!;
    const hall = layout.hallwayRect;
    const inside = [(second.rect.x + second.rect.w / 2 - hall.x) * WORLD_SCALE, 0, (second.rect.y + second.rect.h / 2 - hall.y) * WORLD_SCALE] as [number, number, number];
    for (const [spot, shape] of [[put(roomArea(second.id)), layoutOf(1)], [put("hall", inside), layout]] as const) {
      const { things, after } = open(["ann"]);
      things.take(BICYCLE, "ann", false);
      things.put(spot, "ann");
      expect(after(1_000, shape)).toEqual([]);
      expect(after(ABANDONED_AFTER_MS, shape)).toEqual([BICYCLE]);
    }
  });
});
