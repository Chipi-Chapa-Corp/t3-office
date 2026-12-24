import { describe, expect, it, vi } from "vitest";
import prism from "prism-media";
import { cleanTextForSpeech, computePcm16Rms, downsample48kStereoTo16kMono, generateIntercomChimePcm48kStereo, } from "./audioPcm.js";
import { VakhterHotwordAccumulator, isBargeInCancel, isTrivialFillerPayload, isVakhterThreadTitle, vakhterThreadTitle, } from "./hotwords.js";
import { VakhterSession } from "./vakhterSession.js";
import { OFFICE_BRIEFING } from "../officeBriefing.js";
import { VoiceRouter } from "../voiceRouter.js";
import { countHumansInVoiceChannel, PerSpeakerDictationRouter } from "./voiceBot.js";
function makeLoudPcm16(durationMs, sampleRate = 16_000) {
    const samples = Math.floor((sampleRate * durationMs) / 1000);
    const out = new Uint8Array(samples * 2);
    const view = new DataView(out.buffer);
    for (let i = 0; i < samples; i += 1) {
        const val = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 12_000);
        view.setInt16(i * 2, val, true);
    }
    return out;
}
describe("VakhterHotwordAccumulator", () => {
    it("handles a single-breath Russian command with wake and send words", () => {
        const acc = new VakhterHotwordAccumulator();
        const res = acc.ingest({
            speakerId: "u1",
            speakerName: "Artem",
            text: "Вахтёр, посмотри что в чате с wearos, сколько времени осталось? Приём!",
            timestamp: 1000,
        });
        expect(res).toEqual({
            action: "submit",
            prompt: "[Artem]: посмотри что в чате с wearos, сколько времени осталось",
            displayCommand: "посмотри что в чате с wearos, сколько времени осталось",
        });
        expect(acc.isListening).toBe(false);
    });
    it("accumulates multi-speaker utterances until приём", () => {
        const acc = new VakhterHotwordAccumulator();
        expect(acc.ingest({
            speakerId: "u1",
            speakerName: "Artem",
            text: "просто болтаем про погоду",
            timestamp: 100,
        })).toEqual({ action: "ignore" });
        expect(acc.ingest({
            speakerId: "u1",
            speakerName: "Artem",
            text: "короче, вахтер скажи агенту по auth переделать middleware",
            timestamp: 200,
        })).toEqual({
            action: "wake",
            transcript: "скажи агенту по auth переделать middleware",
        });
        expect(acc.ingest({
            speakerId: "u2",
            speakerName: "Vasya",
            text: "и пусть тесты не трогает",
            timestamp: 300,
        })).toEqual({
            action: "append",
            transcript: "[Artem]: скажи агенту по auth переделать middleware [Vasya]: и пусть тесты не трогает",
        });
        const submit = acc.ingest({
            speakerId: "u1",
            speakerName: "Artem",
            text: "приём",
            timestamp: 400,
        });
        expect(submit).toEqual({
            action: "submit",
            prompt: "[Artem]: скажи агенту по auth переделать middleware\n[Vasya]: и пусть тесты не трогает",
            displayCommand: "[Artem]: скажи агенту по auth переделать middleware [Vasya]: и пусть тесты не трогает",
        });
    });
    it("cancels cleanly on отбой or empty wake+send", () => {
        const acc = new VakhterHotwordAccumulator();
        acc.ingest({ speakerId: "u1", speakerName: "Artem", text: "вахтер эээ", timestamp: 1 });
        expect(acc.ingest({ speakerId: "u1", speakerName: "Artem", text: "отбой", timestamp: 2 })).toEqual({ action: "cancel" });
        expect(acc.isListening).toBe(false);
        expect(acc.ingest({
            speakerId: "u1",
            speakerName: "Artem",
            text: "вахтёр приём",
            timestamp: 3,
        })).toEqual({ action: "cancel" });
    });
    it("wakes on офис without false-triggering on oblique forms or casual office mentions", () => {
        const acc = new VakhterHotwordAccumulator();
        for (const casual of [
            "мы сегодня сидим в офисе и пишем код",
            "Ребята, как вам этот офис приём?",
            "Кто куда он ушел, подожди, а это что за новый офис?",
            "я почти в офис запрыгнул",
            "Вот ну я вот тут имею в виду вахтёром или что? Ну вот да.",
            "поговори потом с вахтёром про это",
        ]) {
            expect(acc.ingest({
                speakerId: "u1",
                speakerName: "Artem",
                text: casual,
                timestamp: 100,
            })).toEqual({ action: "ignore" });
        }
        expect(acc.ingest({
            speakerId: "u1",
            speakerName: "Artem",
            text: "В актёр проверь статус, приём",
            timestamp: 150,
        })).toEqual({
            action: "submit",
            prompt: "[Artem]: проверь статус",
            displayCommand: "проверь статус",
        });
        expect(acc.ingest({
            speakerId: "u1",
            speakerName: "Artem",
            text: "Эй, офис, проверь статус агентов, приём",
            timestamp: 200,
        })).toEqual({
            action: "submit",
            prompt: "[Artem]: проверь статус агентов",
            displayCommand: "проверь статус агентов",
        });
        expect(isBargeInCancel("стоп")).toBe(true);
        expect(isBargeInCancel("офис отбой")).toBe(true);
        expect(isBargeInCancel("тихо")).toBe(true);
        expect(isBargeInCancel("я хочу стоп кран нажать в поезде")).toBe(false);
        expect(isTrivialFillerPayload("Блядь.")).toBe(true);
        expect(isTrivialFillerPayload("дело, блядь")).toBe(true);
        expect(isTrivialFillerPayload("проверь статус")).toBe(false);
        expect(vakhterThreadTitle("Artem")).toBe("Вахтёр — Artem");
        expect(isVakhterThreadTitle("Вахтёр — Artem")).toBe(true);
        expect(isVakhterThreadTitle("Вахтёр (Artem)")).toBe(true);
        expect(isVakhterThreadTitle("Обычный чат")).toBe(false);
    });
});
describe("audioPcm DSP helpers", () => {
    it("downsamples 48k stereo to 16k mono accurately", () => {
        const frames = 9;
        const pcm48 = new Uint8Array(frames * 4);
        const view = new DataView(pcm48.buffer);
        for (let i = 0; i < frames; i += 1) {
            view.setInt16(i * 4, 1000, true);
            view.setInt16(i * 4 + 2, 3000, true);
        }
        const mono16 = downsample48kStereoTo16kMono(pcm48);
        expect(mono16.byteLength).toBe(3 * 2);
        const outView = new DataView(mono16.buffer);
        expect(outView.getInt16(0, true)).toBe(2000);
        expect(outView.getInt16(2, true)).toBe(2000);
        expect(outView.getInt16(4, true)).toBe(2000);
    });
    it("generates audible chimes and cleans markdown for speech", () => {
        const chime = generateIntercomChimePcm48kStereo("wake");
        expect(chime.byteLength).toBeGreaterThan(10_000);
        expect(computePcm16Rms(chime)).toBeGreaterThan(0.01);
        const cleaned = cleanTextForSpeech("Готово! Я написал агенту **WearOS** (см. `packages/app.ts` и https://example.com).\n```ts\nconst x = 1;\n```\nОсталось около двух минут.");
        expect(cleaned).not.toContain("**");
        expect(cleaned).not.toContain("https://");
        expect(cleaned).not.toContain("const x = 1");
        expect(cleaned).toContain("Готово!");
        expect(cleaned).toContain("Осталось около двух минут.");
    });
});
describe("VakhterSession end-to-end orchestration", () => {
    it("serializes per-speaker STT, launches T3 thread, and speaks synthesized reply", async () => {
        const transcripts = [
            "вахтер посмотри что в чате с wearos",
            "сколько времени осталось приём",
        ];
        let sttActive = 0;
        let maxConcurrentStt = 0;
        const messages = [];
        let threadStatus = "idle";
        const fakeAdapter = {
            id: "host-1",
            name: "Local Sele",
            ownerName: "Artem",
            mode: "direct",
            launchThread: vi.fn(async () => {
                threadStatus = "running";
                setTimeout(() => {
                    messages.push({
                        id: "a1",
                        role: "assistant",
                        author: "assistant",
                        text: "Агент WearOS уже почти закончил, **осталось минуты две**.",
                        createdAt: new Date().toISOString(),
                        attachments: [],
                        toolName: null,
                        status: "completed",
                    });
                    threadStatus = "idle";
                }, 25);
                return "thread-vakhter-1";
            }),
            sendMessage: vi.fn(async () => { }),
            settleThread: vi.fn(async () => { }),
            archiveThread: vi.fn(async () => { }),
            unarchiveThread: vi.fn(async () => { }),
            readThread: vi.fn(async () => ({
                messages: [...messages],
                subagents: [],
                activity: [],
                devices: [],
                standSummary: { mediaCount: 0, browserTabCount: 0, deviceCount: 0, stands: [] },
                threadStatus,
                threadConfig: null, pendingRequestCount: 0,
            })),
            synthesizeSpeech: vi.fn(async () => ({
                mimeType: "audio/mpeg",
                bytes: new Uint8Array([0x49, 0x44, 0x33]),
            })),
        };
        const hostSummary = {
            id: "host-1",
            name: "Local Sele",
            ownerName: "Artem",
            mode: "direct",
            connected: true,
            enabled: true,
            speechAvailable: true,
            localSpeechReady: true,
            ttsAvailable: true,
            projects: [],
            providers: [],
            threadsCount: 1,
            lastError: null,
        };
        const playedAudio = [];
        const playedChimes = [];
        const phases = [];
        const session = new VakhterSession({
            enabled: true,
            transcribeTerms: async () => "",
            transcribeSpeech: vi.fn(async () => {
                sttActive += 1;
                maxConcurrentStt = Math.max(maxConcurrentStt, sttActive);
                await new Promise((r) => setTimeout(r, 15));
                sttActive -= 1;
                return transcripts.shift() ?? "";
            }),
            hosts: {
                getHostSummaries: () => [hostSummary],
                getAdapter: (id) => (id === "host-1" ? fakeAdapter : null),
            },
            pollIntervalMs: 15,
            listenTimeoutMs: 5_000,
            onStatusChange: (status) => {
                phases.push(status.phase);
            },
        });
        session.attachChannel({
            guildId: "g1",
            channelName: "Dev Call",
            output: {
                playEncodedAudio: async (bytes) => {
                    playedAudio.push(bytes);
                },
                playChime: async (kind) => {
                    playedChimes.push(kind);
                },
            },
        });
        session.enqueueUtterance({
            speakerId: "u1",
            speakerName: "Artem",
            pcm16: makeLoudPcm16(400),
            startedAt: 100,
            speechEndedAt: Date.now(),
        });
        session.enqueueUtterance({
            speakerId: "u1",
            speakerName: "Artem",
            pcm16: makeLoudPcm16(400),
            startedAt: 150,
            speechEndedAt: Date.now(),
        });
        await vi.waitFor(() => {
            expect(playedAudio.length).toBe(1);
        });
        expect(maxConcurrentStt).toBe(1);
        expect(fakeAdapter.launchThread).toHaveBeenCalledTimes(1);
        expect(fakeAdapter.synthesizeSpeech).toHaveBeenCalledWith("Агент WearOS уже почти закончил, осталось минуты две.");
        expect(playedChimes).toEqual(["wake", "ack"]);
        expect(phases).toContain("listening");
        expect(phases).toContain("thinking");
        expect(phases).toContain("speaking");
        expect(session.getStatus().phase).toBe("idle");
        expect(session.getStatus().threadId).toBe("thread-vakhter-1");
        expect(fakeAdapter.archiveThread).not.toHaveBeenCalled();
        session.dispose();
    });
    it("falls back to another TTS-capable host and then local fallback TTS when primary host lacks TTS", async () => {
        const messages = [];
        let threadStatus = "idle";
        const sttHost = {
            id: "host-stt",
            name: "STT Only",
            ownerName: "Artem",
            mode: "direct",
            launchThread: vi.fn(async () => {
                threadStatus = "running";
                setTimeout(() => {
                    messages.push({
                        id: "a1",
                        role: "assistant",
                        author: "assistant",
                        text: "Всё работает отлично.",
                        createdAt: new Date().toISOString(),
                        attachments: [],
                        toolName: null,
                        status: "completed",
                    });
                    threadStatus = "idle";
                }, 15);
                return "thread-1";
            }),
            sendMessage: vi.fn(async () => { }),
            settleThread: vi.fn(async () => { }),
            archiveThread: vi.fn(async () => { }),
            unarchiveThread: vi.fn(async () => { }),
            readThread: vi.fn(async () => ({
                messages: [...messages],
                subagents: [],
                activity: [],
                devices: [],
                standSummary: { mediaCount: 0, browserTabCount: 0, deviceCount: 0, stands: [] },
                threadStatus,
                threadConfig: null, pendingRequestCount: 0,
            })),
            synthesizeSpeech: vi.fn(async () => {
                throw new Error("T3 host does not expose local voice synthesis");
            }),
        };
        const ttsHost = {
            id: "host-tts",
            name: "TTS Host",
            ownerName: "Vasya",
            mode: "direct",
            synthesizeSpeech: vi.fn(async () => ({
                mimeType: "audio/mpeg",
                bytes: new Uint8Array([0x49, 0x44, 0x33, 0x01]),
            })),
        };
        const summaries = [
            {
                id: "host-stt",
                name: "STT Only",
                ownerName: "Artem",
                mode: "direct",
                connected: true,
                enabled: true,
                speechAvailable: true,
                localSpeechReady: true,
                ttsAvailable: false,
                projects: [],
                providers: [],
                threadsCount: 1,
                lastError: null,
            },
            {
                id: "host-tts",
                name: "TTS Host",
                ownerName: "Vasya",
                mode: "direct",
                connected: true,
                enabled: true,
                speechAvailable: false,
                localSpeechReady: false,
                ttsAvailable: true,
                projects: [],
                providers: [],
                threadsCount: 0,
                lastError: null,
            },
        ];
        const played = [];
        const fallbackSynthesizeSpeech = vi.fn(async () => ({
            mimeType: "audio/wav",
            bytes: new Uint8Array([0x52, 0x49, 0x46, 0x46]),
        }));
        const session = new VakhterSession({
            enabled: true,
            transcribeTerms: async () => "",
            transcribeSpeech: vi.fn(async () => "вахтер проверь статус прием"),
            hosts: {
                getHostSummaries: () => summaries,
                getAdapter: (id) => (id === "host-stt" ? sttHost : id === "host-tts" ? ttsHost : null),
            },
            pollIntervalMs: 10,
            fallbackSynthesizeSpeech,
        });
        session.attachChannel({
            guildId: "g1",
            channelName: "Dev Call",
            output: {
                playEncodedAudio: async (bytes, mimeType) => {
                    played.push({ bytes, mimeType });
                },
                playChime: async () => { },
            },
        });
        session.enqueueUtterance({
            speakerId: "u1",
            speakerName: "Artem",
            pcm16: makeLoudPcm16(400),
            startedAt: 100,
            speechEndedAt: Date.now(),
        });
        await vi.waitFor(() => {
            expect(played.length).toBe(1);
            expect(session.getStatus().phase).toBe("idle");
        });
        expect(ttsHost.synthesizeSpeech).toHaveBeenCalledWith("Всё работает отлично.");
        expect(played[0]?.mimeType).toBe("audio/mpeg");
        expect(fallbackSynthesizeSpeech).not.toHaveBeenCalled();
        ttsHost.synthesizeSpeech = vi.fn(async () => {
            throw new Error("T3 cloud TTS down");
        });
        sttHost.sendMessage = vi.fn(async () => {
            threadStatus = "running";
            setTimeout(() => {
                messages.push({
                    id: "a2",
                    role: "assistant",
                    author: "assistant",
                    text: "Переключился на локальный голос.",
                    createdAt: new Date().toISOString(),
                    attachments: [],
                    toolName: null,
                    status: "completed",
                });
                threadStatus = "idle";
            }, 15);
        });
        session.enqueueUtterance({
            speakerId: "u1",
            speakerName: "Artem",
            pcm16: makeLoudPcm16(400),
            startedAt: 200,
            speechEndedAt: Date.now(),
        });
        await vi.waitFor(() => {
            expect(played.length).toBe(2);
            expect(session.getStatus().phase).toBe("idle");
        });
        expect(fallbackSynthesizeSpeech).toHaveBeenCalledWith("Переключился на локальный голос.");
        expect(played[1]?.mimeType).toBe("audio/wav");
        expect(sttHost.archiveThread).not.toHaveBeenCalled();
        session.updateChannelName("Moved Room");
        expect(session.getStatus().connected).toBe(true);
        expect(session.getStatus().channelName).toBe("Moved Room");
        session.dispose();
    });
    it("reuses one canonical Vakhter thread across text and voice commands without duplicate titles or archive churn", async () => {
        const messages = [];
        let threadStatus = "idle";
        const adapter = {
            id: "host-1",
            name: "Local Sele",
            ownerName: "Artem",
            mode: "direct",
            launchThread: vi.fn(async () => {
                threadStatus = "running";
                setTimeout(() => {
                    messages.push({
                        id: "a1",
                        role: "assistant",
                        author: "assistant",
                        text: "Готово!",
                        createdAt: new Date().toISOString(),
                        attachments: [],
                        toolName: null,
                        status: "completed",
                    });
                    threadStatus = "idle";
                }, 15);
                return "thread-text-1";
            }),
            sendMessage: vi.fn(async () => {
                threadStatus = "running";
                setTimeout(() => {
                    messages.push({
                        id: "a2",
                        role: "assistant",
                        author: "assistant",
                        text: "Принято.",
                        createdAt: new Date().toISOString(),
                        attachments: [],
                        toolName: null,
                        status: "completed",
                    });
                    threadStatus = "idle";
                }, 15);
            }),
            readThread: vi.fn(async () => ({
                messages: [...messages],
                subagents: [],
                activity: [],
                devices: [],
                standSummary: { mediaCount: 0, browserTabCount: 0, deviceCount: 0, stands: [] },
                threadStatus,
                threadConfig: null, pendingRequestCount: 0,
            })),
            settleThread: vi.fn(async () => { }),
            archiveThread: vi.fn(async () => { }),
            unarchiveThread: vi.fn(async () => { }),
        };
        const hostSummary = {
            id: "host-1",
            name: "Local Sele",
            ownerName: "Artem",
            mode: "direct",
            connected: true,
            enabled: true,
            speechAvailable: false,
            localSpeechReady: false,
            ttsAvailable: false,
            projects: [],
            providers: [],
            threadsCount: 0,
            lastError: null,
        };
        const session = new VakhterSession({
            enabled: true,
            hosts: {
                getHostSummaries: () => [hostSummary],
                getAdapter: (id) => (id === "host-1" ? adapter : null),
            },
            pollIntervalMs: 10,
        });
        const first = await session.sendTextCommand("Artem", "Что делают агенты?");
        expect(first).toEqual({ hostId: "host-1", threadId: "thread-text-1" });
        expect(vi.mocked(adapter.launchThread).mock.calls[0][0].title).toBe("Вахтёр — Artem");
        expect(vi.mocked(adapter.launchThread).mock.calls[0][0].message).not.toContain(OFFICE_BRIEFING);
        const second = await session.sendTextCommand("Artem", "А по подробнее?");
        expect(second).toEqual({ hostId: "host-1", threadId: "thread-text-1" });
        expect(adapter.launchThread).toHaveBeenCalledTimes(1);
        expect(adapter.archiveThread).not.toHaveBeenCalled();
        const prompts = [
            vi.mocked(adapter.launchThread).mock.calls[0][0].message,
            vi.mocked(adapter.sendMessage).mock.calls[0][1],
        ].map((text, index) => ({ ...messages[index], role: "user", text }));
        expect(session.chatMessages(first.hostId, first.threadId, prompts).map((m) => m.text)).toEqual([
            "[Artem]: Что делают агенты?",
            "[Artem]: А по подробнее?",
        ]);
        expect(session.chatMessages(first.hostId, "another-thread", prompts)).toEqual(prompts);
        session.dispose();
    });
});
describe("Discord voice resilience", () => {
    it("counts uncached human voice states accurately without GuildMembers intent", () => {
        const voiceStates = [
            { id: "bot-self", channelId: "ch-1", member: { user: { bot: true } } },
            { id: "other-bot", channelId: "ch-1", member: { user: { bot: true } } },
            { id: "uncached-human", channelId: "ch-1", member: null },
            { id: "other-channel-human", channelId: "ch-2", member: null },
        ];
        expect(countHumansInVoiceChannel(voiceStates, "ch-1", "bot-self")).toBe(1);
        expect(countHumansInVoiceChannel(voiceStates, "ch-3", "bot-self")).toBe(0);
    });
    it("handles concurrent prism Opus encoders and decoders without WASM heap corruption", () => {
        const encoders = Array.from({ length: 8 }, () => new prism.opus.Encoder({ rate: 48_000, channels: 2, frameSize: 960 }));
        const decoders = Array.from({ length: 8 }, () => new prism.opus.Decoder({ rate: 48_000, channels: 2, frameSize: 960 }));
        const pcm = Buffer.alloc(960 * 4);
        for (let i = 0; i < 960; i += 1) {
            const sample = Math.round(Math.sin((2 * Math.PI * 440 * i) / 48_000) * 14_000);
            pcm.writeInt16LE(sample, i * 4);
            pcm.writeInt16LE(sample, i * 4 + 2);
        }
        try {
            for (let round = 0; round < 5; round += 1) {
                for (let i = 0; i < encoders.length; i += 1) {
                    const encoded = encoders[i]._encode(pcm);
                    const decoded = decoders[i]._decode(encoded);
                    expect(decoded.byteLength).toBe(960 * 4);
                }
            }
        }
        finally {
            for (const enc of encoders)
                enc.destroy();
            for (const dec of decoders)
                dec.destroy();
        }
    });
    it("isolates simultaneous per-speaker dictation streams without cross-talk or stealing non-dictating speakers", () => {
        const router = new PerSpeakerDictationRouter();
        const userAChunks = [];
        const userBChunks = [];
        let endedA = 0;
        let endedB = 0;
        const stopA = router.register("user-a", {
            onPcm16: (c) => userAChunks.push(c),
            onEnded: () => {
                endedA += 1;
            },
        });
        router.register("user-b", {
            onPcm16: (c) => userBChunks.push(c),
            onEnded: () => {
                endedB += 1;
            },
        });
        const pcm48A = new Uint8Array(960 * 4);
        const viewA = new DataView(pcm48A.buffer);
        for (let i = 0; i < 960; i += 1) {
            viewA.setInt16(i * 4, 8000, true);
            viewA.setInt16(i * 4 + 2, 8000, true);
        }
        const pcm48B = new Uint8Array(960 * 4);
        const viewB = new DataView(pcm48B.buffer);
        for (let i = 0; i < 960; i += 1) {
            viewB.setInt16(i * 4, -12000, true);
            viewB.setInt16(i * 4 + 2, -12000, true);
        }
        expect(router.routePcm48kStereo("user-a", pcm48A)).toBe(true);
        expect(router.routePcm48kStereo("user-b", pcm48B)).toBe(true);
        expect(router.routePcm48kStereo("user-c", pcm48A)).toBe(false);
        expect(userAChunks).toHaveLength(1);
        expect(userBChunks).toHaveLength(1);
        expect(new DataView(userAChunks[0].buffer).getInt16(0, true)).toBe(8000);
        expect(new DataView(userBChunks[0].buffer).getInt16(0, true)).toBe(-12000);
        stopA();
        expect(router.has("user-a")).toBe(false);
        expect(router.has("user-b")).toBe(true);
        expect(router.routePcm48kStereo("user-a", pcm48A)).toBe(false);
        expect(router.routePcm48kStereo("user-b", pcm48B)).toBe(true);
        expect(userAChunks).toHaveLength(1);
        expect(userBChunks).toHaveLength(2);
        router.clearAll();
        expect(endedA).toBe(0);
        expect(endedB).toBe(1);
        expect(router.has("user-b")).toBe(false);
    });
    it("buffers early PCM16 chunks and finishes cleanly if stopSession arrives before startVoiceStream resolves", async () => {
        const receivedChunks = [];
        let finishedCount = 0;
        let abortedCount = 0;
        let resolveStream;
        let savedCallbacks = null;
        const fakeHosts = {
            resolveVoiceHost: () => ({
                id: "host-1",
                startVoiceStream: (cbs) => {
                    savedCallbacks = cbs;
                    return new Promise((resolve) => {
                        resolveStream = resolve;
                    });
                },
            }),
        };
        const router = new VoiceRouter(fakeHosts);
        const transcripts = [];
        const startPromise = router.startSession({
            speakerId: "sock-1",
            personalHostId: "host-1",
            zoneHostId: null,
            zoneId: null,
            emitter: {
                onTranscript: (p) => transcripts.push({ committed: p.committed, final: p.final }),
                onStateChanged: () => undefined,
            },
        });
        router.feedPcm16("sock-1", new Uint8Array([1, 2, 3, 4]));
        router.stopSession("sock-1");
        resolveStream({
            feedPcm16: (c) => receivedChunks.push(c),
            finish: () => {
                finishedCount += 1;
                savedCallbacks?.onFinished("быстрая фраза");
            },
            abort: () => {
                abortedCount += 1;
            },
        });
        const started = await startPromise;
        expect(started).toBe(true);
        expect(receivedChunks).toHaveLength(1);
        expect(Array.from(receivedChunks[0])).toEqual([1, 2, 3, 4]);
        expect(finishedCount).toBe(1);
        expect(abortedCount).toBe(0);
        expect(transcripts).toEqual([{ committed: "быстрая фраза", final: true }]);
    });
    it("does not cut off listening while a speaker is actively talking and prewarms TTS before thread status settles", async () => {
        let pollCount = 0;
        const synthCalls = [];
        const played = [];
        const transcripts = [
            "офис сделай первую часть",
            "и еще вторую часть",
            "офис сделай первую часть и еще вторую часть",
        ];
        const fakeAdapter = {
            id: "host-fast",
            name: "Fast Host",
            ownerName: "Artem",
            mode: "direct",
            launchThread: vi.fn(async () => "thread-fast-1"),
            sendMessage: vi.fn(async () => undefined),
            settleThread: vi.fn(async () => undefined),
            archiveThread: vi.fn(async () => undefined),
            unarchiveThread: vi.fn(async () => undefined),
            readThread: vi.fn(async () => ({
                messages: [],
                subagents: [],
                activity: [],
                devices: [],
                standSummary: { mediaCount: 0, browserTabCount: 0, deviceCount: 0, stands: [] },
                threadStatus: "completed",
                threadConfig: null, pendingRequestCount: 0,
            })),
            readThreadLatest: vi.fn(async () => {
                pollCount += 1;
                return {
                    messages: [
                        {
                            id: "asst-1",
                            role: "assistant",
                            author: "assistant",
                            text: "Готово, всё сделано быстро.",
                            createdAt: new Date().toISOString(),
                            attachments: [],
                            toolName: null,
                            status: "completed",
                        },
                    ],
                    threadStatus: (pollCount < 3 ? "running" : "completed"),
                };
            }),
            synthesizeSpeech: vi.fn(async (text) => {
                synthCalls.push(text);
                return { mimeType: "audio/mpeg", bytes: new Uint8Array([0x49, 0x44, 0x33, 0x09]) };
            }),
        };
        const session = new VakhterSession({
            enabled: true,
            transcribeTerms: async () => "",
            transcribeSpeech: vi.fn(async () => transcripts.shift()),
            hosts: {
                getHostSummaries: () => [
                    {
                        id: "host-fast",
                        name: "Fast Host",
                        ownerName: "Artem",
                        mode: "direct",
                        connected: true,
                        enabled: true,
                        speechAvailable: true,
                        localSpeechReady: true,
                        ttsAvailable: true,
                        projects: [],
                        providers: [],
                        threadsCount: 0,
                        lastError: null,
                    },
                ],
                getAdapter: () => fakeAdapter,
            },
            listenTimeoutMs: 60,
            pollIntervalMs: 15,
        });
        session.attachChannel({
            guildId: "g1",
            channelName: "Dev",
            output: {
                playEncodedAudio: async (bytes) => {
                    played.push(bytes);
                },
                playChime: async () => undefined,
            },
        });
        session.setAudioBuffering("u1", "Artem", true);
        session.enqueueUtterance({
            speakerId: "u1",
            speakerName: "Artem",
            pcm16: makeLoudPcm16(400),
            startedAt: 100,
            speechEndedAt: Date.now(),
        });
        await new Promise((r) => setTimeout(r, 120));
        expect(fakeAdapter.launchThread).not.toHaveBeenCalled();
        session.enqueueUtterance({
            speakerId: "u1",
            speakerName: "Artem",
            pcm16: makeLoudPcm16(400),
            startedAt: 220,
            speechEndedAt: Date.now(),
        });
        session.setAudioBuffering("u1", "Artem", false);
        await vi.waitFor(() => {
            expect(played.length).toBe(1);
        });
        expect(fakeAdapter.launchThread).toHaveBeenCalledTimes(1);
        const launchedMsg = fakeAdapter.launchThread.mock.calls[0][0]
            .message;
        expect(launchedMsg).toContain("сделай первую часть");
        expect(launchedMsg).toContain("и еще вторую часть");
        expect(synthCalls).toEqual(["Готово, всё сделано быстро."]);
        session.dispose();
    });
    it("keeps listen timer paused while audio frames are buffering even if Discord speaking flag dropped", async () => {
        const sttTexts = ["офис первая половина фразы", "вторая половина фразы"];
        let sttIdx = 0;
        const fakeAdapter = {
            id: "host-buf",
            name: "Buf Host",
            ownerName: "Artem",
            mode: "direct",
            launchThread: vi.fn(async () => "thr-buf"),
            sendMessage: vi.fn(async () => undefined),
            archiveThread: vi.fn(async () => undefined),
            unarchiveThread: vi.fn(async () => undefined),
            readThread: vi.fn(async () => ({
                messages: [
                    {
                        id: "a1",
                        role: "assistant",
                        author: "assistant",
                        text: "Принято.",
                        createdAt: new Date().toISOString(),
                        attachments: [],
                        toolName: null,
                        status: "completed",
                    },
                ],
                subagents: [],
                activity: [],
                devices: [],
                standSummary: { mediaCount: 0, browserTabCount: 0, deviceCount: 0, stands: [] },
                threadStatus: "completed",
                threadConfig: null, pendingRequestCount: 0,
            })),
            synthesizeSpeech: vi.fn(async () => ({
                mimeType: "audio/mpeg",
                bytes: new Uint8Array([0x49, 0x44, 0x33, 0x01]),
            })),
        };
        const session = new VakhterSession({
            enabled: true,
            transcribeTerms: async () => "",
            transcribeSpeech: vi.fn(async () => sttTexts[sttIdx++] ?? ""),
            hosts: {
                getHostSummaries: () => [
                    {
                        id: "host-buf",
                        name: "Buf Host",
                        ownerName: "Artem",
                        mode: "direct",
                        connected: true,
                        enabled: true,
                        speechAvailable: true,
                        localSpeechReady: true,
                        ttsAvailable: true,
                        projects: [],
                        providers: [],
                        threadsCount: 0,
                        lastError: null,
                    },
                ],
                getAdapter: () => fakeAdapter,
            },
            listenTimeoutMs: 50,
            pollIntervalMs: 10,
        });
        session.attachChannel({
            guildId: "g1",
            channelName: "Dev",
            output: {
                playEncodedAudio: async () => undefined,
                playChime: async () => undefined,
            },
        });
        session.setAudioBuffering("u1", "Artem", true);
        session.enqueueUtterance({
            speakerId: "u1",
            speakerName: "Artem",
            pcm16: makeLoudPcm16(400),
            startedAt: 100,
            speechEndedAt: Date.now(),
        });
        session.setSpeakerActive("u1", "Artem", false);
        await new Promise((r) => setTimeout(r, 120));
        expect(fakeAdapter.launchThread).not.toHaveBeenCalled();
        session.enqueueUtterance({
            speakerId: "u1",
            speakerName: "Artem",
            pcm16: makeLoudPcm16(400),
            startedAt: 220,
            speechEndedAt: Date.now(),
        });
        session.setAudioBuffering("u1", "Artem", false);
        await vi.waitFor(() => {
            expect(fakeAdapter.launchThread).toHaveBeenCalledTimes(1);
        });
        const launchedMsg = fakeAdapter.launchThread.mock.calls[0][0]
            .message;
        expect(launchedMsg).toContain("первая половина фразы");
        expect(launchedMsg).toContain("вторая половина фразы");
        session.dispose();
    });
    it("runs per-speaker Vakhters in parallel on each owner's host and routes hostless users to the first available host", async () => {
        let activeParallelTurns = 0;
        let maxParallelTurns = 0;
        const makeHostAdapter = (id, ownerName, replyText, delayMs = 40) => {
            const messages = [];
            let status = "idle";
            let msgSeq = 0;
            const scheduleReply = () => {
                status = "running";
                activeParallelTurns += 1;
                maxParallelTurns = Math.max(maxParallelTurns, activeParallelTurns);
                setTimeout(() => {
                    activeParallelTurns -= 1;
                    msgSeq += 1;
                    messages.push({
                        id: `a-${id}-${msgSeq}`,
                        role: "assistant",
                        author: "assistant",
                        text: `${replyText} ${msgSeq}`,
                        createdAt: new Date().toISOString(),
                        attachments: [],
                        toolName: null,
                        status: "completed",
                    });
                    status = "completed";
                }, delayMs);
            };
            return {
                adapter: {
                    id,
                    name: `${ownerName} Sele`,
                    ownerName,
                    mode: "direct",
                    launchThread: vi.fn(async () => {
                        scheduleReply();
                        return `thr-${id}`;
                    }),
                    sendMessage: vi.fn(async () => {
                        scheduleReply();
                    }),
                    archiveThread: vi.fn(async () => undefined),
                    unarchiveThread: vi.fn(async () => undefined),
                    readThread: vi.fn(async () => ({
                        messages: [...messages],
                        subagents: [],
                        activity: [],
                        devices: [],
                        standSummary: { mediaCount: 0, browserTabCount: 0, deviceCount: 0, stands: [] },
                        threadStatus: status,
                        threadConfig: null, pendingRequestCount: 0,
                    })),
                    synthesizeSpeech: vi.fn(async () => ({
                        mimeType: "audio/mpeg",
                        bytes: new Uint8Array([0x49, 0x44, 0x33, 0x01]),
                    })),
                },
            };
        };
        const aliceHost = makeHostAdapter("host-alice", "Alice", "Ок, Алиса.", 50);
        const bobHost = makeHostAdapter("host-bob", "Bob", "Ок, Боб.", 50);
        const summaries = [
            {
                id: "host-alice",
                name: "Alice Sele",
                ownerName: "Alice",
                mode: "direct",
                connected: true,
                enabled: true,
                speechAvailable: true,
                localSpeechReady: true,
                ttsAvailable: true,
                projects: [],
                providers: [],
                threadsCount: 1,
                lastError: null,
            },
            {
                id: "host-bob",
                name: "Bob Sele",
                ownerName: "Bob",
                mode: "direct",
                connected: true,
                enabled: true,
                speechAvailable: true,
                localSpeechReady: true,
                ttsAvailable: true,
                projects: [],
                providers: [],
                threadsCount: 1,
                lastError: null,
            },
        ];
        const session = new VakhterSession({
            enabled: true,
            transcribeTerms: async () => "",
            transcribeSpeech: vi.fn(async (pcm16) => {
                const tag = pcm16[0];
                if (tag === 1)
                    return "офис проверь статус моих тредов приём";
                if (tag === 2)
                    return "офис открой мой проект приём";
                if (tag === 3)
                    return "офис какая обстановка в офисе приём";
                return "";
            }),
            hosts: {
                getHostSummaries: () => summaries,
                getAdapter: (id) => id === "host-alice" ? aliceHost.adapter : id === "host-bob" ? bobHost.adapter : null,
                isHostOwner: (hostId, _uid, name) => (hostId === "host-alice" && name === "Alice") ||
                    (hostId === "host-bob" && name === "Bob"),
            },
            listenTimeoutMs: 5_000,
            pollIntervalMs: 10,
        });
        session.attachChannel({
            guildId: "g1",
            channelName: "Office",
            output: {
                playEncodedAudio: async () => undefined,
                playChime: async () => undefined,
                startListeningKeepalive: () => undefined,
                stopListeningKeepalive: () => undefined,
            },
        });
        const taggedPcm = (tag) => {
            const pcm = makeLoudPcm16(400);
            pcm[0] = tag;
            return pcm;
        };
        session.enqueueUtterance({
            speakerId: "u-alice",
            speakerName: "Alice",
            pcm16: taggedPcm(1),
            startedAt: 100,
            speechEndedAt: Date.now(),
        });
        session.enqueueUtterance({
            speakerId: "u-bob",
            speakerName: "Bob",
            pcm16: taggedPcm(2),
            startedAt: 105,
            speechEndedAt: Date.now(),
        });
        await vi.waitFor(() => {
            expect(aliceHost.adapter.launchThread).toHaveBeenCalledTimes(1);
            expect(bobHost.adapter.launchThread).toHaveBeenCalledTimes(1);
        });
        expect(maxParallelTurns).toBe(2);
        expect(aliceHost.adapter.launchThread.mock.calls[0][0].title).toBe("Вахтёр — Alice");
        expect(bobHost.adapter.launchThread.mock.calls[0][0].title).toBe("Вахтёр — Bob");
        await vi.waitFor(() => {
            expect(session.getStatus().phase).toBe("idle");
        });
        session.enqueueUtterance({
            speakerId: "u-charlie",
            speakerName: "Charlie",
            pcm16: taggedPcm(3),
            startedAt: 300,
            speechEndedAt: Date.now(),
        });
        await vi.waitFor(() => {
            expect(aliceHost.adapter.sendMessage).toHaveBeenCalledTimes(1);
        });
        const charliePrompt = aliceHost.adapter.sendMessage.mock
            .calls[0][1];
        expect(charliePrompt).toContain("[Charlie]: какая обстановка в офисе");
        expect(session.getVakhterThreads()).toEqual([
            { hostId: "host-alice", threadId: "thr-host-alice", ownerName: "Alice" },
            { hostId: "host-bob", threadId: "thr-host-bob", ownerName: "Bob" },
        ]);
        session.dispose();
    });
    it("keeps Discord speaking keepalive active across both listening and thinking phases", async () => {
        const startKeepalive = vi.fn();
        const stopKeepalive = vi.fn();
        let resolveReply;
        const replyGate = new Promise((r) => {
            resolveReply = r;
        });
        let done = false;
        const messages = [];
        const adapter = {
            id: "host-k",
            name: "Krico Sele",
            ownerName: "Krico",
            mode: "direct",
            launchThread: vi.fn(async () => {
                void replyGate.then(() => {
                    messages.push({
                        id: "a-k",
                        role: "assistant",
                        author: "assistant",
                        text: "Готово.",
                        createdAt: new Date().toISOString(),
                        attachments: [],
                        toolName: null,
                        status: "completed",
                    });
                    done = true;
                });
                return "thr-k";
            }),
            sendMessage: vi.fn(async () => undefined),
            archiveThread: vi.fn(async () => undefined),
            unarchiveThread: vi.fn(async () => undefined),
            readThread: vi.fn(async () => ({
                messages: [...messages],
                subagents: [],
                activity: [],
                devices: [],
                standSummary: { mediaCount: 0, browserTabCount: 0, deviceCount: 0, stands: [] },
                threadStatus: (done ? "completed" : "running"),
                threadConfig: null, pendingRequestCount: 0,
            })),
            synthesizeSpeech: vi.fn(async () => ({
                mimeType: "audio/mpeg",
                bytes: new Uint8Array([0x49, 0x44, 0x33, 0x01]),
            })),
        };
        const session = new VakhterSession({
            enabled: true,
            transcribeTerms: async () => "",
            transcribeSpeech: vi.fn(async () => "вахтер проверь статус приём"),
            hosts: {
                getHostSummaries: () => [
                    {
                        id: "host-k",
                        name: "Krico Sele",
                        ownerName: "Krico",
                        mode: "direct",
                        connected: true,
                        enabled: true,
                        speechAvailable: true,
                        localSpeechReady: true,
                        ttsAvailable: true,
                        projects: [],
                        providers: [],
                        threadsCount: 1,
                        lastError: null,
                    },
                ],
                getAdapter: () => adapter,
            },
            listenTimeoutMs: 5_000,
            pollIntervalMs: 10,
        });
        session.attachChannel({
            guildId: "g1",
            channelName: "Dev",
            output: {
                playEncodedAudio: async () => undefined,
                playChime: async () => undefined,
                startListeningKeepalive: startKeepalive,
                stopListeningKeepalive: stopKeepalive,
            },
        });
        session.enqueueUtterance({
            speakerId: "u1",
            speakerName: "Krico",
            pcm16: makeLoudPcm16(400),
            startedAt: 100,
            speechEndedAt: Date.now(),
        });
        await vi.waitFor(() => {
            expect(session.getStatus().phase).toBe("thinking");
            expect(startKeepalive).toHaveBeenCalledTimes(1);
        });
        resolveReply();
        await vi.waitFor(() => {
            expect(session.getStatus().phase).toBe("idle");
        });
        expect(stopKeepalive).toHaveBeenCalled();
        session.dispose();
    });
    it("never interrupts humans speaking and waits for a quiet gap before starting TTS", async () => {
        const played = [];
        const messages = [];
        let status = "idle";
        const adapter = {
            id: "host-polite",
            name: "Polite Sele",
            ownerName: "Artem",
            mode: "direct",
            launchThread: vi.fn(async () => {
                status = "running";
                setTimeout(() => {
                    messages.push({
                        id: "a-polite",
                        role: "assistant",
                        author: "assistant",
                        text: "Всё готово.",
                        createdAt: new Date().toISOString(),
                        attachments: [],
                        toolName: null,
                        status: "completed",
                    });
                    status = "completed";
                }, 15);
                return "thr-polite";
            }),
            sendMessage: vi.fn(async () => undefined),
            archiveThread: vi.fn(async () => undefined),
            unarchiveThread: vi.fn(async () => undefined),
            readThread: vi.fn(async () => ({
                messages: [...messages],
                subagents: [],
                activity: [],
                devices: [],
                standSummary: { mediaCount: 0, browserTabCount: 0, deviceCount: 0, stands: [] },
                threadStatus: status,
                threadConfig: null, pendingRequestCount: 0,
            })),
            synthesizeSpeech: vi.fn(async () => ({
                mimeType: "audio/mpeg",
                bytes: new Uint8Array([0x49, 0x44, 0x33, 0x05]),
            })),
        };
        const session = new VakhterSession({
            enabled: true,
            transcribeTerms: async () => "",
            transcribeSpeech: vi.fn(async () => "офис проверь статус приём"),
            hosts: {
                getHostSummaries: () => [
                    {
                        id: "host-polite",
                        name: "Polite Sele",
                        ownerName: "Artem",
                        mode: "direct",
                        connected: true,
                        enabled: true,
                        speechAvailable: true,
                        localSpeechReady: true,
                        ttsAvailable: true,
                        projects: [],
                        providers: [],
                        threadsCount: 1,
                        lastError: null,
                    },
                ],
                getAdapter: () => adapter,
            },
            pollIntervalMs: 10,
            quietWindowMs: 80,
        });
        session.attachChannel({
            guildId: "g1",
            channelName: "Dev",
            output: {
                playEncodedAudio: async (bytes) => {
                    played.push(bytes);
                },
                playChime: async () => undefined,
            },
        });
        session.setSpeakerActive("u2", "Bob", true);
        session.enqueueUtterance({
            speakerId: "u1",
            speakerName: "Artem",
            pcm16: makeLoudPcm16(400),
            startedAt: 100,
            speechEndedAt: Date.now(),
        });
        await new Promise((r) => setTimeout(r, 150));
        expect(played.length).toBe(0);
        session.setSpeakerActive("u2", "Bob", false);
        await vi.waitFor(() => {
            expect(played.length).toBe(1);
        });
        session.dispose();
    });
    it("shuts up immediately when triggered by hotword, early probe, hotkey, or text command", async () => {
        let sttReply = "офис расскажи статус приём";
        let playbackStopped = 0;
        let resolvePlayback = null;
        const messages = [];
        let status = "idle";
        let seq = 0;
        const triggerReply = () => {
            status = "running";
            setTimeout(() => {
                seq += 1;
                messages.push({
                    id: `a-shut-${seq}`,
                    role: "assistant",
                    author: "assistant",
                    text: `Длинный ответ номер ${seq}.`,
                    createdAt: new Date().toISOString(),
                    attachments: [],
                    toolName: null,
                    status: "completed",
                });
                status = "completed";
            }, 15);
        };
        const adapter = {
            id: "host-shut",
            name: "Shut Sele",
            ownerName: "Artem",
            mode: "direct",
            launchThread: vi.fn(async () => {
                triggerReply();
                return "thr-shut";
            }),
            sendMessage: vi.fn(async () => {
                triggerReply();
            }),
            archiveThread: vi.fn(async () => undefined),
            unarchiveThread: vi.fn(async () => undefined),
            readThread: vi.fn(async () => ({
                messages: [...messages],
                subagents: [],
                activity: [],
                devices: [],
                standSummary: { mediaCount: 0, browserTabCount: 0, deviceCount: 0, stands: [] },
                threadStatus: status,
                threadConfig: null, pendingRequestCount: 0,
            })),
            synthesizeSpeech: vi.fn(async () => ({
                mimeType: "audio/mpeg",
                bytes: new Uint8Array([0x49, 0x44, 0x33, 0x07]),
            })),
        };
        const session = new VakhterSession({
            enabled: true,
            transcribeTerms: async () => "",
            transcribeSpeech: vi.fn(async () => sttReply),
            hosts: {
                getHostSummaries: () => [
                    {
                        id: "host-shut",
                        name: "Shut Sele",
                        ownerName: "Artem",
                        mode: "direct",
                        connected: true,
                        enabled: true,
                        speechAvailable: true,
                        localSpeechReady: true,
                        ttsAvailable: true,
                        projects: [],
                        providers: [],
                        threadsCount: 1,
                        lastError: null,
                    },
                ],
                getAdapter: () => adapter,
            },
            pollIntervalMs: 10,
            quietWindowMs: 20,
        });
        session.attachChannel({
            guildId: "g1",
            channelName: "Dev",
            output: {
                playEncodedAudio: async () => {
                    await new Promise((resolve) => {
                        resolvePlayback = resolve;
                    });
                },
                playChime: async () => undefined,
                stopPlayback: () => {
                    playbackStopped += 1;
                    resolvePlayback?.();
                    resolvePlayback = null;
                },
            },
        });
        session.enqueueUtterance({
            speakerId: "u1",
            speakerName: "Artem",
            pcm16: makeLoudPcm16(400),
            startedAt: 100,
            speechEndedAt: Date.now(),
        });
        await vi.waitFor(() => {
            expect(session.isSpeaking()).toBe(true);
        });
        const beforeProbe = playbackStopped;
        sttReply = "офис подожди минутку";
        const probed = await session.probeEarlyBargeIn("u2", "Bob", makeLoudPcm16(400));
        expect(probed).toBe(true);
        expect(playbackStopped).toBe(beforeProbe + 1);
        await vi.waitFor(() => {
            expect(session.isSpeaking()).toBe(false);
        });
        sttReply = "офис скажи еще раз приём";
        session.enqueueUtterance({
            speakerId: "u1",
            speakerName: "Artem",
            pcm16: makeLoudPcm16(400),
            startedAt: 200,
            speechEndedAt: Date.now(),
        });
        await vi.waitFor(() => {
            expect(session.isSpeaking()).toBe(true);
        });
        const beforeToggle = playbackStopped;
        const toggleRes = await session.toggleManualListening("u2", "Bob");
        expect(toggleRes).toBe("started");
        expect(playbackStopped).toBe(beforeToggle + 1);
        await vi.waitFor(() => {
            expect(session.isSpeaking()).toBe(false);
        });
        const beforeText = playbackStopped;
        await session.sendTextCommand("Artem", "переключи тему");
        expect(playbackStopped).toBe(beforeText + 1);
        session.dispose();
    });
    it("prioritizes Amazon Polly Maxim streaming PCM and falls back cleanly on Polly error", async () => {
        const pcmChunk = Buffer.alloc(4);
        pcmChunk.writeInt16LE(1000, 0);
        pcmChunk.writeInt16LE(2000, 2);
        const pollyBodies = [];
        const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
            const urlStr = String(url);
            if (init?.method === "HEAD") {
                return new Response(null, { status: 200 });
            }
            if (urlStr.includes("polly.eu-central-1.amazonaws.com/v1/speech")) {
                const parsed = JSON.parse(Buffer.from(init?.body).toString("utf8"));
                pollyBodies.push(parsed);
                return new Response(new ReadableStream({
                    start(controller) {
                        controller.enqueue(pcmChunk);
                        controller.close();
                    },
                }), { status: 200 });
            }
            return new Response("unexpected", { status: 500 });
        });
        const messages = [];
        let status = "idle";
        const adapter = {
            id: "host-polly",
            name: "Polly Sele",
            ownerName: "Artem",
            mode: "direct",
            launchThread: vi.fn(async () => {
                status = "running";
                setTimeout(() => {
                    messages.push({
                        id: "a-polly",
                        role: "assistant",
                        author: "assistant",
                        text: "Говорю голосом Максима.",
                        createdAt: new Date().toISOString(),
                        attachments: [],
                        toolName: null,
                        status: "completed",
                    });
                    status = "completed";
                }, 15);
                return "thr-polly";
            }),
            sendMessage: vi.fn(async () => undefined),
            archiveThread: vi.fn(async () => undefined),
            unarchiveThread: vi.fn(async () => undefined),
            readThread: vi.fn(async () => ({
                messages: [...messages],
                subagents: [],
                activity: [],
                devices: [],
                standSummary: { mediaCount: 0, browserTabCount: 0, deviceCount: 0, stands: [] },
                threadStatus: status,
                threadConfig: null, pendingRequestCount: 0,
            })),
            synthesizeSpeech: vi.fn(async () => ({
                mimeType: "audio/mpeg",
                bytes: new Uint8Array([0x49, 0x44, 0x33, 0x01]),
            })),
        };
        const streamedChunks = [];
        const session = new VakhterSession({
            enabled: true,
            transcribeTerms: async () => "",
            transcribeSpeech: vi.fn(async () => "офис проверь голос приём"),
            hosts: {
                getHostSummaries: () => [
                    {
                        id: "host-polly",
                        name: "Polly Sele",
                        ownerName: "Artem",
                        mode: "direct",
                        connected: true,
                        enabled: true,
                        speechAvailable: true,
                        localSpeechReady: true,
                        ttsAvailable: true,
                        projects: [],
                        providers: [],
                        threadsCount: 1,
                        lastError: null,
                    },
                ],
                getAdapter: () => adapter,
            },
            pollyTts: {
                accessKeyId: "AKIAIOSFODNN7EXAMPLE",
                secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
                region: "eu-central-1",
                voice: "Maxim",
                engine: "standard",
            },
            pollIntervalMs: 10,
            quietWindowMs: 20,
        });
        session.attachChannel({
            guildId: "g1",
            channelName: "Dev",
            output: {
                playEncodedAudio: async () => undefined,
                playPcm48kStereoStream: async (stream) => {
                    for await (const chunk of stream) {
                        streamedChunks.push(Buffer.from(chunk));
                    }
                },
                playChime: async () => undefined,
            },
        });
        session.enqueueUtterance({
            speakerId: "u1",
            speakerName: "Artem",
            pcm16: makeLoudPcm16(400),
            startedAt: 100,
            speechEndedAt: Date.now(),
        });
        await vi.waitFor(() => {
            expect(streamedChunks.length).toBeGreaterThan(0);
        });
        expect(pollyBodies).toHaveLength(1);
        expect(pollyBodies[0]?.VoiceId).toBe("Maxim");
        expect(pollyBodies[0]?.Text).toBe("Говорю голосом Максима.");
        expect(adapter.synthesizeSpeech).not.toHaveBeenCalled();
        fetchSpy.mockRestore();
        session.dispose();
    });
    it("runs requests of different people queued behind a busy turn separately, each as its author", async () => {
        const messages = [];
        const turns = [];
        let status = "idle";
        let phrase = "";
        const summary = {
            id: "host-olga",
            name: "Olga laptop",
            ownerName: "Olga",
            mode: "direct",
            connected: true,
            enabled: true,
            speechAvailable: true,
            localSpeechReady: true,
            ttsAvailable: true,
            projects: [],
            providers: [],
            threadsCount: 0,
            lastError: null,
        };
        const startTurn = (text) => {
            turns.push({ text, speaker: session.getActiveSpeaker(summary.id)?.displayName });
            status = "running";
        };
        const finishTurn = () => {
            messages.push({
                id: `answer-${messages.length}`,
                role: "assistant",
                author: "assistant",
                text: "Готово.",
                createdAt: new Date().toISOString(),
                attachments: [],
                toolName: null,
                status: "completed",
            });
            status = "completed";
        };
        const adapter = {
            ...summary,
            launchThread: async ({ message }) => {
                startTurn(message);
                return "thr-olga";
            },
            sendMessage: async (_threadId, text) => startTurn(text),
            archiveThread: async () => undefined,
            unarchiveThread: async () => undefined,
            readThread: async () => ({ messages: [...messages], threadStatus: status }),
            synthesizeSpeech: async () => ({ mimeType: "audio/mpeg", bytes: new Uint8Array([1]) }),
        };
        const session = new VakhterSession({
            enabled: true,
            transcribeTerms: async () => "",
            transcribeSpeech: async () => phrase,
            hosts: { getHostSummaries: () => [summary], getAdapter: () => adapter },
            pollIntervalMs: 10,
            quietWindowMs: 10,
        });
        session.attachChannel({
            guildId: "g1",
            channelName: "Dev",
            output: { playEncodedAudio: async () => undefined, playChime: async () => undefined },
        });
        const say = async (speaker, text) => {
            phrase = text;
            session.enqueueUtterance({
                speakerId: speaker,
                speakerName: speaker,
                pcm16: makeLoudPcm16(400),
                startedAt: Date.now(),
                speechEndedAt: Date.now(),
            });
            await vi.waitFor(() => expect(session.getStatus().lastCommand).toBe(text.split(" ").slice(1, -1).join(" ")));
        };
        await say("Olga", "офис проверь статус приём");
        await vi.waitFor(() => expect(turns).toHaveLength(1));
        await say("Olga", "офис Глеб опишет задачу приём");
        await say("Gleb", "офис почини стены приём");
        finishTurn();
        await vi.waitFor(() => expect(turns).toHaveLength(2));
        finishTurn();
        await vi.waitFor(() => expect(turns).toHaveLength(3));
        expect(turns.map(({ speaker }) => speaker)).toEqual(["Olga", "Olga", "Gleb"]);
        expect(turns[1].text).not.toContain("почини стены");
        session.dispose();
    });
});
