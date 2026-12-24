import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentSpeechQueue, FRESH_AFTER_PAUSE_MS, MAX_PHRASE_LENGTH, MAX_WAITING_PHRASES, MIN_PHRASE_INTERVAL_MS, PHRASE_TTL_MS, } from "./agentSpeechQueue.js";
const PHRASE_MS = 2_000;
const SECOND = 1_000;
const HOST = "host";
class FakeCall {
    playbacks = [];
    roomlessThreads = new Set();
    texts = [];
    connected = true;
    busy = false;
    brokenSpeech = null;
    isConnected() {
        return this.connected;
    }
    isFloorFree() {
        return !this.busy;
    }
    async synthesize(text) {
        if (text === this.brokenSpeech)
            throw new Error("no voice");
        const pcm = new Uint8Array(PHRASE_MS * 192);
        new Int32Array(pcm.buffer).fill(this.texts.push(text));
        return pcm;
    }
    play(pcm, signal) {
        const lengthMs = pcm.byteLength / 192;
        const text = this.texts[new DataView(pcm.buffer, pcm.byteOffset).getInt32(0, true) - 1];
        const playback = {
            text,
            startedAt: Date.now(),
            fromMs: PHRASE_MS - lengthMs,
            stoppedAt: null,
        };
        this.playbacks.push(playback);
        return new Promise((resolve) => {
            const stop = () => {
                clearTimeout(timer);
                playback.stoppedAt = Date.now();
                resolve(Date.now() - playback.startedAt);
            };
            const timer = setTimeout(stop, lengthMs);
            signal.addEventListener("abort", stop);
        });
    }
    get spoken() {
        return this.playbacks.map(({ text }) => text.replace(/^Agent \S+ /, ""));
    }
    get isSilent() {
        return this.playbacks.every(({ stoppedAt }) => stoppedAt !== null);
    }
}
describe("AgentSpeechQueue", () => {
    let call;
    let queue;
    const openQueue = (settingsFile = null) => new AgentSpeechQueue({
        settingsFile,
        call,
        findSpeakingAgent: (_hostId, threadId) => call.roomlessThreads.has(threadId) ? null : { name: threadId, zoneId: `desk-${threadId}` },
        synthesize: (_hostId, text) => call.synthesize(text),
        onChange: () => undefined,
    });
    const say = (threadId, text = `from ${threadId}`) => queue.say(HOST, threadId, text).status;
    const pass = (ms) => vi.advanceTimersByTimeAsync(ms);
    beforeEach(() => {
        vi.useFakeTimers();
        call = new FakeCall();
        queue = openQueue();
        queue.setAllowed(HOST, true);
    });
    afterEach(() => {
        queue.dispose();
        vi.useRealTimers();
    });
    it("speaks in the order of requests, one agent at a time, and says who is speaking", async () => {
        expect(["a", "b", "c"].map((agent) => say(agent))).toEqual(["queued", "queued", "queued"]);
        await pass(15 * SECOND);
        expect(call.playbacks.map(({ text }) => text)).toEqual([
            "Agent a. from a",
            "Agent b. from b",
            "Agent c. from c",
        ]);
        for (const [index, playback] of call.playbacks.slice(1).entries()) {
            expect(playback.startedAt).toBeGreaterThan(call.playbacks[index].stoppedAt);
        }
        expect(queue.getState()).toMatchObject({ speaker: null, waiting: 0, waitingSeconds: 0 });
    });
    it("shows how much speech is waiting", async () => {
        for (const agent of ["a", "b", "c"])
            say(agent, "x".repeat(130));
        await pass(1.5 * SECOND);
        expect(queue.getState()).toMatchObject({ speaker: { name: "a", zoneId: "desk-a" }, waiting: 2, waitingSeconds: 20 });
    });
    it("goes silent at once when paused mid-phrase and continues only after resuming", async () => {
        say("a");
        say("b");
        await pass(2.2 * SECOND);
        expect(call.isSilent).toBe(false);
        queue.setPaused(true);
        expect(call.isSilent).toBe(true);
        await pass(8 * SECOND);
        expect(call.playbacks).toHaveLength(1);
        expect(say("c")).toBe("paused");
        queue.setPaused(false);
        await pass(12 * SECOND);
        expect(call.spoken).toEqual(["from a", "from a", "from b", "from c"]);
        expect(call.playbacks[1].fromMs).toBeGreaterThan(0);
        expect(call.playbacks[1].fromMs).toBeLessThanOrEqual(1_000);
    });
    it("does not pour out what piled up during a long pause", async () => {
        queue.setPaused(true);
        say("old");
        await pass(FRESH_AFTER_PAUSE_MS + SECOND);
        say("new");
        expect(queue.setPaused(false)).toEqual({ droppedAsStale: 1 });
        await pass(10 * SECOND);
        expect(call.spoken).toEqual(["from new"]);
    });
    it("drops phrases that could not be spoken in time", async () => {
        call.busy = true;
        say("a");
        await pass(PHRASE_TTL_MS + SECOND);
        call.busy = false;
        await pass(10 * SECOND);
        expect(call.playbacks).toEqual([]);
    });
    it("yields to people and Вахтёр, then finishes the phrase in silence", async () => {
        call.busy = true;
        say("a");
        await pass(5 * SECOND);
        expect(call.playbacks).toEqual([]);
        call.busy = false;
        await pass(2.2 * SECOND);
        expect(call.isSilent).toBe(false);
        call.busy = true;
        await pass(50);
        expect(call.isSilent).toBe(true);
        await pass(3 * SECOND);
        expect(call.playbacks).toHaveLength(1);
        call.busy = false;
        await pass(5 * SECOND);
        expect(call.spoken).toEqual(["from a", "from a"]);
        expect(call.isSilent).toBe(true);
    });
    it("gives up on a phrase that people keep interrupting", async () => {
        say("a");
        for (let i = 0; i < 10; i += 1) {
            call.busy = false;
            await pass(1.6 * SECOND);
            call.busy = true;
            await pass(SECOND);
        }
        expect(call.playbacks).toHaveLength(4);
        expect(queue.getState().waiting).toBe(0);
    });
    it("limits phrase length, frequency per agent and queue length", async () => {
        queue.setPaused(true);
        expect(say("a", "x".repeat(MAX_PHRASE_LENGTH + 1))).toBe("too_long");
        expect(say("a", "https://example.com")).toBe("empty");
        expect(say("a", "x".repeat(MAX_PHRASE_LENGTH))).toBe("paused");
        expect(queue.say(HOST, "a", "again")).toEqual({ status: "too_often", retryAfterSeconds: 60 });
        for (let i = 1; i < MAX_WAITING_PHRASES; i += 1)
            expect(say(`agent-${i}`)).toBe("paused");
        expect(say("late")).toBe("queue_full");
    });
    it("replaces an agent's outdated phrase that is still waiting", async () => {
        call.busy = true;
        say("a", "tests are running");
        say("b");
        await pass(MIN_PHRASE_INTERVAL_MS);
        say("a", "tests failed");
        call.busy = false;
        await pass(10 * SECOND);
        expect(call.spoken).toEqual(["tests failed", "from b"]);
    });
    it("speaks only with the owner's consent, from a room on the map and into a call", async () => {
        expect(queue.say("other-host", "a", "hi").status).toBe("disabled");
        call.roomlessThreads.add("roomless");
        expect(say("roomless")).toBe("no_room");
        call.connected = false;
        expect(say("a")).toBe("no_call");
        expect(queue.getState().waiting).toBe(0);
    });
    it.each([
        ["its room leaves the map", () => call.roomlessThreads.add("a")],
        ["the owner withdraws consent", () => queue.setAllowed(HOST, false)],
        ["the call ends", () => (call.connected = false)],
    ])("stops an agent mid-phrase when %s", async (_reason, revoke) => {
        say("a");
        await pass(1.6 * SECOND);
        expect(call.isSilent).toBe(false);
        revoke();
        await pass(50);
        expect(call.isSilent).toBe(true);
        expect(queue.getState()).toMatchObject({ speaker: null, waiting: 0 });
    });
    it("moves on when a phrase cannot be synthesized", async () => {
        vi.spyOn(process.stderr, "write").mockReturnValue(true);
        call.brokenSpeech = "Agent a. from a";
        say("a");
        say("b");
        await pass(5 * SECOND);
        expect(call.spoken).toEqual(["from b"]);
        vi.mocked(process.stderr.write).mockRestore();
    });
    it("recognizes agent speech that returns through a microphone, but not a person talking over it", async () => {
        say("a", "Вахтёр снова работает, тесты зелёные");
        await pass(1.6 * SECOND);
        const now = Date.now();
        expect(queue.isOwnVoice(now, "Вахтер снова")).toBe(true);
        expect(queue.isOwnVoice(now, "Вахтёр, останови агентов")).toBe(false);
        await pass(10 * SECOND);
        expect(queue.isOwnVoice(Date.now(), "Вахтёр")).toBe(false);
    });
    it("is off by default and keeps consent and pause across restarts", () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agent-speech-"));
        const file = path.join(dir, "agent-speech.json");
        const first = openQueue(file);
        expect(first.getState()).toMatchObject({ allowedHostIds: [], paused: false });
        first.setAllowed(HOST, true);
        first.setPaused(true);
        expect(openQueue(file).getState()).toMatchObject({ allowedHostIds: [HOST], paused: true });
        fs.rmSync(dir, { recursive: true });
    });
});
