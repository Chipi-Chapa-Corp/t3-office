import type { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Events } from "discord.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startOfficeServer, type RunningOfficeServer } from "../index.ts";
import { listRecordedDays, readRecords, UTTERANCES_FILE } from "./callRecorder.ts";
import { FakeVoiceCall } from "./fakeVoiceCall.ts";

const discord = vi.hoisted(() => ({
  call: null as unknown,
  client: null as unknown,
  guildWrites: [] as string[],
}));

vi.mock("@discordjs/voice", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  joinVoiceChannel: () => discord.call,
}));

vi.mock("discord.js", async (importOriginal) => {
  const { fakeDiscordClient } = await import("./fakeVoiceCall.ts");
  const original = await importOriginal<typeof import("discord.js")>();
  const FakeClient = fakeDiscordClient(original, new Map([["1", "Alice"]]), (write) =>
    discord.guildWrites.push(write),
  );
  return {
    ...original,
    Client: class extends FakeClient {
      constructor() {
        super();
        discord.client ??= this;
      }
    },
    REST: class {
      setToken() {
        return this;
      }
      async get() {
        return [];
      }
      async put() {}
    },
  };
});

vi.mock("./localStt.ts", () => ({ transcribeSpeechLocally: async () => "Привет.", transcribeTermsLocally: async () => "" }));

const phrase = Buffer.alloc(400 * 48 * 4);
for (let i = 0; i < phrase.length / 2; i += 1) {
  phrase.writeInt16LE(Math.round(Math.sin(Math.floor(i / 2) / 20) * 9_000), i * 2);
}

describe("recording a voice call", () => {
  let call: FakeVoiceCall;
  let directory: string;
  let office: RunningOfficeServer;

  const recordedPhrases = async () =>
    (
      await Promise.all(
        (await listRecordedDays(directory)).map((day) => readRecords(path.join(directory, day, UTTERANCES_FILE))),
      )
    ).flat();

  const vakhterCommand = (subcommand: string, action?: string) =>
    new Promise<string>((resolve) => {
      (discord.client as EventEmitter).emit(Events.InteractionCreate, {
        isUserContextMenuCommand: () => false,
        isChatInputCommand: () => true,
        isButton: () => false,
        commandName: "vakhter",
        user: { id: "1" },
        options: { getSubcommand: () => subcommand, getString: () => action },
        deferReply: async () => undefined,
        editReply: async (content: string) => resolve(content),
        reply: async ({ content }: { content: string }) => resolve(content),
      });
    });

  beforeEach(async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "voice-recording-"));
    call = new FakeVoiceCall();
    discord.call = call;
    discord.client = null;
    discord.guildWrites.length = 0;
    office = await startOfficeServer({
      port: 0,
      discordBotToken: "test",
      callRecording: { directory, retentionDays: 30, maxBytes: 1e9 },
    });
  });

  afterEach(async () => {
    await office.close();
    fs.rmSync(directory, { recursive: true });
  });

  it("records without renaming the bot or writing to the chat, and obeys the record command", async () => {
    await vi.waitFor(async () => expect(await vakhterCommand("status")).toContain("Запись звонка: идёт"));
    await call.talk("1", phrase);
    await vi.waitFor(async () => expect(await recordedPhrases()).toHaveLength(1), { timeout: 5_000 });

    await vakhterCommand("record", "off");
    expect(await vakhterCommand("status")).toContain("Запись звонка: выключена");
    await call.talk("1", phrase);
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    expect(await recordedPhrases()).toHaveLength(1);

    await vakhterCommand("record", "on");
    expect(await vakhterCommand("status")).toContain("Запись звонка: идёт");
    await call.talk("1", phrase);
    await vi.waitFor(async () => expect(await recordedPhrases()).toHaveLength(2), { timeout: 5_000 });

    await vakhterCommand("leave");
    expect(await vakhterCommand("status")).toContain("Запись звонка: выключена");
    expect(discord.guildWrites).toEqual([]);
  }, 20_000);
});
