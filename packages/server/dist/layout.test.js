import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getFurnitureHalfExtents, } from "@t3-office/protocol";
import { HostRegistry } from "./hostRegistry.js";
import { HostStore } from "./hostStore.js";
import { buildOfficeLayout, findZoneAtPoint, isPointInOffice } from "./layout.js";
import { OfficeState } from "./officeState.js";
function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
describe("buildOfficeLayout & spatial proximity", () => {
    const sampleThreads = [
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
        const mainDesk = layout.zones.find((z) => z.id === "desk:host-a:t-1");
        expect(mainDesk).toBeDefined();
        expect(mainDesk.provider).toBe("claude");
        expect(findZoneAtPoint(layout, mainDesk.rect.x + 10, mainDesk.rect.y + 10)?.targetThreadId).toBe("t-1");
        const writableCubicle = layout.zones.find((z) => z.id === "cubicle:host-a:t-1:sub-1");
        expect(writableCubicle.writable).toBe(true);
        expect(writableCubicle.targetThreadId).toBe("t-1-child");
        expect(findZoneAtPoint(layout, writableCubicle.rect.x + 10, writableCubicle.rect.y + 10)?.id).toBe(writableCubicle.id);
        const readOnlyCubicle = layout.zones.find((z) => z.id === "cubicle:host-a:t-1:sub-2");
        expect(readOnlyCubicle.writable).toBe(false);
        expect(readOnlyCubicle.targetThreadId).toBe("t-1");
        const door = layout.newRoomDoor;
        expect(findZoneAtPoint(layout, door.rect.x + 20, door.rect.y + 20)?.kind).toBe("new_room_door");
        const vakhterZone = layout.zones.find((z) => z.kind === "vakhter");
        expect(vakhterZone).toBeDefined();
        expect(findZoneAtPoint(layout, vakhterZone.rect.x + vakhterZone.rect.w / 2, vakhterZone.rect.y + vakhterZone.rect.h - 14)?.id).toBe("vakhter:booth");
    });
    it("never overlaps rooms, desks, or cubicles", () => {
        const layout = buildOfficeLayout(sampleThreads);
        for (let i = 0; i < layout.rooms.length; i += 1) {
            for (let j = i + 1; j < layout.rooms.length; j += 1) {
                expect(rectsOverlap(layout.rooms[i].rect, layout.rooms[j].rect)).toBe(false);
            }
        }
        for (let i = 0; i < layout.zones.length; i += 1) {
            for (let j = i + 1; j < layout.zones.length; j += 1) {
                expect(rectsOverlap(layout.zones[i].rect, layout.zones[j].rect)).toBe(false);
            }
        }
    });
    it("keeps room positions permanently locked even when thread polling order reverses", () => {
        let order = [...sampleThreads];
        const slots = new Map();
        const fakeRegistry = {
            getVisibleThreads: () => order,
            getHostSummaries: () => [],
            getUnlockedKeys: () => new Set(),
            getPrivateKeys: () => new Set(),
            getCubicleSeats: () => new Map(),
            getRoomSlots: () => slots,
            setRoomSlot: (key, slot) => {
                slots.set(key, slot);
            },
        };
        const office = new OfficeState(fakeRegistry);
        const first = office.rebuildLayout();
        const room1Before = first.rooms.find((r) => r.threadId === "t-1").rect;
        const room2Before = first.rooms.find((r) => r.threadId === "t-2").rect;
        order = [...sampleThreads].reverse();
        const second = office.rebuildLayout();
        const room1After = second.rooms.find((r) => r.threadId === "t-1").rect;
        const room2After = second.rooms.find((r) => r.threadId === "t-2").rect;
        expect(room1After).toEqual(room1Before);
        expect(room2After).toEqual(room2Before);
        const restartedOffice = new OfficeState(fakeRegistry);
        const afterRestart = restartedOffice.rebuildLayout();
        expect(afterRestart.rooms.find((r) => r.threadId === "t-1").rect).toEqual(room1Before);
        expect(afterRestart.rooms.find((r) => r.threadId === "t-2").rect).toEqual(room2Before);
    });
    it("expands room dimensions dynamically to fit many subagents without dropping or overlapping", () => {
        const manySubs = Array.from({ length: 7 }, (_, i) => ({
            id: `sub-${i}`,
            parentThreadId: "big-thread",
            childThreadId: `big-child-${i}`,
            title: `Worker ${i + 1}`,
            role: "Subagent",
            status: i % 2 === 0 ? "running" : "completed",
            provider: "claude",
            writable: true,
            lastActivity: null,
        }));
        const bigThread = {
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
        const layout = buildOfficeLayout([bigThread, sampleThreads[1]]);
        const cubicles = layout.zones.filter((z) => z.kind === "cubicle");
        expect(cubicles).toHaveLength(7);
        const bigRoom = layout.rooms.find((r) => r.threadId === "big-thread");
        expect(bigRoom.rect.w).toBeGreaterThan(500);
        expect(bigRoom.rect.h).toBeGreaterThan(360);
        for (let i = 0; i < layout.zones.length; i += 1) {
            for (let j = i + 1; j < layout.zones.length; j += 1) {
                expect(rectsOverlap(layout.zones[i].rect, layout.zones[j].rect)).toBe(false);
            }
        }
        const baseLayout = buildOfficeLayout([
            { ...bigThread, subagents: [] },
            sampleThreads[1],
        ]);
        expect(layout.hallwayRect.y).toBe(baseLayout.hallwayRect.y);
        const smallTopRoom = baseLayout.rooms.find((r) => r.threadId === "big-thread");
        expect(bigRoom.rect.y + bigRoom.rect.h).toBe(smallTopRoom.rect.y + smallTopRoom.rect.h);
        expect(bigRoom.rect.y).toBeLessThan(smallTopRoom.rect.y);
        const hugeSubs = Array.from({ length: 14 }, (_, i) => ({
            id: `huge-${i}`,
            parentThreadId: "big-thread",
            childThreadId: `huge-child-${i}`,
            title: `Worker ${i + 1}`,
            role: "Subagent",
            status: "running",
            provider: "claude",
            writable: true,
            lastActivity: null,
        }));
        const hugeLayout = buildOfficeLayout([
            { ...bigThread, subagents: hugeSubs },
            sampleThreads[1],
        ]);
        expect(hugeLayout.hallwayRect.y).toBe(baseLayout.hallwayRect.y);
        const hugeTopRoom = hugeLayout.rooms.find((r) => r.threadId === "big-thread");
        expect(hugeTopRoom.rect.y + hugeTopRoom.rect.h).toBe(smallTopRoom.rect.y + smallTopRoom.rect.h);
        expect(hugeTopRoom.rect.y).toBeLessThan(bigRoom.rect.y);
    });
    it("maintains layout invariants across 120 randomized multi-user room add/grow/shrink/close sequences", () => {
        let seed = 0x51a7c0de;
        const rand = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 0x100000000;
        };
        const makeSub = (tid, idx) => ({
            id: `${tid}-s${idx}`,
            parentThreadId: tid,
            childThreadId: `${tid}-c${idx}`,
            title: `Sub ${idx}`,
            role: "Worker",
            status: "running",
            writable: true,
            provider: "gemini",
            lastActivity: null,
        });
        let activeThreads = [];
        let nextId = 1;
        const fakeRegistry = {
            getVisibleThreads: () => activeThreads,
            getHostSummaries: () => [
                {
                    id: "h1",
                    name: "Host 1",
                    ownerName: "Alice",
                    ownerUserId: "u:1",
                    mode: "direct",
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
                    mode: "tunnel",
                    connected: true,
                    enabled: true,
                    speechAvailable: true,
                    ttsAvailable: true,
                    projects: [],
                    threadsCount: 0,
                    lastError: null,
                },
            ],
            getUnlockedKeys: () => new Set(),
            getPrivateKeys: () => new Set(),
            getCubicleSeats: () => new Map(),
            getRoomSlots: () => new Map(),
            setRoomSlot: () => { },
        };
        const state = new OfficeState(fakeRegistry);
        const prevSideByRoomId = new Map();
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
            }
            else if (action < 0.72 && activeThreads.length > 0) {
                const idx = Math.floor(rand() * activeThreads.length);
                const nextCount = Math.floor(rand() * 45);
                activeThreads = activeThreads.map((t, i) => i === idx
                    ? { ...t, subagents: Array.from({ length: nextCount }, (_, s) => makeSub(t.id, s)) }
                    : t);
            }
            else if (activeThreads.length > 0) {
                const idx = Math.floor(rand() * activeThreads.length);
                activeThreads = activeThreads.filter((_, i) => i !== idx);
            }
            const layout = state.rebuildLayout();
            expect(layout.hallwayRect.y).toBe(2000);
            expect(layout.newRoomDoor.rect.x).toBeGreaterThan(layout.hallwayRect.x + layout.hallwayRect.w);
            for (let i = 0; i < layout.rooms.length; i += 1) {
                const room = layout.rooms[i];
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
                    expect(rectsOverlap(room.rect, layout.rooms[j].rect)).toBe(false);
                }
                const roomZones = layout.zones.filter((z) => z.roomId === room.id);
                for (let a = 0; a < roomZones.length; a += 1) {
                    const za = roomZones[a];
                    expect(za.rect.x).toBeGreaterThanOrEqual(room.rect.x);
                    expect(za.rect.y).toBeGreaterThanOrEqual(room.rect.y);
                    expect(za.rect.x + za.rect.w).toBeLessThanOrEqual(room.rect.x + room.rect.w);
                    expect(za.rect.y + za.rect.h).toBeLessThanOrEqual(room.rect.y + room.rect.h);
                    for (let b = a + 1; b < roomZones.length; b += 1) {
                        expect(rectsOverlap(za.rect, roomZones[b].rect)).toBe(false);
                    }
                }
            }
            expect(isPointInOffice(layout, layout.hallwayRect.x + 100, layout.hallwayRect.y + layout.hallwayRect.h / 2)).toBe(true);
        }
    });
    it("skips oversized archived furniture instead of piling it inside a smaller room", () => {
        const registry = new HostRegistry(null);
        const bigLayout = buildOfficeLayout([
            {
                ...sampleThreads[0],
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
        const bigRoom = bigLayout.rooms[0];
        registry.placeFurniture("sofa", bigRoom.rect.x + bigRoom.rect.w - 60, bigRoom.rect.y + bigRoom.rect.h - 50, 0);
        registry.placeFurniture("arcade", bigRoom.rect.x + bigRoom.rect.w - 50, bigRoom.rect.y + 80, 0);
        registry.placeFurniture("plant", bigRoom.rect.x + 36, bigRoom.rect.y + 240, 0);
        registry.archiveAndClearRoomFurniture("h1:big", bigRoom.rect);
        const smallLayout = buildOfficeLayout([{ ...sampleThreads[0], id: "small", subagents: [] }]);
        const smallRoom = smallLayout.rooms[0];
        const smallZones = smallLayout.zones.filter((z) => z.roomId === smallRoom.id);
        const recycled = registry.populateRoomFromRandomArchive(smallRoom, smallZones);
        expect(recycled.length).toBe(1);
        expect(recycled[0].kind).toBe("plant");
        expect(recycled[0].x).toBeGreaterThan(smallRoom.rect.x);
        expect(recycled[0].x).toBeLessThan(smallRoom.rect.x + smallRoom.rect.w);
        expect(recycled[0].y).toBeGreaterThan(smallRoom.rect.y);
        expect(recycled[0].y).toBeLessThan(smallRoom.rect.y + smallRoom.rect.h);
    });
    it("keeps missing rooms' furniture out of reused slots across restarts", ({ onTestFinished }) => {
        const dir = mkdtempSync(join(tmpdir(), "office-layout-"));
        onTestFinished(() => rmSync(dir, { recursive: true }));
        const store = new HostStore(join(dir, "hosts.json"));
        const registry = new HostRegistry(store);
        const thread = { ...sampleThreads[0], subagents: [] };
        const initial = buildOfficeLayout([thread]);
        const replacement = buildOfficeLayout([{ ...thread, id: "replacement" }]);
        const { x, y } = initial.rooms[0].rect;
        const lamp = registry.placeFurniture("floor_lamp", x + 36, y + 36, 1, initial);
        registry.setFurnitureLit(lamp.id, false);
        registry.reanchorFurnitureForLayoutShift(initial, replacement);
        expect(registry.getFurniture()).toEqual([]);
        expect(registry.getFurnitureById(lamp.id)).toBeNull();
        expect(registry.archiveAndClearRoomFurniture("replacement", replacement.rooms[0].rect)).toBe(false);
        const hall = replacement.hallwayRect;
        const plant = registry.placeFurniture("plant", hall.x + 60, hall.y + 40, 0, replacement);
        const restarted = new HostRegistry(store);
        expect(restarted.getFurnitureById(lamp.id)).toBeNull();
        const empty = buildOfficeLayout([]);
        restarted.reanchorFurnitureForLayoutShift(empty, empty);
        expect(restarted.getFurniture().map((item) => item.id)).toEqual([plant.id]);
        restarted.reanchorFurnitureForLayoutShift(empty, initial);
        expect(restarted.getFurnitureById(lamp.id)).toEqual({ ...lamp, lit: false });
    });
    it("reanchors room furniture, patio furniture, and seated/standing avatars without nudging untouched rooms on expansion", () => {
        const registry = new HostRegistry(null);
        let visibleThreads = [
            { ...sampleThreads[0], id: "top-1", hostId: "host-a", subagents: [] },
            { ...sampleThreads[1], id: "bot-1", hostId: "host-b", subagents: [] },
            { ...sampleThreads[0], id: "top-2", hostId: "host-a", subagents: [] },
        ];
        const slots = new Map();
        const hostsAdapter = {
            getVisibleThreads: () => visibleThreads,
            getHostSummaries: () => [],
            getUnlockedKeys: () => new Set(),
            getPrivateKeys: () => new Set(),
            getCubicleSeats: () => new Map(),
            getRoomSlots: () => slots,
            setRoomSlot: (key, slot) => {
                slots.set(key, slot);
            },
        };
        const office = new OfficeState(hostsAdapter);
        const initial = office.rebuildLayout((prev, next) => registry.reanchorFurnitureForLayoutShift(prev, next));
        const top1Before = initial.rooms.find((r) => r.threadId === "top-1");
        const bot1Before = initial.rooms.find((r) => r.threadId === "bot-1");
        const top2Before = initial.rooms.find((r) => r.threadId === "top-2");
        const wallLampInUntouchedBottom = registry.placeFurniture("floor_lamp", bot1Before.rect.x + 10, bot1Before.rect.y + 12, 0);
        const top1CornerPlant = registry.placeFurniture("plant", top1Before.rect.x + top1Before.rect.w - 30, top1Before.rect.y + 32, 0);
        const top1BottomLeftSofa = registry.placeFurniture("sofa", top1Before.rect.x + 60, top1Before.rect.y + top1Before.rect.h - 40, 0);
        const top2Sofa = registry.placeFurniture("sofa", top2Before.rect.x + 120, top2Before.rect.y + 240, Math.PI / 2);
        const patioPlant = registry.placeFurniture("plant", initial.newRoomDoor.rect.x + 50, initial.newRoomDoor.rect.y + 50, 0);
        const hallwayArcade = registry.placeFurniture("arcade", initial.hallwayRect.x + 180, initial.hallwayRect.y + 76, 0);
        const seatedAvatar = office.addAvatar({ id: "av-seated", name: "Alice" });
        office.sitAvatar(seatedAvatar.id, top2Sofa.id, top2Sofa.x, top2Sofa.y, top2Sofa.rotation, 1);
        const standingAvatar = office.addAvatar({ id: "av-stand", name: "Bob" });
        office.moveAvatar(standingAvatar.id, top2Before.rect.x + 200, top2Before.rect.y + 260, "down");
        const onTownSeat = office.addAvatar({ id: "av-bench", name: "Dana" });
        office.sitAvatar(onTownSeat.id, "seat:bench-1-1", standingAvatar.x, standingAvatar.y, 0);
        const manySubs = Array.from({ length: 7 }, (_, i) => ({
            id: `sub-${i}`,
            parentThreadId: "top-1",
            childThreadId: `child-${i}`,
            title: `Worker ${i}`,
            role: "Worker",
            status: "running",
            provider: "claude",
            writable: true,
            lastActivity: null,
        }));
        visibleThreads = [
            { ...visibleThreads[0], subagents: manySubs },
            visibleThreads[1],
            visibleThreads[2],
            { ...sampleThreads[1], id: "bot-2", hostId: "host-b", subagents: [] },
        ];
        const expanded = office.rebuildLayout((prev, next) => registry.reanchorFurnitureForLayoutShift(prev, next));
        const top1After = expanded.rooms.find((r) => r.threadId === "top-1");
        const bot1After = expanded.rooms.find((r) => r.threadId === "bot-1");
        const top2After = expanded.rooms.find((r) => r.threadId === "top-2");
        const top2Dx = top2After.rect.x - top2Before.rect.x;
        const doorDx = expanded.newRoomDoor.rect.x - initial.newRoomDoor.rect.x;
        expect(top2Dx).toBeGreaterThan(150);
        expect(doorDx).toBeGreaterThan(150);
        expect(bot1After.rect).toEqual(bot1Before.rect);
        expect(registry.getFurnitureById(wallLampInUntouchedBottom.id)).toMatchObject({
            x: wallLampInUntouchedBottom.x,
            y: wallLampInUntouchedBottom.y,
        });
        const top1ZonesAfter = expanded.zones.filter((z) => z.roomId === top1After.id);
        for (const itemId of [top1CornerPlant.id, top1BottomLeftSofa.id]) {
            const moved = registry.getFurnitureById(itemId);
            const { hw, hh } = getFurnitureHalfExtents(moved.kind, moved.rotation);
            const box = { x: moved.x - hw, y: moved.y - hh, w: hw * 2, h: hh * 2 };
            expect(box.x).toBeGreaterThanOrEqual(top1After.rect.x);
            expect(box.x + box.w).toBeLessThanOrEqual(top1After.rect.x + top1After.rect.w);
            expect(box.y).toBeGreaterThanOrEqual(top1After.rect.y);
            expect(box.y + box.h).toBeLessThanOrEqual(top1After.rect.y + top1After.rect.h);
            for (const z of top1ZonesAfter) {
                expect(rectsOverlap(box, z.rect)).toBe(false);
            }
        }
        const movedTop1Plant = registry.getFurnitureById(top1CornerPlant.id);
        expect(movedTop1Plant.x).toBeGreaterThan(top1After.rect.x + top1After.rect.w * 0.75);
        expect(movedTop1Plant.y).toBeLessThan(top1After.rect.y + top1After.rect.h * 0.25);
        expect(registry.getFurnitureById(top2Sofa.id)).toMatchObject({
            x: top2Sofa.x + top2Dx,
            y: top2Sofa.y,
        });
        expect(registry.getFurnitureById(patioPlant.id)).toMatchObject({
            x: patioPlant.x + doorDx,
            y: patioPlant.y,
        });
        expect(registry.getFurnitureById(hallwayArcade.id)).toMatchObject({
            x: hallwayArcade.x,
            y: hallwayArcade.y,
        });
        const seatedAfter = office.getAvatar(seatedAvatar.id);
        expect(seatedAfter.sittingOnId).toBe(top2Sofa.id);
        expect(seatedAfter.seatSlot).toBe(1);
        expect(seatedAfter.x).toBe(top2Sofa.x + top2Dx);
        expect(seatedAfter.y).toBe(top2Sofa.y);
        expect(seatedAfter.activeZoneId).toBe(top2After.mainDeskZoneId);
        const standingAfter = office.getAvatar(standingAvatar.id);
        expect(office.getAvatar(onTownSeat.id)).toMatchObject({ x: standingAfter.x, y: standingAfter.y, sittingOnId: "seat:bench-1-1" });
        expect(standingAfter.x).toBe(top2Before.rect.x + 200 + top2Dx);
        expect(standingAfter.y).toBe(top2Before.rect.y + 260);
        expect(standingAfter.activeZoneId).toBe(top2After.mainDeskZoneId);
    });
    it("relocates a bookshelf to the nearest valid free spot when a newly added subagent cubicle occupies its location", () => {
        const registry = new HostRegistry(null);
        const makeSub = (id) => ({
            id,
            parentThreadId: "solo",
            childThreadId: `child-${id}`,
            title: `Worker ${id}`,
            role: "Worker",
            status: "running",
            provider: "claude",
            writable: true,
            lastActivity: null,
        });
        let visibleThreads = [
            { ...sampleThreads[0], id: "solo", hostId: "host-a", subagents: [] },
        ];
        const slots = new Map();
        const hostsAdapter = {
            getVisibleThreads: () => visibleThreads,
            getHostSummaries: () => [],
            getUnlockedKeys: () => new Set(),
            getPrivateKeys: () => new Set(),
            getCubicleSeats: () => new Map(),
            getRoomSlots: () => slots,
            setRoomSlot: (key, slot) => {
                slots.set(key, slot);
            },
        };
        const office = new OfficeState(hostsAdapter);
        const layout0 = office.rebuildLayout((prev, next) => registry.reanchorFurnitureForLayoutShift(prev, next));
        const room0 = layout0.rooms[0];
        const shelf = registry.placeFurniture("bookshelf", Math.round(room0.rect.x + room0.rect.w * 0.5), Math.round(room0.rect.y + room0.rect.h * 0.65), 0);
        const sideSofa = registry.placeFurniture("sofa", room0.rect.x + 56, room0.rect.y + room0.rect.h - 32, 0);
        const seated = office.addAvatar({ id: "av-1", name: "Dana" });
        office.sitAvatar(seated.id, sideSofa.id, sideSofa.x, sideSofa.y, sideSofa.rotation, 0);
        visibleThreads = [{ ...visibleThreads[0], subagents: [makeSub("s1")] }];
        const layout1 = office.rebuildLayout((prev, next) => registry.reanchorFurnitureForLayoutShift(prev, next));
        const room1 = layout1.rooms[0];
        const zones1 = layout1.zones.filter((z) => z.roomId === room1.id);
        const cubicle1 = zones1.find((z) => z.kind === "cubicle");
        const shelfAfter1 = registry.getFurnitureById(shelf.id);
        const sofaAfter1 = registry.getFurnitureById(sideSofa.id);
        const shelfHalf = getFurnitureHalfExtents(shelfAfter1.kind, shelfAfter1.rotation);
        const sofaHalf = getFurnitureHalfExtents(sofaAfter1.kind, sofaAfter1.rotation);
        const shelfBox1 = {
            x: shelfAfter1.x - shelfHalf.hw,
            y: shelfAfter1.y - shelfHalf.hh,
            w: shelfHalf.hw * 2,
            h: shelfHalf.hh * 2,
        };
        const sofaBox1 = {
            x: sofaAfter1.x - sofaHalf.hw,
            y: sofaAfter1.y - sofaHalf.hh,
            w: sofaHalf.hw * 2,
            h: sofaHalf.hh * 2,
        };
        expect(rectsOverlap(shelfBox1, cubicle1.rect)).toBe(false);
        for (const z of zones1) {
            expect(rectsOverlap(shelfBox1, z.rect)).toBe(false);
            expect(rectsOverlap(sofaBox1, z.rect)).toBe(false);
        }
        expect(rectsOverlap(shelfBox1, sofaBox1)).toBe(false);
        expect(shelfBox1.x).toBeGreaterThanOrEqual(room1.rect.x + 4);
        expect(shelfBox1.x + shelfBox1.w).toBeLessThanOrEqual(room1.rect.x + room1.rect.w - 4);
        expect(shelfBox1.y).toBeGreaterThanOrEqual(room1.rect.y + 4);
        expect(shelfBox1.y + shelfBox1.h).toBeLessThanOrEqual(room1.rect.y + room1.rect.h - 4);
        const proportionalTargetX = Math.round(room1.rect.x + ((shelf.x - room0.rect.x) / room0.rect.w) * room1.rect.w);
        const proportionalTargetY = Math.round(room1.rect.y + ((shelf.y - room0.rect.y) / room0.rect.h) * room1.rect.h);
        expect(Math.hypot(shelfAfter1.x - proportionalTargetX, shelfAfter1.y - proportionalTargetY)).toBeLessThan(120);
        const seatedAfter1 = office.getAvatar(seated.id);
        expect(seatedAfter1.sittingOnId).toBe(sideSofa.id);
        expect(seatedAfter1.x).toBe(sofaAfter1.x);
        expect(seatedAfter1.y).toBe(sofaAfter1.y);
        visibleThreads = [
            { ...visibleThreads[0], subagents: [makeSub("s1"), makeSub("s2"), makeSub("s3"), makeSub("s4")] },
        ];
        const layout4 = office.rebuildLayout((prev, next) => registry.reanchorFurnitureForLayoutShift(prev, next));
        const room4 = layout4.rooms[0];
        const fifthLayoutPreview = buildOfficeLayout([
            {
                ...visibleThreads[0],
                subagents: [makeSub("s1"), makeSub("s2"), makeSub("s3"), makeSub("s4"), makeSub("s5")],
            },
        ]);
        const fifthCubicle = fifthLayoutPreview.zones.find((z) => z.subagentId === "s5");
        expect(fifthLayoutPreview.rooms[0].rect).toEqual(room4.rect);
        const shelfInFifthSpot = registry.placeFurniture("bookshelf", Math.round(fifthCubicle.rect.x + fifthCubicle.rect.w / 2), Math.round(fifthCubicle.rect.y + fifthCubicle.rect.h / 2), 0);
        visibleThreads = [
            {
                ...visibleThreads[0],
                subagents: [makeSub("s1"), makeSub("s2"), makeSub("s3"), makeSub("s4"), makeSub("s5")],
            },
        ];
        const layout5 = office.rebuildLayout((prev, next) => registry.reanchorFurnitureForLayoutShift(prev, next));
        const room5 = layout5.rooms[0];
        const zones5 = layout5.zones.filter((z) => z.roomId === room5.id);
        const movedShelf5 = registry.getFurnitureById(shelfInFifthSpot.id);
        const movedBox5 = {
            x: movedShelf5.x - shelfHalf.hw,
            y: movedShelf5.y - shelfHalf.hh,
            w: shelfHalf.hw * 2,
            h: shelfHalf.hh * 2,
        };
        expect(movedShelf5.x !== shelfInFifthSpot.x || movedShelf5.y !== shelfInFifthSpot.y).toBe(true);
        for (const z of zones5) {
            expect(rectsOverlap(movedBox5, z.rect)).toBe(false);
        }
        expect(movedBox5.x).toBeGreaterThanOrEqual(room5.rect.x + 4);
        expect(movedBox5.x + movedBox5.w).toBeLessThanOrEqual(room5.rect.x + room5.rect.w - 4);
        expect(movedBox5.y).toBeGreaterThanOrEqual(room5.rect.y + 4);
        expect(movedBox5.y + movedBox5.h).toBeLessThanOrEqual(room5.rect.y + room5.rect.h - 4);
    });
    it("maintains zero zone/wall overlap for furniture across 50 randomized subagent & room reshuffles", () => {
        let seed = 0x13579bdf;
        const rand = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 0x100000000;
        };
        const makeSub = (tid, idx) => ({
            id: `${tid}-s${idx}`,
            parentThreadId: tid,
            childThreadId: `${tid}-c${idx}`,
            title: `Worker ${idx}`,
            role: "Worker",
            status: "running",
            provider: "claude",
            writable: true,
            lastActivity: null,
        });
        const registry = new HostRegistry(null);
        let visibleThreads = [
            { ...sampleThreads[0], id: "r1", hostId: "host-a", subagents: [] },
            { ...sampleThreads[1], id: "r2", hostId: "host-b", subagents: [] },
            { ...sampleThreads[0], id: "r3", hostId: "host-a", subagents: [] },
        ];
        const slots = new Map();
        const hostsAdapter = {
            getVisibleThreads: () => visibleThreads,
            getHostSummaries: () => [],
            getUnlockedKeys: () => new Set(),
            getPrivateKeys: () => new Set(),
            getCubicleSeats: () => new Map(),
            getRoomSlots: () => slots,
            setRoomSlot: (key, slot) => {
                slots.set(key, slot);
            },
        };
        const office = new OfficeState(hostsAdapter);
        const initial = office.rebuildLayout((prev, next) => registry.reanchorFurnitureForLayoutShift(prev, next));
        const r1 = initial.rooms.find((r) => r.threadId === "r1");
        const r3 = initial.rooms.find((r) => r.threadId === "r3");
        const room1ItemIds = [
            registry.placeFurniture("bookshelf", r1.rect.x + 210, r1.rect.y + 210, 0).id,
            registry.placeFurniture("plant", r1.rect.x + 340, r1.rect.y + 240, 0).id,
            registry.placeFurniture("armchair", r1.rect.x + 120, r1.rect.y + 260, Math.PI / 2).id,
        ];
        const room3ItemId = registry.placeFurniture("sofa", r3.rect.x + 200, r3.rect.y + 250, 0).id;
        const patioItemId = registry.placeFurniture("plant", initial.newRoomDoor.rect.x + 60, initial.newRoomDoor.rect.y + 50, 0).id;
        for (let step = 0; step < 50; step += 1) {
            const targetIdx = Math.floor(rand() * visibleThreads.length);
            const nextSubCount = Math.floor(rand() * 11);
            visibleThreads = visibleThreads.map((t, i) => i === targetIdx
                ? { ...t, subagents: Array.from({ length: nextSubCount }, (_, s) => makeSub(t.id, s)) }
                : t);
            const layout = office.rebuildLayout((prev, next) => registry.reanchorFurnitureForLayoutShift(prev, next));
            const curR1 = layout.rooms.find((r) => r.threadId === "r1");
            const curR1Zones = layout.zones.filter((z) => z.roomId === curR1.id);
            const r1Boxes = [];
            for (const id of room1ItemIds) {
                const item = registry.getFurnitureById(id);
                const { hw, hh } = getFurnitureHalfExtents(item.kind, item.rotation);
                const box = { x: item.x - hw, y: item.y - hh, w: hw * 2, h: hh * 2 };
                expect(box.x).toBeGreaterThanOrEqual(curR1.rect.x);
                expect(box.x + box.w).toBeLessThanOrEqual(curR1.rect.x + curR1.rect.w);
                expect(box.y).toBeGreaterThanOrEqual(curR1.rect.y);
                expect(box.y + box.h).toBeLessThanOrEqual(curR1.rect.y + curR1.rect.h);
                for (const z of curR1Zones) {
                    expect(rectsOverlap(box, z.rect)).toBe(false);
                }
                for (const prevBox of r1Boxes) {
                    expect(rectsOverlap(box, prevBox)).toBe(false);
                }
                r1Boxes.push(box);
            }
            const curR3 = layout.rooms.find((r) => r.threadId === "r3");
            const r3Item = registry.getFurnitureById(room3ItemId);
            expect(r3Item.x).toBeGreaterThan(curR3.rect.x);
            expect(r3Item.x).toBeLessThan(curR3.rect.x + curR3.rect.w);
            expect(r3Item.y).toBeGreaterThan(curR3.rect.y);
            expect(r3Item.y).toBeLessThan(curR3.rect.y + curR3.rect.h);
            const patioItem = registry.getFurnitureById(patioItemId);
            expect(patioItem.x).toBeGreaterThan(layout.newRoomDoor.rect.x);
            expect(patioItem.x).toBeLessThan(layout.newRoomDoor.rect.x + layout.newRoomDoor.rect.w);
        }
    });
    it("prevents cumulative furniture drift and hallway clumping across 100 reshuffles and host disconnects", () => {
        const makeSub = (tid, idx) => ({
            id: `${tid}-s${idx}`,
            parentThreadId: tid,
            childThreadId: `${tid}-c${idx}`,
            title: `Worker ${idx}`,
            role: "Worker",
            status: "running",
            provider: "claude",
            writable: true,
            lastActivity: null,
        });
        const registry = new HostRegistry(null);
        const baseThreads = [
            { ...sampleThreads[0], id: "r1", hostId: "host-a", subagents: [] },
            { ...sampleThreads[1], id: "r2", hostId: "host-b", subagents: [] },
            { ...sampleThreads[0], id: "r3", hostId: "host-a", subagents: [] },
            { ...sampleThreads[1], id: "r4", hostId: "host-b", subagents: [] },
            { ...sampleThreads[0], id: "r5", hostId: "host-a", subagents: [] },
        ];
        let visibleThreads = [...baseThreads];
        const slots = new Map();
        const hostsAdapter = {
            getVisibleThreads: () => visibleThreads,
            getHostSummaries: () => [],
            getUnlockedKeys: () => new Set(),
            getPrivateKeys: () => new Set(),
            getCubicleSeats: () => new Map(),
            getRoomSlots: () => slots,
            setRoomSlot: (key, slot) => {
                slots.set(key, slot);
            },
        };
        const office = new OfficeState(hostsAdapter);
        const rebuild = () => office.rebuildLayout((prev, next) => registry.reanchorFurnitureForLayoutShift(prev, next), registry.getMinHallwayWidth());
        const layout0 = rebuild();
        const r1 = layout0.rooms.find((r) => r.threadId === "r1");
        const h0 = layout0.hallwayRect;
        const wallShelf = registry.placeFurniture("bookshelf", r1.rect.x + 30, r1.rect.y + r1.rect.h - 24, 0, layout0);
        const centerPlant = registry.placeFurniture("plant", r1.rect.x + 210, r1.rect.y + 200, 0, layout0);
        const farSofa = registry.placeFurniture("sofa", h0.x + 1320, h0.y + 26, 0, layout0);
        const slotRow = Array.from({ length: 6 }, (_, i) => registry.placeFurniture("slot_machine", h0.x + 482 + i * 24, h0.y + 17, 0, layout0));
        const initialPositions = new Map();
        for (const item of [wallShelf, centerPlant, farSofa, ...slotRow]) {
            initialPositions.set(item.id, { x: item.x, y: item.y });
        }
        for (let cycle = 0; cycle < 100; cycle += 1) {
            if (cycle % 15 === 0) {
                visibleThreads = [];
            }
            else if (cycle % 7 === 0) {
                visibleThreads = [baseThreads[0]];
            }
            else {
                const subCount = (cycle * 3) % 10;
                visibleThreads = baseThreads.map((t, idx) => idx === 0 ? { ...t, subagents: Array.from({ length: subCount }, (_, s) => makeSub(t.id, s)) } : t);
            }
            const curLayout = rebuild();
            expect(registry.getFurniture().some((item) => item.id === wallShelf.id)).toBe(curLayout.rooms.some((room) => room.id === r1.id));
            const sofaNow = registry.getFurnitureById(farSofa.id);
            expect(sofaNow.x).toBeGreaterThan(1000);
            expect(curLayout.hallwayRect.x + curLayout.hallwayRect.w).toBeGreaterThan(sofaNow.x);
            if (cycle % 15 === 0 || cycle % 7 === 0) {
                expect(sofaNow.x).toBe(initialPositions.get(farSofa.id).x);
                expect(sofaNow.y).toBe(initialPositions.get(farSofa.id).y);
            }
        }
        visibleThreads = [...baseThreads];
        const finalLayout = rebuild();
        const finalR1 = finalLayout.rooms.find((r) => r.threadId === "r1");
        expect(finalR1.rect).toEqual(r1.rect);
        for (const [id, orig] of initialPositions) {
            const now = registry.getFurnitureById(id);
            expect(now.x).toBe(orig.x);
            expect(now.y).toBe(orig.y);
        }
    });
});
