import { randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { VoiceConnectionStatus } from "@discordjs/voice";
import { DefaultRestOptions } from "discord.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CHANNEL_ID, GUILD_ID, startFakeDiscord } from "./fakeDiscord.js";
import { VoiceLineClient } from "./voiceCall.js";
import { startVoiceLine } from "./voiceLine.js";
const FRAME_MS = 20;
const RTP_TICKS_PER_MS = 48;
const SPEECH = Buffer.from([0xf8, 1, 2, 3]);
const cleanups = [];
beforeEach(() => {
    vi.stubEnv("NODE_TLS_REJECT_UNAUTHORIZED", "0");
});
afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse())
        await cleanup();
    vi.unstubAllEnvs();
});
async function joinCall() {
    const discord = await startFakeDiscord(false);
    cleanups.push(() => discord.close());
    const { api } = DefaultRestOptions;
    Object.assign(DefaultRestOptions, { api: discord.api });
    cleanups.push(() => Object.assign(DefaultRestOptions, { api }));
    const socketPath = path.join(os.tmpdir(), `voice-line-${randomUUID()}.sock`);
    const line = await startVoiceLine({ botToken: "token", socketPath });
    cleanups.push(() => line.stop());
    const client = new VoiceLineClient(socketPath, () => undefined);
    client.connect();
    cleanups.push(() => client.close());
    const call = client.join(GUILD_ID, CHANNEL_ID);
    await call.reaches([VoiceConnectionStatus.Ready], 10_000);
    const say = async (frames, frameMs = FRAME_MS) => {
        call.setSpeaking(true);
        for (let frame = 0; frame < frames; frame += 1) {
            call.playOpusPacket(SPEECH);
            await sleep(frameMs);
        }
        call.setSpeaking(false);
    };
    const hearRtpGaps = async (packets) => {
        await expect.poll(discord.voicePackets).toBe(packets);
        return discord.heard.slice(1).map(({ at, timestamp }, index) => {
            const previous = discord.heard[index];
            return {
                rtpMs: ((timestamp - previous.timestamp + 2 ** 32) % 2 ** 32) / RTP_TICKS_PER_MS,
                realMs: at - previous.at,
            };
        });
    };
    return { say, hearRtpGaps };
}
it("tells listeners how long the bot was silent, so that they play the next answer at once", async () => {
    const { say, hearRtpGaps } = await joinCall();
    await say(3);
    await sleep(700);
    await say(3);
    const gaps = await hearRtpGaps(6);
    const pause = gaps[2];
    expect(pause.realMs).toBeGreaterThan(700);
    expect(Math.abs(pause.rtpMs - pause.realMs)).toBeLessThan(FRAME_MS);
    expect(gaps.toSpliced(2, 1).map(({ rtpMs }) => rtpMs)).toEqual([20, 20, 20, 20]);
});
it("keeps the frames of one answer adjacent when they are sent late", async () => {
    const { say, hearRtpGaps } = await joinCall();
    await say(4, 150);
    expect((await hearRtpGaps(4)).map(({ rtpMs }) => rtpMs)).toEqual([20, 20, 20]);
});
