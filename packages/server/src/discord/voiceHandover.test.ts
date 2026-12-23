import http from "node:http";
import net from "node:net";
import { DefaultRestOptions } from "discord.js";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocketServer, type WebSocket } from "ws";
import { startOfficeServer, type RunningOfficeServer } from "../index.ts";

const BOT_ID = "100000000000000001";
const HUMAN_ID = "100000000000000002";
const GUILD_ID = "200000000000000001";
const CHANNEL_ID = "300000000000000001";

const bot = { id: BOT_ID, username: "vakhter", discriminator: "0000", avatar: null, bot: true };
const human = { id: HUMAN_ID, username: "human", discriminator: "0", avatar: null };
const member = (user: object) => ({ user, roles: [], joined_at: "2026-01-01T00:00:00Z", deaf: false, mute: false, flags: 0 });
const voiceState = (user: { id: string }) => ({
  user_id: user.id,
  channel_id: CHANNEL_ID,
  session_id: `voice-${user.id}`,
  member: member(user),
  deaf: false,
  mute: false,
  self_deaf: false,
  self_mute: false,
  self_video: false,
  suppress: false,
  request_to_speak_timestamp: null,
});

const originalApi = DefaultRestOptions.api;
const cleanups: (() => unknown)[] = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  (DefaultRestOptions as { api: string }).api = originalApi;
});

async function startFakeDiscord(): Promise<{ readonly requestedChannels: (string | null)[] }> {
  const requestedChannels: (string | null)[] = [];
  const server = http.createServer((req, res) => {
    const { port } = server.address() as net.AddressInfo;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify(
        req.url!.includes("/gateway/bot")
          ? {
              url: `ws://127.0.0.1:${port}`,
              shards: 1,
              session_start_limit: { total: 1000, remaining: 1000, reset_after: 0, max_concurrency: 1 },
            }
          : [],
      ),
    );
  });
  const gateway = new WebSocketServer({ server });
  gateway.on("connection", (socket: WebSocket) => {
    let sequence = 0;
    const dispatch = (t: string, d: object) => socket.send(JSON.stringify({ op: 0, s: ++sequence, t, d }));
    socket.send(JSON.stringify({ op: 10, d: { heartbeat_interval: 45_000 } }));
    socket.on("message", (raw) => {
      const packet = JSON.parse(String(raw)) as { op: number; d: { channel_id: string | null } };
      if (packet.op === 1) socket.send(JSON.stringify({ op: 11 }));
      if (packet.op === 2) {
        dispatch("READY", {
          v: 10,
          user: bot,
          guilds: [{ id: GUILD_ID, unavailable: true }],
          session_id: "session",
          resume_gateway_url: "ws://127.0.0.1",
          application: { id: BOT_ID, flags: 0 },
        });
        dispatch("GUILD_CREATE", {
          id: GUILD_ID,
          name: "guild",
          owner_id: HUMAN_ID,
          roles: [{ id: GUILD_ID, name: "@everyone", permissions: "0", position: 0, color: 0, hoist: false, managed: false, mentionable: false, flags: 0 }],
          emojis: [],
          stickers: [],
          features: [],
          channels: [{ id: CHANNEL_ID, type: 2, name: "voice", position: 0, permission_overwrites: [], bitrate: 64_000, user_limit: 0 }],
          members: [member(bot), member(human)],
          voice_states: [voiceState(bot), voiceState(human)],
          presences: [],
          threads: [],
          stage_instances: [],
          guild_scheduled_events: [],
          soundboard_sounds: [],
          member_count: 2,
          joined_at: "2026-01-01T00:00:00Z",
        });
      }
      if (packet.op === 4) requestedChannels.push(packet.d.channel_id);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  (DefaultRestOptions as { api: string }).api = `http://127.0.0.1:${(server.address() as net.AddressInfo).port}/api`;
  cleanups.push(() => {
    for (const socket of gateway.clients) socket.terminate();
    server.closeAllConnections();
    server.close();
  });
  return { requestedChannels };
}

async function startOffice(): Promise<RunningOfficeServer> {
  return startOfficeServer({ port: 0, host: "127.0.0.1", discordBotToken: "token", discordGuildId: GUILD_ID });
}

describe("replacing the server process during a voice call", () => {
  it("leaves the call when the office shuts down", async () => {
    const { requestedChannels } = await startFakeDiscord();
    const office = await startOffice();
    await expect.poll(() => requestedChannels, { timeout: 10_000 }).toEqual([CHANNEL_ID]);
    await office.close();
    await expect.poll(() => requestedChannels, { timeout: 5_000 }).toEqual([CHANNEL_ID, null]);
  });

  it("never leaves the channel when the next version takes over", async () => {
    const { requestedChannels } = await startFakeDiscord();
    const previous = await startOffice();
    await expect.poll(() => requestedChannels, { timeout: 10_000 }).toEqual([CHANNEL_ID]);
    await previous.close({ stayInVoiceChannel: true });
    const next = await startOffice();
    cleanups.push(() => next.close());
    await expect.poll(() => requestedChannels, { timeout: 10_000 }).toEqual([CHANNEL_ID, CHANNEL_ID]);
  });
});
