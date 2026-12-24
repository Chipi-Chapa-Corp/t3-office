import { buildOfficeNavGrid, isNavPointWalkable } from "@t3-office/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findSpotBeside } from "./besidePerson.js";
import { HostRegistry } from "./hostRegistry.js";
import { startOfficeServer } from "./index.js";
import { buildOfficeLayout } from "./layout.js";
import { OfficeState } from "./officeState.js";
import { ASK_REFRESH_MS, AWAY_MS, CALL_PAUSE_MS, LATER_PAUSE_MS, MAX_CALLS_PER_PERSON, QUICK_ANSWER_MS, RobotCalls, SETTLED_MS, UNNOTICED_MS, VISIT_MS, } from "./robotCalls.js";
import { TestSocket } from "./testSocket.js";
const layout = buildOfficeLayout(["a", "b", "c", "d", "e"].map((id) => ({
    id,
    hostId: "host",
    projectId: "project",
    projectName: "project",
    title: `Room ${id}`,
    status: "running",
    updatedAt: "2026-12-24T12:00:00Z",
    model: "model",
    provider: "claude",
    branch: null,
    lastActivity: null,
    subagents: [],
})));
const hall = { x: layout.hallwayRect.x + layout.hallwayRect.w / 2, y: layout.hallwayRect.y + layout.hallwayRect.h / 2 };
const question = (id) => ({
    kind: "question",
    id,
    questions: [{ id: "q", header: "Cache", question: "Where?", options: [], multiSelect: false, allowCustomAnswer: true }],
});
function createPerson(id, at) {
    return { ...new OfficeState(new HostRegistry()).addAvatar({ id, name: id }), ...at };
}
describe("robots that wait for an answer", () => {
    let owner;
    let guest;
    let asks;
    let answers;
    let calls;
    let told;
    let present;
    let now;
    let isRiding;
    const pass = async (ms) => {
        for (const end = now + ms; now < end;) {
            now += 1_000;
            calls.tick(now);
            await Promise.resolve();
            await Promise.resolve();
        }
    };
    const visits = () => calls.list().filter(({ visit }) => visit !== null);
    beforeEach(() => {
        now = 1_000_000;
        owner = createPerson("owner", hall);
        guest = createPerson("guest", { x: hall.x + 200, y: hall.y });
        asks = new Map();
        answers = [];
        told = [];
        present = [owner, guest];
        isRiding = false;
        calls = new RobotCalls({
            layout: () => layout,
            furniture: () => [],
            avatars: () => present,
            ownerOf: () => owner,
            angleOf: () => 0,
            isRiding: () => isRiding,
            listAsks: async (_, threadId) => asks.get(threadId) ?? [],
            answerAsk: async (_, threadId, _askId, given) => {
                asks.delete(threadId);
                answers.push(given);
            },
            tell: async (_, threadId, text) => void told.push(`${threadId} ${text}`),
            onChange: () => { },
        });
    });
    const wait = async (threadId) => {
        asks.set(threadId, [question(threadId)]);
        await calls.notice("host", threadId, 1, now);
    };
    it("raise a hand at once and come over only when nobody noticed", async () => {
        await wait("a");
        expect(calls.list()).toMatchObject([{ personId: "owner", visit: null }]);
        await pass(UNNOTICED_MS - 2_000);
        expect(visits()).toHaveLength(0);
        await pass(3_000);
        expect(visits()).toHaveLength(1);
    });
    it("show what they ask to their person alone", async () => {
        await wait("a");
        expect(calls.asksFor("owner").map(({ ask }) => ask.id)).toEqual(["a"]);
        expect(calls.asksFor("guest")).toEqual([]);
        await expect(calls.answer("guest", "a", { q: "x" })).rejects.toThrow();
        expect(answers).toEqual([]);
    });
    it("come one at a time, the longest waiting first", async () => {
        await wait("b");
        await pass(2_000);
        await wait("a");
        await pass(UNNOTICED_MS + 5_000);
        expect(calls.list()).toHaveLength(2);
        expect(visits()).toHaveLength(1);
        const [visitor] = visits();
        expect(calls.asksFor("owner").find(({ zoneId }) => zoneId === visitor.zoneId)?.ask.id).toBe("b");
        await calls.answer("owner", "b", { q: "x" });
        await pass(2_000);
        expect(calls.list()).toHaveLength(1);
        expect(visits()).toHaveLength(1);
    });
    it("go back when sent away or ignored, keep the hand up and do not come again", async () => {
        await wait("a");
        await pass(UNNOTICED_MS + SETTLED_MS);
        calls.sendBack("owner", "a");
        await pass(VISIT_MS * 2);
        expect(calls.list()).toMatchObject([{ visit: null }]);
        await wait("b");
        await pass(UNNOTICED_MS + VISIT_MS + 5_000);
        expect(calls.list()).toHaveLength(2);
        expect(visits()).toHaveLength(0);
    });
    it("notice an answer given elsewhere", async () => {
        await wait("a");
        await pass(UNNOTICED_MS + SETTLED_MS);
        asks.delete("a");
        await pass(ASK_REFRESH_MS + 1_000);
        expect(calls.list()).toEqual([]);
    });
    it("stay at the desk when their person does not want to be disturbed, rides, is outside or keeps walking", async () => {
        await wait("a");
        owner.doNotDisturb = true;
        await pass(UNNOTICED_MS * 2);
        expect(visits()).toHaveLength(0);
        owner.doNotDisturb = false;
        isRiding = true;
        await pass(UNNOTICED_MS);
        expect(visits()).toHaveLength(0);
        isRiding = false;
        owner.x = -5_000;
        await pass(10_000);
        expect(visits()).toHaveLength(0);
        for (let step = 0; step < 10; step += 1) {
            owner.x = hall.x + step * 20;
            await pass(1_000);
        }
        expect(visits()).toHaveLength(0);
        await pass(SETTLED_MS + 1_000);
        expect(visits()).toHaveLength(1);
        owner.doNotDisturb = true;
        await pass(1_000);
        expect(visits()).toHaveLength(0);
    });
    it("cannot get an approval answered here", async () => {
        asks.set("a", [{ kind: "approval", id: "a", prompt: "pnpm install" }]);
        await calls.notice("host", "a", 1, now);
        await expect(calls.answer("owner", "a", {})).rejects.toThrow("T3 Code");
        expect(calls.list()).toHaveLength(1);
    });
    describe("sent by their agents to a person", () => {
        const callGuest = (threadId = "a") => calls.callPerson({ hostId: "host", threadId, person: { id: "guest", name: "Guest" }, about: "Ship it?", context: "Tests pass.", choices: ["Yes", "No"] }, now);
        const passWith = async (ms) => {
            await vi.advanceTimersByTimeAsync(ms);
            await pass(ms);
        };
        const askId = () => calls.asksFor("guest")[0].ask.id;
        beforeEach(() => {
            vi.useFakeTimers({ now });
        });
        afterEach(() => {
            vi.useRealTimers();
        });
        it("go to that person at once, tell nobody else what about and bring the answer back", async () => {
            const result = callGuest();
            expect(calls.asksFor("owner")).toEqual([]);
            expect(calls.asksFor("guest")[0].ask).toMatchObject({ kind: "call", context: "Tests pass.", questions: [{ question: "Ship it?" }] });
            await pass(SETTLED_MS + 2_000);
            expect(visits()).toMatchObject([{ personId: "guest" }]);
            await expect(calls.answer("owner", askId(), { answer: "No" })).rejects.toThrow();
            await calls.answer("guest", askId(), { answer: "Yes" });
            expect(await result).toEqual({ status: "answered", answer: "Yes" });
            expect(calls.list()).toEqual([]);
            expect(told).toEqual([]);
        });
        it("write a late answer to the agent's thread, once", async () => {
            const result = callGuest();
            await passWith(QUICK_ANSWER_MS);
            expect(await result).toEqual({ status: "waiting" });
            await calls.answer("guest", askId(), { answer: "On Monday" });
            await passWith(1_000);
            expect(told).toEqual([expect.stringMatching(/^a .*Ship it\?.*Guest answered: On Monday$/)]);
        });
        it("say that they were ignored, sent away, not wanted or that the person left", async () => {
            const endings = {
                no_answer: () => pass(VISIT_MS + SETTLED_MS + 5_000),
                later: () => calls.sendBack("guest", askId()),
                do_not_disturb: () => {
                    present = [owner, { ...guest, doNotDisturb: true }];
                    return pass(1_000);
                },
                not_here: () => {
                    present = [owner];
                    return pass(AWAY_MS + 1_000);
                },
            };
            for (const [status, end] of Object.entries(endings)) {
                present = [owner, guest];
                now += LATER_PAUSE_MS;
                vi.setSystemTime(now);
                const result = callGuest();
                await end();
                expect(await result).toEqual({ status });
                expect(calls.list()).toEqual([]);
            }
        });
        it("survive a short reconnect of the person", async () => {
            void callGuest();
            present = [owner];
            await pass(AWAY_MS / 2);
            present = [owner, guest];
            await pass(AWAY_MS - 5_000);
            expect(calls.asksFor("guest")).toHaveLength(1);
        });
        it("do not go out too often, in a crowd, to people who are away or do not want it", async () => {
            void callGuest("a");
            await calls.answer("guest", askId(), { answer: "Yes" });
            expect(await callGuest("a")).toEqual({ status: "too_often", retryInSeconds: CALL_PAUSE_MS / 1_000 });
            now += CALL_PAUSE_MS;
            vi.setSystemTime(now);
            void callGuest("a");
            calls.sendBack("guest", askId());
            expect(await callGuest("a")).toEqual({ status: "too_often", retryInSeconds: LATER_PAUSE_MS / 1_000 });
            expect(await callGuest("nowhere")).toEqual({ status: "no_room" });
            present = [owner, { ...guest, doNotDisturb: true }];
            expect(await callGuest("b")).toEqual({ status: "do_not_disturb" });
            present = [owner];
            expect(await callGuest("b")).toEqual({ status: "not_here" });
            present = [owner, guest];
            const threads = ["b", "c", "d", "e"];
            expect(threads).toHaveLength(MAX_CALLS_PER_PERSON + 1);
            for (const threadId of threads.slice(0, MAX_CALLS_PER_PERSON))
                void callGuest(threadId);
            expect(await callGuest("e")).toEqual({ status: "busy" });
        });
        it("keep the agent's own question to its owner apart from the call", async () => {
            void callGuest("a");
            await calls.notice("host", "a", 0, now);
            await pass(ASK_REFRESH_MS + 1_000);
            expect(calls.asksFor("guest")).toHaveLength(1);
        });
        it("tell waiting agents when the office restarts", async () => {
            const [quick, late] = [callGuest("b"), callGuest("a")];
            calls.answer("guest", askId(), { answer: "Yes" });
            await passWith(QUICK_ANSWER_MS);
            expect([await quick, await late]).toEqual([{ status: "answered", answer: "Yes" }, { status: "waiting" }]);
            await calls.close();
            expect(told).toEqual([expect.stringContaining("restarted")]);
        });
    });
});
describe("the place a visiting robot takes", () => {
    it("is free, beside the person and never in front of them or in a door", () => {
        const grid = buildOfficeNavGrid(layout);
        const doors = layout.rooms.map(({ doorRect }) => doorRect);
        let found = 0;
        for (const { rect } of layout.rooms) {
            for (let x = rect.x + 20; x < rect.x + rect.w; x += 30) {
                for (let y = rect.y + 20; y < rect.y + rect.h; y += 30) {
                    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
                        const spot = findSpotBeside(layout, [], { x, y, angle }, []);
                        if (!spot)
                            continue;
                        found += 1;
                        const dx = spot.x - x;
                        const dy = spot.y - y;
                        expect(isNavPointWalkable(grid, spot.x, spot.y)).toBe(true);
                        expect((dx * Math.sin(angle) + dy * Math.cos(angle)) / Math.hypot(dx, dy)).toBeLessThan(0.01);
                        expect(Math.hypot(dx, dy)).toBeGreaterThan(30);
                        for (const door of doors) {
                            const isInDoor = spot.x > door.x && spot.x < door.x + door.w && spot.y > door.y - 30 && spot.y < door.y + door.h + 30;
                            expect(isInDoor).toBe(false);
                        }
                    }
                }
            }
        }
        expect(found).toBeGreaterThan(100);
    });
});
describe("an office where a robot calls", () => {
    const cleanups = [];
    afterEach(async () => {
        for (const cleanup of cleanups.splice(0).reverse())
            await cleanup();
    });
    it("tells everybody who is called, but only the owner what about, and takes the answer from nobody else", async () => {
        const office = await startOfficeServer({ port: 0, demoMode: true });
        cleanups.push(() => office.close());
        const join = async (name) => {
            const socket = await TestSocket.connect(office.port);
            cleanups.push(() => socket.close());
            socket.send({ type: "join", name });
            return { socket, welcome: await socket.waitFor("welcome") };
        };
        const owner = await join("Sandbox");
        const guest = await join("Guest");
        const [host] = owner.welcome.hosts;
        const threadId = "thread-api-perf";
        owner.socket.send({ type: "send_message", hostId: host.id, threadId, text: "ask me something", mode: "auto" });
        const { asks } = await owner.socket.waitFor("asks_for_you", ({ asks }) => asks.length > 0);
        const { calls } = await guest.socket.waitFor("robot_calls", ({ calls }) => calls.length > 0);
        const zone = owner.welcome.layout.zones.find(({ targetThreadId }) => targetThreadId === threadId);
        expect(calls).toEqual([{ zoneId: zone.id, personId: owner.welcome.selfId, visit: null }]);
        await expect(guest.socket.waitFor("asks_for_you", ({ asks }) => asks.length > 0, 300)).rejects.toThrow();
        const late = await join("Late");
        expect((await late.socket.waitFor("robot_calls")).calls).toEqual(calls);
        const askId = asks[0].ask.id;
        guest.socket.send({ type: "answer_ask", askId, answers: { cache: "On disk" } });
        await guest.socket.waitFor("error");
        owner.socket.send({ type: "answer_ask", askId, answers: { cache: "On disk" } });
        await guest.socket.waitFor("robot_calls", ({ calls }) => calls.length === 0);
        owner.socket.send({ type: "request_thread_messages", hostId: host.id, threadId });
        const { messages } = await owner.socket.waitFor("thread_messages", ({ messages }) => messages.some(({ text }) => text === "On disk"));
        expect(messages.length).toBeGreaterThan(0);
        owner.socket.send({ type: "set_do_not_disturb", active: true });
        const { avatar } = await guest.socket.waitFor("avatar_updated", ({ avatar }) => avatar.id === owner.welcome.selfId && avatar.doNotDisturb);
        expect(avatar.doNotDisturb).toBe(true);
    });
});
