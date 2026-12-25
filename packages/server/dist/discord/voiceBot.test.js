import os from "node:os";
import path from "node:path";
import { DefaultRestOptions } from "discord.js";
import { afterEach, expect, it, onTestFinished, vi } from "vitest";
import { simulateCall } from "./callSimulator.js";
import { GUILD_ID, startFakeDiscord } from "./fakeDiscord.js";
import { DiscordVakhterBot } from "./voiceBot.js";
import { VOICE_LINE_SOCKET_ENV } from "./voiceLineSocket.js";
const { api } = DefaultRestOptions;
afterEach(() => {
    Object.assign(DefaultRestOptions, { api });
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});
it.each(["leave", "status", "reset"])("survives when Discord no longer takes the answer to /vakhter %s", async (subcommand) => {
    const discord = await startFakeDiscord(false);
    onTestFinished(() => discord.close());
    Object.assign(DefaultRestOptions, { api: discord.api });
    vi.stubEnv(VOICE_LINE_SOCKET_ENV, path.join(os.tmpdir(), "no-voice-line.sock"));
    const complaints = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const bot = new DiscordVakhterBot({ botToken: "token", guildId: GUILD_ID, recorder: null, onVoice: () => undefined }, simulateCall("Ann", []).session);
    onTestFinished(() => bot.stop());
    await bot.start();
    await vi.waitFor(() => expect(bot.getGuildIds()).toEqual([GUILD_ID]));
    discord.command("vakhter", subcommand);
    await vi.waitFor(() => expect(complaints).toHaveBeenCalledWith(expect.stringContaining("Unknown interaction")));
});
