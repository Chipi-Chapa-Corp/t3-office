import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WebSocket from "ws";
import { ServerMessageSchema } from "@t3-office/protocol";
import { FakeVoiceCall } from "./discord/fakeVoiceCall.js";
import { startOfficeServer } from "./index.js";
import { answerWithTasks, callOfficeTool, listOfficeTools, startFakeT3Host } from "./testMcp.js";
const discord = vi.hoisted(() => ({ call: null }));
vi.mock("@discordjs/voice", async (importOriginal) => ({
    ...(await importOriginal()),
    joinVoiceChannel: () => discord.call,
}));
vi.mock("discord.js", async (importOriginal) => {
    const { fakeDiscordClient } = await import("./discord/fakeVoiceCall.js");
    const original = await importOriginal();
    return {
        ...original,
        Client: fakeDiscordClient(original, new Map([["1", "Alice"]])),
        REST: class {
            setToken() {
                return this;
            }
            async put() { }
        },
    };
});
const TOKEN = "tok-alice";
const PHRASE_MS = 1_500;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function tone(durationMs, channels) {
    const pcm = Buffer.alloc(durationMs * 48 * channels * 2);
    for (let i = 0; i < pcm.length / 2; i += 1) {
        pcm.writeInt16LE(Math.round(Math.sin(Math.floor(i / channels) / 20) * 9_000), i * 2);
    }
    return pcm;
}
describe("agent speech in a voice call", () => {
    let call;
    let t3;
    let office;
    let browser;
    let hostId;
    let messages;
    const send = (message) => browser.send(JSON.stringify(message));
    async function waitFor(find) {
        return vi.waitFor(() => {
            const found = find();
            if (!found)
                throw new Error("not yet");
            return found;
        }, { timeout: 8_000, interval: 20 });
    }
    const useTool = (name, args, token = TOKEN) => callOfficeTool(office.port, name, args, token);
    const speak = async (threadId, text = "Тесты готовы") => (await useTool("office_speak", { threadId, text })).structuredContent;
    const toolNames = (token = TOKEN) => listOfficeTools(office.port, token);
    const isAudible = () => call.audibleSince(Date.now() - 100).length > 0;
    beforeEach(async () => {
        const realFetch = globalThis.fetch;
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => String(input).includes("tts.speech.microsoft.com")
            ? new Response(new Uint8Array(tone(PHRASE_MS, 1)))
            : realFetch(input, init));
        call = new FakeVoiceCall();
        discord.call = call;
        t3 = await startFakeT3Host(TOKEN, answerWithTasks(["room-1", "room-2", "unpinned"]));
        office = await startOfficeServer({
            port: 0,
            allowPrivateHosts: true,
            discordBotToken: "test",
            azureSpeech: { key: "k", region: "r", voice: "v" },
            initialT3Url: `http://127.0.0.1:${t3.port}`,
            initialT3Token: TOKEN,
            initialT3Name: "Alice PC",
            initialT3OwnerName: "Alice",
        });
        messages = [];
        browser = new WebSocket(`ws://127.0.0.1:${office.port}/ws/room`);
        browser.on("message", (raw) => messages.push(ServerMessageSchema.parse(JSON.parse(String(raw)))));
        await new Promise((resolve) => browser.once("open", resolve));
        send({ type: "join", name: "Alice" });
        hostId = await waitFor(() => office.hosts.getHostSummaries().find((host) => host.connected)?.id);
        for (const threadId of ["room-1", "room-2"])
            send({ type: "pin_thread", hostId, threadId });
        await waitFor(() => office.office.getLayout().rooms.length === 2);
    });
    afterEach(async () => {
        browser.close();
        await office.close();
        await t3.close();
        vi.restoreAllMocks();
    });
    const allowSpeech = async () => {
        send({ type: "set_agent_speech_allowed", hostId, allowed: true });
        await waitFor(() => messages.some((m) => m.type === "agent_speech_state" && m.state.allowedHostIds.includes(hostId)));
    };
    it("stays invisible and silent until the host owner turns it on", async () => {
        expect((await toolNames()).filter((name) => /spe(ak|ech)/.test(name))).toEqual([]);
        expect(await speak("room-1")).toMatchObject({ status: "disabled" });
        await pause(2_000);
        expect(call.audibleSince(0)).toEqual([]);
    });
    it("tells newly launched agents about the tool only after the owner turns it on", async () => {
        const launch = () => useTool("office_t3_thread_launch", { hostId, title: "New", message: "Task" });
        await launch();
        await allowSpeech();
        await launch();
        const launches = t3.calls.filter(({ name }) => name === "t3_thread_launch");
        expect(launches.map(({ args }) => String(args.message).includes("office_speak"))).toEqual([false, true]);
    });
    it("lets only agents of the consenting owner's rooms speak, locked or not", async () => {
        await allowSpeech();
        expect(await toolNames()).toContain("office_speak");
        expect(await toolNames("stranger")).not.toContain("office_speak");
        expect(await speak("unpinned")).toMatchObject({ status: "no_room" });
        expect((await useTool("office_speak", { threadId: "room-1", text: "hi" }, "stranger")).isError).toBe(true);
        expect((await useTool("office_speech_pause", { paused: false })).isError).toBe(true);
        expect(await speak("room-1")).toMatchObject({
            status: "queued",
            queue: { paused: false, speakingNow: null, waitingPhrases: 1 },
        });
    });
    it("plays phrases one after another, is cut off by a person and by the pause button, and resumes", async () => {
        await allowSpeech();
        await speak("room-1");
        await speak("room-2");
        await waitFor(isAudible);
        const speaking = messages.findLast((m) => m.type === "agent_speech_state");
        const desk = office.office.getLayout().zones.find((zone) => zone.id === speaking?.state.speaker?.zoneId);
        expect(desk).toMatchObject({ kind: "main_desk", threadId: "room-1" });
        await call.talk("1", tone(400, 2));
        expect(isAudible()).toBe(false);
        await waitFor(isAudible);
        send({ type: "set_agent_speech_paused", paused: true });
        await waitFor(() => messages.some((m) => m.type === "agent_speech_state" && m.state.paused));
        const pausedAt = Date.now();
        await pause(2_500);
        expect(call.audibleSince(pausedAt + 60)).toEqual([]);
        expect((await useTool("office_speech_queue", {})).structuredContent).toMatchObject({
            paused: true,
            speakingNow: null,
            waitingPhrases: 2,
        });
        send({ type: "set_agent_speech_paused", paused: false });
        const resumedAt = Date.now();
        await waitFor(() => {
            const last = messages.findLast((m) => m.type === "agent_speech_state");
            return last?.state.waiting === 0 && last.state.speaker === null;
        });
        const afterResume = call.audibleSince(resumedAt);
        const gaps = afterResume.slice(1).filter((frame, index) => frame.at - afterResume[index].at > 1_000);
        expect(gaps).toHaveLength(1);
        expect(afterResume.length * 20).toBeGreaterThan(PHRASE_MS);
    });
});
