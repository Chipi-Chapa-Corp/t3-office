import { describe, expect, it } from "vitest";
import type { Rect, T3ThreadSummary } from "@t3-office/protocol";
import { HostRegistry } from "./hostRegistry.ts";
import { buildOfficeLayout, findZoneAtPoint, isPointInOffice } from "./layout.ts";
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
    const slots = new Map<string, number>();
    const fakeRegistry = {
      getVisibleThreads: () => order,
      getHostSummaries: () => [],
      getUnlockedKeys: () => new Set<string>(),
      getRoomSlots: () => slots,
      setRoomSlot: (key: string, slot: number) => {
        slots.set(key, slot);
      },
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

    const restartedOffice = new OfficeState(fakeRegistry);
    const afterRestart = restartedOffice.rebuildLayout();
    expect(afterRestart.rooms.find((r) => r.threadId === "t-1")!.rect).toEqual(room1Before);
    expect(afterRestart.rooms.find((r) => r.threadId === "t-2")!.rect).toEqual(room2Before);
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

  it("maintains layout invariants across 120 randomized multi-user room add/grow/shrink/close sequences", () => {
    let seed = 0x51a7c0de;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0x100000000;
    };

    const makeSub = (tid: string, idx: number) => ({
      id: `${tid}-s${idx}`,
      parentThreadId: tid,
      childThreadId: `${tid}-c${idx}`,
      title: `Sub ${idx}`,
      role: "Worker",
      status: "running" as const,
      writable: true,
      provider: "gemini",
      lastActivity: null,
    });

    let activeThreads: T3ThreadSummary[] = [];
    let nextId = 1;
    const fakeRegistry = {
      getVisibleThreads: () => activeThreads,
      getHostSummaries: () => [
        {
          id: "h1",
          name: "Host 1",
          ownerName: "Alice",
          ownerUserId: "u:1",
          mode: "direct" as const,
          connected: true,
          enabled: true,
          speechAvailable: true,
          ttsAvailable: true,
          projects: [],
          threadsCount: activeThreads.length,
          lastError: null,
        },
        {
          id: "h2",
          name: "Host 2",
          ownerName: "Bob",
          ownerUserId: "u:2",
          mode: "tunnel" as const,
          connected: true,
          enabled: true,
          speechAvailable: true,
          ttsAvailable: true,
          projects: [],
          threadsCount: 0,
          lastError: null,
        },
      ],
      getUnlockedKeys: () => new Set<string>(),
      getRoomSlots: () => new Map<string, number>(),
      setRoomSlot: () => {},
    } as unknown as HostRegistry;

    const state = new OfficeState(fakeRegistry);
    const prevSideByRoomId = new Map<string, boolean>();

    for (let step = 0; step < 120; step += 1) {
      const action = rand();
      if (activeThreads.length < 2 || (action < 0.42 && activeThreads.length < 8)) {
        const id = `rt-${nextId++}`;
        const hostId = rand() < 0.5 ? "h1" : "h2";
        const subCount = Math.floor(rand() * 14);
        activeThreads = [
          ...activeThreads,
          {
            id,
            hostId,
            projectId: "p1",
            projectName: "proj",
            title: `Room ${id}`,
            status: "running",
            updatedAt: "2026-12-14T00:00:00Z",
            model: "gemini-4-neon",
            provider: "antigravity",
            branch: "main",
            lastActivity: null,
            subagents: Array.from({ length: subCount }, (_, i) => makeSub(id, i)),
          },
        ];
      } else if (action < 0.72 && activeThreads.length > 0) {
        const idx = Math.floor(rand() * activeThreads.length);
        const nextCount = Math.floor(rand() * 20);
        activeThreads = activeThreads.map((t, i) =>
          i === idx
            ? { ...t, subagents: Array.from({ length: nextCount }, (_, s) => makeSub(t.id, s)) }
            : t,
        );
      } else if (activeThreads.length > 0) {
        const idx = Math.floor(rand() * activeThreads.length);
        activeThreads = activeThreads.filter((_, i) => i !== idx);
      }

      const layout = state.rebuildLayout();
      expect(layout.hallwayRect.y).toBe(2000);
      expect(layout.newRoomDoor.rect.x).toBeGreaterThan(
        layout.hallwayRect.x + layout.hallwayRect.w,
      );

      for (let i = 0; i < layout.rooms.length; i += 1) {
        const room = layout.rooms[i]!;
        expect(room.rect.x).toBeGreaterThanOrEqual(0);
        expect(room.rect.y).toBeGreaterThanOrEqual(40);
        expect(rectsOverlap(room.rect, layout.hallwayRect)).toBe(false);
        expect(rectsOverlap(room.rect, layout.newRoomDoor.rect)).toBe(false);

        const isTop = room.doorRect.y > room.rect.y + room.rect.h / 2;
        const prevSide = prevSideByRoomId.get(room.id);
        if (prevSide !== undefined) {
          expect(isTop).toBe(prevSide);
        }
        prevSideByRoomId.set(room.id, isTop);

        for (let j = i + 1; j < layout.rooms.length; j += 1) {
          expect(rectsOverlap(room.rect, layout.rooms[j]!.rect)).toBe(false);
        }

        const roomZones = layout.zones.filter((z) => z.roomId === room.id);
        for (let a = 0; a < roomZones.length; a += 1) {
          const za = roomZones[a]!;
          expect(za.rect.x).toBeGreaterThanOrEqual(room.rect.x);
          expect(za.rect.y).toBeGreaterThanOrEqual(room.rect.y);
          expect(za.rect.x + za.rect.w).toBeLessThanOrEqual(room.rect.x + room.rect.w);
          expect(za.rect.y + za.rect.h).toBeLessThanOrEqual(room.rect.y + room.rect.h);
          for (let b = a + 1; b < roomZones.length; b += 1) {
            expect(rectsOverlap(za.rect, roomZones[b]!.rect)).toBe(false);
          }
        }
      }

      expect(
        isPointInOffice(
          layout,
          layout.hallwayRect.x + 100,
          layout.hallwayRect.y + layout.hallwayRect.h / 2,
        ),
      ).toBe(true);
    }
  });

  it("skips oversized archived furniture instead of piling it inside a smaller room", () => {
    const registry = new HostRegistry(null);
    const bigLayout = buildOfficeLayout([
      {
        ...sampleThreads[0]!,
        id: "big",
        subagents: Array.from({ length: 12 }, (_, i) => ({
          id: `s-${i}`,
          parentThreadId: "big",
          childThreadId: `c-${i}`,
          title: `Worker ${i}`,
          role: "Worker",
          status: "completed",
          writable: true,
          provider: "gemini",
          lastActivity: null,
        })),
      },
    ]);
    const bigRoom = bigLayout.rooms[0]!;
    registry.placeFurniture(
      "sofa",
      bigRoom.rect.x + bigRoom.rect.w - 60,
      bigRoom.rect.y + bigRoom.rect.h - 50,
      0,
    );
    registry.placeFurniture(
      "arcade",
      bigRoom.rect.x + bigRoom.rect.w - 50,
      bigRoom.rect.y + 80,
      0,
    );
    registry.placeFurniture("plant", bigRoom.rect.x + 36, bigRoom.rect.y + 240, 0);
    registry.archiveAndClearRoomFurniture("h1:big", bigRoom.rect);

    const smallLayout = buildOfficeLayout([{ ...sampleThreads[0]!, id: "small", subagents: [] }]);
    const smallRoom = smallLayout.rooms[0]!;
    const smallZones = smallLayout.zones.filter((z) => z.roomId === smallRoom.id);
    const recycled = registry.populateRoomFromRandomArchive(smallRoom, smallZones);

    expect(recycled.length).toBe(1);
    expect(recycled[0]!.kind).toBe("plant");
    expect(recycled[0]!.x).toBeGreaterThan(smallRoom.rect.x);
    expect(recycled[0]!.x).toBeLessThan(smallRoom.rect.x + smallRoom.rect.w);
    expect(recycled[0]!.y).toBeGreaterThan(smallRoom.rect.y);
    expect(recycled[0]!.y).toBeLessThan(smallRoom.rect.y + smallRoom.rect.h);
  });
});
