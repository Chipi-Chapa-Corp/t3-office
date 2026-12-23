import { fileURLToPath } from "node:url";
import type { IdentityProvider, RoomIdentity } from "@t3-office/protocol";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startOfficeServer, type OfficeServerOptions, type RunningOfficeServer } from "../index.ts";

const localFetch = globalThis.fetch;
let server: RunningOfficeServer | undefined;

async function start(options: Partial<OfficeServerOptions> = {}) {
  server = await startOfficeServer({ port: 0, host: "127.0.0.1", ...options });
  const origin = `http://127.0.0.1:${server.port}`;
  return {
    config: () => localFetch(`${origin}/api/discord/config`),
    token: (body: string) => localFetch(`${origin}/api/discord/token`, { method: "POST", body }),
    index: () => localFetch(origin),
  };
}

afterEach(async () => {
  await server?.close();
  server = undefined;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Discord Activity HTTP endpoints", () => {
  it("keeps the office available with incomplete credentials", async () => {
    vi.stubEnv("DISCORD_CLIENT_ID", "client");
    vi.stubEnv("DISCORD_CLIENT_SECRET", undefined);
    const app = await start({
      staticWebDir: fileURLToPath(new URL("../../../web/", import.meta.url)),
    });
    expect(await (await app.config()).json()).toEqual({ enabled: false, clientId: null });
    expect((await app.token("{}")).status).toBe(503);
    const page = await app.index();
    expect(page.status).toBe(200);
    expect(page.headers.get("content-security-policy")).toBe(
      "frame-ancestors 'self' https://discord.com https://*.discordsays.com",
    );
  });

  it("exchanges form-encoded credentials and returns only the access token", async () => {
    vi.stubEnv("DISCORD_CLIENT_ID", "app");
    vi.stubEnv("DISCORD_CLIENT_SECRET", "secret&value");
    const app = await start();
    const upstream = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ access_token: "access", refresh_token: "private" }));
    vi.stubGlobal("fetch", upstream);
    expect(await (await app.config()).json()).toEqual({ enabled: true, clientId: "app" });
    const response = await app.token(JSON.stringify({ code: "a+b" }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ access_token: "access" });
    expect(upstream).toHaveBeenCalledExactlyOnceWith(
      "https://discord.com/api/oauth2/token",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      }),
    );
    expect(String(upstream.mock.calls[0]?.[1]?.body)).toBe(
      "client_id=app&client_secret=secret%26value&grant_type=authorization_code&code=a%2Bb",
    );
  });

  it("rejects invalid codes before contacting Discord and sanitizes upstream failures", async () => {
    const app = await start({ discordClientId: "app", discordClientSecret: "secret" });
    const upstream = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("private", { status: 400 }))
      .mockResolvedValueOnce(Response.json({ access_token: 123 }))
      .mockRejectedValueOnce(new Error("private"));
    vi.stubGlobal("fetch", upstream);
    for (const body of ["{", "{}", '{"code":42}', '{"code":" "}', "x".repeat(8193)]) {
      expect((await app.token(body)).status).toBe(400);
    }
    expect(upstream).not.toHaveBeenCalled();
    for (let i = 0; i < 3; i++) {
      const response = await app.token('{"code":"abc"}');
      expect(response.status).toBe(502);
      expect(await response.text()).not.toContain("private");
    }
  });
});

describe("Activity URLs", () => {
  const urls = vi.importActual<{
    isDiscordActivity(): boolean;
    withBasePath(path: string): string;
    buildWsUrl(path: string): string;
  }>("../../../web/src/lib/appUrl.ts");

  it("recognizes launch parameters independently from the proxy host", async () => {
    const { isDiscordActivity, withBasePath, buildWsUrl } = await urls;
    const location = new URL("http://localhost:5173/?frame_id=f");
    vi.stubGlobal("window", { location });
    expect(isDiscordActivity()).toBe(false);
    location.searchParams.set("instance_id", "i");
    expect(isDiscordActivity()).toBe(true);
    expect(withBasePath("/models/player.glb")).toBe("/models/player.glb");
    expect(buildWsUrl("/ws/room")).toBe("ws://localhost:5173/ws/room");
  });

  it("proxies root-relative assets and WebSockets exactly once", async () => {
    const { isDiscordActivity, withBasePath, buildWsUrl } = await urls;
    vi.stubGlobal("window", { location: new URL("https://123.discordsays.com/") });
    expect(isDiscordActivity()).toBe(false);
    for (const path of [
      "/models/player.glb",
      "/textures/oak_color.png",
      "/api/hosts/x/asset?path=a%2Fb",
    ]) {
      expect(withBasePath(withBasePath(path))).toBe(`/.proxy${path}`);
    }
    for (const path of ["https://example.com/a", "//example.com/a", "data:image/png;base64,abc"]) {
      expect(withBasePath(path)).toBe(path);
    }
    expect(buildWsUrl("/ws/room")).toBe("wss://123.discordsays.com/.proxy/ws/room");
  });
});

it("shares one SDK handshake and forwards only the authenticated speaker", async () => {
  const location = new URL(
    "https://123.discordsays.com/.proxy/?frame_id=f&instance_id=i&platform=desktop&channel_id=c&guild_id=g",
  );
  const origin = "https://discord.com";
  const messages = new EventTarget();
  const send = (frame: object) =>
    messages.dispatchEvent(
      new MessageEvent("message", {
        origin,
        data: [1, frame],
      }),
    );
  const dispatch = (evt: string, data: object) => send({ cmd: "DISPATCH", evt, nonce: null, data });
  const commands: string[] = [];
  let authenticated = false;
  let releaseAuthenticate = () => {};
  const authenticateAllowed = new Promise<void>((resolve) => {
    releaseAuthenticate = resolve;
  });
  interface Command {
    cmd: string;
    nonce: string;
    evt: string;
    args: Record<string, unknown>;
  }
  const postMessage = ([opcode, payload]: [number, Command]) =>
    queueMicrotask(() => {
      if (opcode === 0) {
        dispatch("READY", { v: 1, config: { api_endpoint: origin, environment: "test" } });
        return;
      }
      const { cmd, nonce, evt, args } = payload;
      commands.push(evt || cmd);
      if (cmd === "SUBSCRIBE") expect(args).toEqual({ channel_id: "c" });
      if (cmd === "AUTHENTICATE") expect(args).toEqual({ access_token: "access" });
      const replies: Record<string, object> = {
        AUTHORIZE: { code: "code" },
        AUTHENTICATE: {
          access_token: "access",
          expires: "",
          scopes: ["identify", "guilds", "rpc.voice.read"],
          application: { id: "123", name: "office", description: "" },
          user: {
            id: "42",
            username: "user",
            global_name: "Alice",
            discriminator: "0",
            public_flags: 0,
          },
        },
        SUBSCRIBE: { evt },
      };
      if (cmd !== "AUTHENTICATE") {
        send({ cmd, nonce, evt: null, data: replies[cmd] });
        return;
      }
      void authenticateAllowed.then(() => {
        authenticated = true;
        send({ cmd, nonce, evt: null, data: replies[cmd] });
      });
    });
  vi.stubGlobal("window", {
    location,
    parent: { postMessage },
    addEventListener: messages.addEventListener.bind(messages),
  });
  vi.stubGlobal("document", { referrer: origin });
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    setItem: storage.set.bind(storage),
    getItem: storage.get.bind(storage),
  });
  const http = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({ access_token: "access", user: { userId: "42", displayName: "Alice", voiceSource: "discord" } }),
    );
  vi.stubGlobal("fetch", http);
  const { BrowserIdentityProvider } = await vi.importActual<{
    BrowserIdentityProvider: new () => IdentityProvider & { rememberedIdentity(): RoomIdentity | null };
  }>("../../../web/src/lib/identity.ts");
  const { getDiscordActivity } = await vi.importActual<{
    getDiscordActivity(): Promise<{
      onSelfSpeakingChange(cb: (active: boolean) => void): () => void;
    }>;
  }>("../../../web/src/lib/discordActivity.ts");
  const provider = new BrowserIdentityProvider();
  expect(provider.rememberedIdentity()).toBeNull();
  const alice = { externalUserId: "discord:42", displayName: "Alice", voiceSource: "discord" };
  expect(await provider.resolveIdentity()).toEqual(alice);
  expect(provider.rememberedIdentity()).toEqual(alice);
  expect(authenticated).toBe(false);
  releaseAuthenticate();
  const activity = await getDiscordActivity();
  expect(activity).toMatchObject({ channelId: "c", guildId: "g" });
  expect(commands).toEqual(["AUTHORIZE", "AUTHENTICATE", "SPEAKING_START", "SPEAKING_STOP"]);
  expect(http.mock.calls.map(([url]) => url)).toEqual(["/.proxy/api/discord/token"]);
  expect(http.mock.calls[0]?.[1]?.body).toBe('{"code":"code"}');
  const states: boolean[] = [];
  const unsubscribe = activity.onSelfSpeakingChange((active) => states.push(active));
  dispatch("SPEAKING_START", { user_id: "other" });
  dispatch("SPEAKING_START", { user_id: "42", channel_id: "other" });
  expect(states).toEqual([false]);
  dispatch("SPEAKING_START", { user_id: "42" });
  dispatch("SPEAKING_STOP", { user_id: "42" });
  unsubscribe();
  dispatch("SPEAKING_START", { user_id: "42" });
  expect(states).toEqual([false, true, false]);
  location.search = "";
  storage.set("t3-office:display-name", "Local");
  storage.set("t3-office:external-id", "browser");
  expect(await provider.resolveIdentity()).toEqual({
    externalUserId: "browser",
    displayName: "Local",
    voiceSource: "browser",
  });
});
