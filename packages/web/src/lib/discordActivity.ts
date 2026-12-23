import { isDiscordActivity, setSessionToken, withBasePath } from "./appUrl.ts";

type SpeakingListener = (speaking: boolean) => void;

async function request(path: string, init?: RequestInit): Promise<Record<string, unknown>> {
  const response = await fetch(withBasePath(path), {
    ...init,
    signal: AbortSignal.timeout(15_000),
  });
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const errMsg =
      data && typeof data === "object" && !Array.isArray(data) && typeof (data as { error?: unknown }).error === "string"
        ? (data as { error: string }).error
        : "Discord sign-in request failed";
    throw new Error(errMsg);
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Invalid Discord sign-in response");
  }
  return data as Record<string, unknown>;
}

async function connect() {
  const { enabled, clientId } = await request("/api/discord/config");
  if (enabled !== true || typeof clientId !== "string") {
    throw new Error("Discord Activity is not configured");
  }
  const { DiscordSDK, Events } = await import("@discord/embedded-app-sdk");
  const sdk = new DiscordSDK(clientId, { disableConsoleLogOverride: true });
  const timeout = AbortSignal.timeout(15_000);
  await Promise.race([
    sdk.ready(),
    new Promise<never>((_, reject) => {
      timeout.addEventListener("abort", () => reject(timeout.reason), { once: true });
    }),
  ]);
  const authorize = (voice: boolean) =>
    sdk.commands.authorize({
      client_id: clientId,
      response_type: "code",
      state: "",
      prompt: "none",
      scope: voice ? ["identify", "guilds", "rpc.voice.read"] : ["identify", "guilds"],
    });
  const { code } = sdk.channelId
    ? await authorize(true).catch(() => authorize(false))
    : await authorize(false);
  const { access_token, sessionToken } = await request("/api/discord/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  if (typeof sessionToken === "string" && sessionToken.length > 0) {
    setSessionToken(sessionToken);
  }
  if (typeof access_token !== "string" || !access_token) throw new Error("Missing Discord token");
  const { user } = await sdk.commands.authenticate({ access_token });
  const listeners = new Set<SpeakingListener>();
  let speaking = false;
  const update =
    (active: boolean) =>
    ({ user_id, channel_id }: { user_id: string; channel_id?: string }) => {
      if (
        user_id !== user.id ||
        (channel_id && channel_id !== sdk.channelId) ||
        active === speaking
      )
        return;
      speaking = active;
      for (const listener of listeners) listener(active);
    };
  if (sdk.channelId) {
    const channel = { channel_id: sdk.channelId };
    const start = update(true);
    const stop = update(false);
    void Promise.all([
      sdk.subscribe(Events.SPEAKING_START, start, channel),
      sdk.subscribe(Events.SPEAKING_STOP, stop, channel),
    ]).catch(() => {
      void Promise.allSettled([
        sdk.unsubscribe(Events.SPEAKING_START, start, channel),
        sdk.unsubscribe(Events.SPEAKING_STOP, stop, channel),
      ]);
      stop({ user_id: user.id });
      console.warn("Discord speaking events unavailable");
    });
  }
  return {
    userId: user.id,
    displayName: user.global_name || user.username,
    channelId: sdk.channelId,
    guildId: sdk.guildId,
    async openExternalLink(url: string) {
      await sdk.commands.openExternalLink({ url });
    },
    onSelfSpeakingChange(listener: SpeakingListener) {
      listeners.add(listener);
      listener(speaking);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

let activity: ReturnType<typeof connect> | undefined;

export async function getDiscordActivity() {
  if (!isDiscordActivity()) return null;
  activity ??= connect();
  return activity;
}
