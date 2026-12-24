import { afterEach, describe, expect, it, vi } from "vitest";
import { FakeVoiceCall } from "./discord/fakeVoiceCall.js";
import { startOfficeServer } from "./index.js";
import { TestSocket } from "./testSocket.js";
import { VoiceLevels, loudnessOf } from "./voiceLevels.js";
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
        Client: fakeDiscordClient(original, new Map([["1", "Ann"], ["2", "Bob"]])),
        REST: class {
            setToken() {
                return this;
            }
            async put() { }
        },
    };
});
vi.mock("./discord/localStt.ts", () => ({ transcribeSpeechLocally: async () => "", transcribeTermsLocally: async () => "" }));
const tone = (peak, samples = 960) => new Uint8Array(Int16Array.from({ length: samples }, (_, i) => Math.sin(i / 7) * peak * 32767).buffer);
describe("how loud somebody is", () => {
    afterEach(() => void vi.useRealTimers());
    it("is nothing for silence and grows with the voice up to one", () => {
        expect(loudnessOf(tone(0))).toBe(0);
        const levels = [0.02, 0.08, 0.3, 1].map((peak) => loudnessOf(tone(peak)));
        expect(levels).toEqual([...levels].sort((a, b) => a - b));
        expect(levels[0]).toBeGreaterThan(0);
        expect(levels.at(-1)).toBe(1);
    });
    it("is told as the loudest moment of everyone who spoke, then once that all are quiet, then not at all", () => {
        vi.useFakeTimers();
        const told = [];
        const voices = new VoiceLevels((levels) => told.push(levels));
        for (const peak of [0.05, 0.3, 0.1])
            voices.hear("ann", tone(peak));
        voices.hear("bob", tone(0.05));
        voices.hear("silent", tone(0));
        vi.advanceTimersByTime(5_000);
        expect(told).toEqual([{ ann: loudnessOf(tone(0.3)), bob: loudnessOf(tone(0.05)) }, {}]);
    });
    it("is told at most ten times a second however many frames arrive", () => {
        vi.useFakeTimers();
        let messages = 0;
        const voices = new VoiceLevels(() => (messages += 1));
        for (let ms = 0; ms < 1_000; ms += 20) {
            voices.hear("ann", tone(0.3));
            vi.advanceTimersByTime(20);
        }
        expect(messages).toBeLessThanOrEqual(10);
    });
});
it("somebody talking in the call is seen talking by those who share the call, and by nobody else in the office", async () => {
    const call = new FakeVoiceCall();
    discord.call = call;
    const office = await startOfficeServer({ port: 0, discordBotToken: "test" });
    const enter = async (externalUserId) => {
        const socket = await TestSocket.connect(office.port);
        socket.send({ type: "join", name: externalUserId, externalUserId });
        return { socket, id: (await socket.waitFor("welcome")).selfId };
    };
    const [ann, bob, outsider] = [await enter("discord:1"), await enter("discord:2"), await enter("discord:3")];
    const isOverheard = outsider.socket.waitFor("voice_levels", undefined, 1_500).then(() => true, () => false);
    await call.talk("1", tone(0.4, 600 * 48 * 2));
    const heard = await bob.socket.waitFor("voice_levels");
    expect(heard.levels).toEqual({ [ann.id]: expect.any(Number) });
    expect(heard.levels[ann.id]).toBeGreaterThan(0.3);
    await bob.socket.waitFor("voice_levels", ({ levels }) => Object.keys(levels).length === 0);
    expect(await isOverheard).toBe(false);
    for (const { socket } of [ann, bob, outsider])
        socket.close();
    await office.close();
});
