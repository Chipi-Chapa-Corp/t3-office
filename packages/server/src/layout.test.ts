import { describe, expect, it } from "vitest";
import type { Rect, T3ThreadSummary } from "@t3-office/protocol";
import { HostRegistry } from "./hostRegistry.ts";
import { buildOfficeLayout, findZoneAtPoint } from "./layout.ts";
import { OfficeState } from "./officeState.ts";

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

describe("buildOfficeLayout & spatial proximity", () => {
  const sampleThreads: T3ThreadSummary[] = [
    {
      id: "t-1",
      hostId: "host-a",
      projectId: "p-1",
      projectName: "alpha",
      title: "Auth Rewrite",
      status: "running",
      updatedAt: "2026-12-13T18:00:00Z",
      model: "claude-sonnet-4",
      provider: "claude",
      branch: "feat/auth",
      lastActivity: "Editing middleware",
      subagents: [
        {
          id: "sub-1",
          parentThreadId: "t-1",
          childThreadId: "t-1-child",
          title: "DB Migrator",
          role: "Worker",
          status: "running",
          provider: "claude",
          writable: true,
          lastActivity: "Writing SQL",
        },
        {
          id: "sub-2",
          parentThreadId: "t-1",
          childThreadId: null,
          title: "In-Process Reviewer",
          role: "Reviewer",
          status: "completed",
          provider: "gemini",
          writable: false,
          lastActivity: "Done",
        },
      ],
    },
    {
      id: "t-2",
      hostId: "host-b",
      projectId: "p-2",
      projectName: "beta",
      title: "UI Polish",
      status: "idle",
      updatedAt: "2026-12-13T18:05:00Z",
      model: "gpt-5-codex",
      provider: "codex",
      branch: "main",
      lastActivity: null,
      subagents: [],
    },
  ];

  it("keeps hallway neutral and routes desks, cubicles, and new room door accurately", () => {
    const layout = buildOfficeLayout(sampleThreads);
    expect(layout.rooms).toHaveLength(2);

    const hallwayCenterX = layout.hallwayRect.x + layout.hallwayRect.w / 2;
    const hallwayCenterY = layout.hallwayRect.y + layout.hallwayRect.h / 2;
    expect(findZoneAtPoint(layout, hallwayCenterX, hallwayCenterY)).toBeNull();

    const mainDesk = layout.zones.find((z) => z.id === "desk:host-a:t-1")!;
    expect(mainDesk).toBeDefined();
    expect(mainDesk.provider).toBe("claude");
    expect(
      findZoneAtPoint(layout, mainDesk.rect.x + 10, mainDesk.rect.y + 10)?.targetThreadId,
    ).toBe("t-1");

    const writableCubicle = layout.zones.find((z) => z.id === "cubicle:host-a:t-1:sub-1")!;
    expect(writableCubicle.writable).toBe(true);
    expect(writableCubicle.targetThreadId).toBe("t-1-child");
    expect(
      findZoneAtPoint(
        layout,
        writableCubicle.rect.x + 10,
        writableCubicle.rect.y + 10,
      )?.id,
    ).toBe(writableCubicle.id);

    const readOnlyCubicle = layout.zones.find((z) => z.id === "cubicle:host-a:t-1:sub-2")!;
    expect(readOnlyCubicle.writable).toBe(false);
    expect(readOnlyCubicle.targetThreadId).toBe("t-1");

    const door = layout.newRoomDoor;
    expect(findZoneAtPoint(layout, door.rect.x + 20, door.rect.y + 20)?.kind).toBe("new_room_door");
  });

  it("never overlaps rooms, desks, or cubicles", () => {
    const layout = buildOfficeLayout(sampleThreads);
    for (let i = 0; i < layout.rooms.length; i += 1) {
      for (let j = i + 1; j < layout.rooms.length; j += 1) {
        expect(rectsOverlap(layout.rooms[i]!.rect, layout.rooms[j]!.rect)).toBe(false);
      }
    }
    for (let i = 0; i < layout.zones.length; i += 1) {
      for (let j = i + 1; j < layout.zones.length; j += 1) {
        expect(rectsOverlap(layout.zones[i]!.rect, layout.zones[j]!.rect)).toBe(false);
      }
    }
  });

  it("keeps room positions permanently locked even when thread polling order reverses", () => {
    let order = [...sampleThreads];
    const fakeRegistry = {
      getVisibleThreads: () => order,
      getHostSummaries: () => [],
      getUnlockedKeys: () => new Set<string>(),
    } as unknown as HostRegistry;

    const office = new OfficeState(fakeRegistry);
    const first = office.rebuildLayout();
    const room1Before = first.rooms.find((r) => r.threadId === "t-1")!.rect;
    const room2Before = first.rooms.find((r) => r.threadId === "t-2")!.rect;

    order = [...sampleThreads].reverse();
    const second = office.rebuildLayout();
    const room1After = second.rooms.find((r) => r.threadId === "t-1")!.rect;
    const room2After = second.rooms.find((r) => r.threadId === "t-2")!.rect;

    expect(room1After).toEqual(room1Before);
    expect(room2After).toEqual(room2Before);
  });

  it("expands room dimensions dynamically to fit many subagents without dropping or overlapping", () => {
    const manySubs = Array.from({ length: 7 }, (_, i) => ({
      id: `sub-${i}`,
      parentThreadId: "big-thread",
      childThreadId: `big-child-${i}`,
      title: `Worker ${i + 1}`,
      role: "Subagent",
      status: i % 2 === 0 ? ("running" as const) : ("completed" as const),
      provider: "claude" as const,
      writable: true,
      lastActivity: null,
    }));
    const bigThread: T3ThreadSummary = {
      id: "big-thread",
      hostId: "host-a",
      projectId: "p-1",
      projectName: "mega",
      title: "Swarm Thread",
      status: "running",
      updatedAt: "2026-12-13T18:00:00Z",
      model: "claude-sonnet-4",
      provider: "claude",
      branch: "main",
      lastActivity: null,
      subagents: manySubs,
    };
    const layout = buildOfficeLayout([bigThread, sampleThreads[1]!]);
    const cubicles = layout.zones.filter((z) => z.kind === "cubicle");
    expect(cubicles).toHaveLength(7);
    const bigRoom = layout.rooms.find((r) => r.threadId === "big-thread")!;
    expect(bigRoom.rect.w).toBeGreaterThan(500);
    expect(bigRoom.rect.h).toBeGreaterThan(360);
    for (let i = 0; i < layout.zones.length; i += 1) {
      for (let j = i + 1; j < layout.zones.length; j += 1) {
        expect(rectsOverlap(layout.zones[i]!.rect, layout.zones[j]!.rect)).toBe(false);
      }
    }

    const baseLayout = buildOfficeLayout([
      { ...bigThread, subagents: [] },
      sampleThreads[1]!,
    ]);
    expect(layout.hallwayRect.y).toBe(baseLayout.hallwayRect.y);
    const smallTopRoom = baseLayout.rooms.find((r) => r.threadId === "big-thread")!;
    expect(bigRoom.rect.y + bigRoom.rect.h).toBe(smallTopRoom.rect.y + smallTopRoom.rect.h);
    expect(bigRoom.rect.y).toBeLessThan(smallTopRoom.rect.y);

    const hugeSubs = Array.from({ length: 14 }, (_, i) => ({
      id: `huge-${i}`,
      parentThreadId: "big-thread",
      childThreadId: `huge-child-${i}`,
      title: `Worker ${i + 1}`,
      role: "Subagent",
      status: "running" as const,
      provider: "claude" as const,
      writable: true,
      lastActivity: null,
    }));
    const hugeLayout = buildOfficeLayout([
      { ...bigThread, subagents: hugeSubs },
      sampleThreads[1]!,
    ]);
    expect(hugeLayout.hallwayRect.y).toBe(baseLayout.hallwayRect.y);
    const hugeTopRoom = hugeLayout.rooms.find((r) => r.threadId === "big-thread")!;
    expect(hugeTopRoom.rect.y + hugeTopRoom.rect.h).toBe(smallTopRoom.rect.y + smallTopRoom.rect.h);
    expect(hugeTopRoom.rect.y).toBeLessThan(bigRoom.rect.y);
  });
});
