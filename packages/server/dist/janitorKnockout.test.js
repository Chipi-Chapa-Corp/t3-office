import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildOfficeNavGrid, isNavPointWalkable, JANITOR_FALL_MS, JANITOR_ID, JANITOR_KNOCKOUT_MS, JANITOR_RECOVER_MS, WALKS_LIKE_A_PLAYER, } from "@t3-office/protocol";
import { startOfficeServer } from "./index.js";
import { JanitorController } from "./janitorController.js";
import { buildOfficeLayout } from "./layout.js";
import { TestSocket } from "./testSocket.js";
const TICK_MS = 100;
function strokeAt(x, y) {
    return {
        id: "tag",
        authorId: "u1",
        authorName: "Krico",
        color: "#ef4444",
        radius: 0.08,
        surface: "floor",
        nx: 0,
        ny: 1,
        nz: 0,
        points: [
            { x: x * 0.04, y: 0.01, z: y * 0.04 },
            { x: (x + 4) * 0.04, y: 0.01, z: y * 0.04 },
        ],
        timestamp: 0,
    };
}
describe("JanitorController knockout", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });
    function setup(carrier = { at: null }) {
        const layout = buildOfficeLayout([]);
        const hall = layout.hallwayRect;
        const strokes = [strokeAt(hall.x + hall.w / 2, hall.y + hall.h / 2)];
        const erase = vi.fn(() => 0);
        const states = [];
        const janitor = new JanitorController({
            getLayout: () => layout,
            getGraffitiStrokes: () => strokes,
            eraseGraffitiAt: erase,
            onStateChange: (state) => states.push(state),
            releaseFromCarrier: () => {
                const point = carrier.at;
                carrier.at = null;
                return point;
            },
        });
        const run = (ms, until = () => false) => {
            for (let elapsed = 0; elapsed < ms && !until(); elapsed += TICK_MS) {
                vi.advanceTimersByTime(TICK_MS);
                janitor.tick(TICK_MS);
            }
        };
        return { layout, janitor, erase, states, run };
    }
    it("stops all cleaning while unconscious and resumes it with the dropped mop afterwards", () => {
        const { janitor, erase, run } = setup();
        run(60_000, () => erase.mock.calls.length > 0);
        expect(erase).toHaveBeenCalled();
        const knockedAt = janitor.getState();
        janitor.knockOut(0, 200);
        erase.mockClear();
        expect(janitor.getState()).toMatchObject({ phase: "unconscious", holdingMop: false });
        expect(janitor.getState().droppedMop).toMatchObject({ x: knockedAt.x, y: knockedAt.y });
        run(JANITOR_KNOCKOUT_MS);
        expect(janitor.getState().phase).toBe("unconscious");
        run(JANITOR_RECOVER_MS);
        expect(janitor.getState().phase).toBe("recovering");
        expect(erase).not.toHaveBeenCalled();
        run(60_000, () => erase.mock.calls.length > 0);
        expect(erase).toHaveBeenCalled();
        expect(janitor.getState()).toMatchObject({
            holdingMop: true,
            droppedMop: null,
            knockout: null,
        });
    });
    it("can be picked up only after the body has settled on the floor", () => {
        const { janitor, run } = setup();
        expect(janitor.canBePickedUp()).toBe(false);
        janitor.knockOut(0, 300);
        run(300 + JANITOR_FALL_MS - TICK_MS);
        expect(janitor.canBePickedUp()).toBe(false);
        run(TICK_MS);
        expect(janitor.canBePickedUp()).toBe(true);
        expect(janitor.canBeKnockedOut()).toBe(false);
    });
    it("falls out of bed onto walkable floor when hit asleep", () => {
        const { layout, janitor } = setup();
        expect(janitor.getState().phase).toBe("sleeping");
        janitor.knockOut(Math.PI, 200);
        const { x, y, droppedMop } = janitor.getState();
        expect(isNavPointWalkable(buildOfficeNavGrid(layout, [], WALKS_LIKE_A_PLAYER), x, y)).toBe(true);
        expect(droppedMop).toBeNull();
    });
    it("wakes up at the carrier's feet when still being carried", () => {
        const hall = buildOfficeLayout([]).hallwayRect;
        const carrier = {
            at: { x: hall.x + 300, y: Math.round(hall.y + hall.h / 2) },
        };
        const feet = carrier.at;
        const { janitor, run } = setup(carrier);
        janitor.knockOut(0, 0);
        run(JANITOR_KNOCKOUT_MS);
        expect(carrier.at).toBeNull();
        expect(janitor.getState()).toMatchObject({ phase: "recovering", ...feet });
    });
    it("walks back inside after waking up outdoors without crossing walls", () => {
        const { layout, janitor, states, run } = setup();
        const hall = layout.hallwayRect;
        janitor.knockOut(0, 0);
        janitor.putDown({ x: hall.x - 150, y: hall.y - 60 }, 0, 0);
        run(JANITOR_KNOCKOUT_MS);
        states.length = 0;
        run(60_000, () => janitor.getState().holdingMop);
        expect(janitor.getState().holdingMop).toBe(true);
        const grid = buildOfficeNavGrid(layout, [], { includeExterior: true, agentRadius: 2 });
        for (const { x, y } of states) {
            expect(isNavPointWalkable(grid, x, y), `${x},${y}`).toBe(true);
        }
    });
});
describe("knocking out and carrying the janitor", () => {
    const cleanups = [];
    afterEach(async () => {
        for (const cleanup of cleanups.splice(0).reverse())
            await cleanup();
    });
    async function joinOffice(port, name) {
        const socket = await TestSocket.connect(port);
        cleanups.push(() => socket.close());
        socket.send({ type: "join", name });
        const welcome = await socket.waitFor("welcome");
        const moveTo = async (x, y) => {
            socket.send({ type: "move", x, y, facing: "right" });
            await socket.waitFor("avatar_updated", (m) => m.avatar.id === welcome.selfId && m.avatar.x === x && m.avatar.y === y);
        };
        return { socket, welcome, selfId: welcome.selfId, moveTo };
    }
    async function knockOutWithChair(player) {
        const { socket, welcome, moveTo } = player;
        const bed = welcome.layout.janitorRoom.bedRect;
        const x = Math.round(bed.x + bed.w / 2) + 60;
        const y = Math.round(bed.y + bed.h / 2) + 50;
        await moveTo(x, y);
        socket.send({ type: "place_furniture", kind: "armchair", x: x + 20, y, rotation: 0 });
        const sync = await socket.waitFor("furniture_sync", (m) => m.furniture.some((f) => f.kind === "armchair"));
        const chair = sync.furniture.find((f) => f.kind === "armchair");
        socket.send({ type: "pickup_furniture", furnitureId: chair.id });
        await socket.waitFor("avatar_updated", (m) => m.avatar.carriedFurnitureKind === "armchair");
        socket.send({
            type: "throw_furniture",
            targetX: bed.x + bed.w / 2,
            targetY: bed.y + bed.h / 2,
        });
        expect((await socket.waitFor("furniture_thrown")).hitAvatarId).toBe(JANITOR_ID);
        const { janitor } = await socket.waitFor("janitor_updated", (m) => m.janitor.phase === "unconscious");
        await new Promise((r) => setTimeout(r, janitor.knockout.settledAt - Date.now() + 20));
        return janitor;
    }
    async function pickUp({ socket, selfId }) {
        socket.send({ type: "pickup_agent", zoneId: JANITOR_ID });
        await socket.waitFor("avatar_updated", (m) => m.avatar.id === selfId && m.avatar.carriedAgentZoneId === JANITOR_ID);
    }
    async function openOffice() {
        const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
        cleanups.push(() => office.close());
        return office;
    }
    it("lets exactly one of two simultaneous grabbers carry him, and shows it to late joiners", async () => {
        const office = await openOffice();
        const alice = await joinOffice(office.port, "Alice");
        const bob = await joinOffice(office.port, "Bob");
        const body = await knockOutWithChair(alice);
        await bob.moveTo(body.x + 40, body.y);
        alice.socket.send({ type: "pickup_agent", zoneId: JANITOR_ID });
        bob.socket.send({ type: "pickup_agent", zoneId: JANITOR_ID });
        await new Promise((r) => setTimeout(r, 150));
        const late = await joinOffice(office.port, "Late");
        const carriers = late.welcome.avatars.filter((a) => a.carriedAgentZoneId === JANITOR_ID);
        expect(carriers).toHaveLength(1);
        expect(late.welcome.janitor).toMatchObject({
            phase: "unconscious",
            knockout: { wakeAt: body.knockout.wakeAt },
        });
    });
    it("leaves him where the carrier stood when the carrier disconnects, ready for someone else", async () => {
        const office = await openOffice();
        const alice = await joinOffice(office.port, "Alice");
        const bob = await joinOffice(office.port, "Bob");
        await knockOutWithChair(alice);
        await pickUp(alice);
        const hall = alice.welcome.layout.hallwayRect;
        const spot = { x: hall.x + 300, y: Math.round(hall.y + hall.h / 2) };
        await alice.moveTo(spot.x, spot.y);
        await bob.moveTo(spot.x + 40, spot.y);
        alice.socket.close();
        const { janitor } = await bob.socket.waitFor("janitor_updated", (m) => m.janitor.x === spot.x && m.janitor.y === spot.y);
        expect(janitor.phase).toBe("unconscious");
        await new Promise((r) => setTimeout(r, janitor.knockout.settledAt - Date.now() + 20));
        await pickUp(bob);
    });
    it("puts him down where he is thrown but never through a wall", async () => {
        const office = await openOffice();
        const alice = await joinOffice(office.port, "Alice");
        await knockOutWithChair(alice);
        await pickUp(alice);
        const room = alice.welcome.layout.janitorRoom.rect;
        const from = { x: Math.round(room.x + room.w / 2), y: Math.round(room.y + room.h / 2) };
        await alice.moveTo(from.x, from.y);
        alice.socket.send({ type: "throw_agent", targetX: from.x, targetY: from.y - 280 });
        const thrown = await alice.socket.waitFor("agent_thrown", (m) => m.zoneId === JANITOR_ID);
        const { janitor } = await alice.socket.waitFor("janitor_updated", (m) => m.janitor.x === thrown.toX && m.janitor.y === thrown.toY);
        expect(janitor.y).toBeGreaterThan(room.y);
        expect(janitor.y).toBeLessThan(from.y);
        expect(office.office.getAvatar(alice.selfId)?.carriedAgentZoneId).toBeNull();
    });
    it("drops him when the carrier gets stunned", async () => {
        const office = await openOffice();
        const alice = await joinOffice(office.port, "Alice");
        await knockOutWithChair(alice);
        await pickUp(alice);
        const { x, y } = office.office.getAvatar(alice.selfId);
        office.office.stunAvatar(alice.selfId, Date.now() + 2_000);
        const { janitor } = await alice.socket.waitFor("janitor_updated", (m) => Math.hypot(m.janitor.x - x, m.janitor.y - y) < 30);
        expect(janitor.phase).toBe("unconscious");
    });
});
