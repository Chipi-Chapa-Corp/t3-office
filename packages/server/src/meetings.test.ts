import { type PlacedFurniture, type T3Message, type T3ThreadStatus, buildOfficeNavGrid, isNavPointWalkable } from "@t3-office/protocol";
import type { T3HostAdapter } from "@t3-office/t3-bridge";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findPlacesAround } from "./aroundTable.ts";
import { buildOfficeLayout } from "./layout.ts";
import { holdMeeting } from "./meetingTool.ts";
import { MAX_ROBOTS, Meetings } from "./meetings.ts";

const layout = buildOfficeLayout(
  ["red", "green", "blue"].map((id) => ({
    id,
    hostId: "host",
    projectId: "project",
    projectName: "project",
    title: `Room ${id}`,
    status: "completed",
    updatedAt: "2026-12-24T12:00:00Z",
    model: "model",
    provider: "claude",
    branch: null,
    lastActivity: null,
    subagents: [],
  })),
);
const { hallwayRect } = layout;
const table: PlacedFurniture = {
  id: "table",
  kind: "meeting_table",
  x: hallwayRect.x + hallwayRect.w / 2,
  y: hallwayRect.y + hallwayRect.h / 2,
  rotation: 0.4,
  lit: true,
};
const ann = { id: "ann", name: "Ann" };
const bob = { id: "bob", name: "Bob" };

describe("places around a meeting table", () => {
  it("are the free chairs first, then spots to stand on, with room for everybody", () => {
    const places = findPlacesAround(layout, [table], table, new Set([1]), [], MAX_ROBOTS);
    expect(places.map(({ seatSlot }) => seatSlot)).toEqual([0, 2, null, null, null, null]);
    const grid = buildOfficeNavGrid(layout, [table]);
    for (const [i, { x, y }] of places.entries()) {
      expect(isNavPointWalkable(grid, x, y)).toBe(true);
      for (const other of places.slice(i + 1)) expect(Math.hypot(other.x - x, other.y - y)).toBeGreaterThan(25);
    }
  });
});

describe("meetings at a table", () => {
  let meetings: Meetings;
  let furniture: PlacedFurniture[];
  let closedToBob: Set<string>;
  let notes: string[];
  let received: string[];

  const createThreads = () => {
    const threads = new Map<string, { messages: T3Message[]; threadStatus: T3ThreadStatus }>();
    const read = (threadId: string) => threads.get(threadId) ?? { messages: [], threadStatus: "completed" as const };
    return {
      readThreadLatest: async (threadId: string) => read(threadId),
      sendMessage: async (threadId: string, text: string) => {
        received.push(threadId);
        const answer = text.includes("minutes") ? "We ship" : `${threadId} is ready`;
        const reply = { id: `${threadId}-${received.length}`, role: "assistant", text: answer, status: "completed" } as T3Message;
        threads.set(threadId, { messages: [...read(threadId).messages, reply], threadStatus: "completed" });
      },
    } as unknown as T3HostAdapter;
  };
  const convene = (names: readonly string[], convener = ann) => meetings.convene({ convener, topic: "Ship?", names, tableId: null });

  beforeEach(() => {
    vi.useFakeTimers();
    furniture = [table];
    closedToBob = new Set(["red"]);
    notes = [];
    received = [];
    const threads = createThreads();
    meetings = new Meetings({
      layout: () => layout,
      furniture: () => furniture,
      avatars: () => [],
      adapterOf: () => threads,
      mayWrite: ({ id }, { targetThreadId }) => id === "ann" || !closedToBob.has(targetThreadId!),
      attachNote: (_, threadId, note) => void notes.push(`${threadId}: ${note}`),
      onChange: () => {},
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("bring robots together by name and send the minutes to each without another turn", async () => {
    const { id } = convene(["room red", "green"]);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(meetings.listFor(ann)[0]!.messages.map(({ text }) => text)).toEqual(["Ship?", "red is ready", "green is ready"]);
    const dismissal = meetings.dismiss(ann, id, true);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await dismissal).toBe("We ship");
    expect(received).toEqual(["red", "green", "red"]);
    expect(notes).toEqual([expect.stringMatching(/^red: .*\nWe ship$/), expect.stringMatching(/^green: .*\nWe ship$/)]);
    expect(meetings.listFor(ann)).toEqual([]);
  });

  it("take only robots their convener may write to", () => {
    expect(() => convene(["red", "green"], bob)).toThrow('You may not write to "red"');
    expect(() => convene(["green", "purple"], bob)).toThrow("No robot");
    expect(() => convene(["room", "green"])).toThrow("Several robots");
    expect(() => convene(["green"])).toThrow("at least two");
    expect(received).toEqual([]);
  });

  it("let nobody speak at a table with a robot they may not write to", () => {
    const { id } = convene(["red", "green"]);
    expect(() => meetings.say(bob, id, "Hello")).toThrow("may write to every robot");
  });

  it("need a free table and free robots", () => {
    convene(["red", "green"]);
    expect(() => convene(["green", "blue"])).toThrow("taken");
    furniture = [table, { ...table, id: "second" }];
    expect(() => convene(["green", "blue"])).toThrow("already at another meeting");
    furniture = [];
    expect(() => convene(["green", "blue"])).toThrow("no meeting table");
  });

  it("can be held over MCP, one at a time", async () => {
    const use = (args: object) => holdMeeting(meetings, ann, args);
    expect(await use({ action: "read" })).toMatchObject({ ok: false });
    expect(await use({ action: "convene", robots: ["red", "green"], topic: "Ship?" })).toMatchObject({ ok: true });
    expect(await use({ action: "convene", robots: ["green", "blue"], topic: "Ship?" })).toMatchObject({ ok: false, errorMessage: expect.stringContaining("already holds") });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await use({ action: "read" })).toMatchObject({ data: { isRoundOver: true, chat: ["Ann: Ship?", "Room red: red is ready", "Room green: green is ready"] } });
    expect(await use({ action: "dismiss" })).toEqual({ ok: true, data: { minutes: null } });
    expect(received).toHaveLength(2);
  });
});
