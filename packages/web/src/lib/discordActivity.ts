import { isDiscordActivity, isDiscordProxyHost, setSessionToken, withBasePath } from "./appUrl.ts";

type SpeakingListener = (speaking: boolean) => void;

interface DiscordUserProfile {
  readonly userId: string;
  readonly displayName: string;
}

function parseUserProfile(user: unknown): DiscordUserProfile | null {
  if (!user || typeof user !== "object") return null;
  const { userId, displayName } = user as Record<string, unknown>;
  return typeof userId === "string" && typeof displayName === "string" ? { userId, displayName } : null;
}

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

async function resolveClientId(): Promise<string> {
  if (isDiscordProxyHost()) return window.location.hostname.split(".")[0]!;
  const { enabled, clientId } = await request("/api/discord/config");
  if (enabled !== true || typeof clientId !== "string") {
    throw new Error("Discord Activity is not configured");
  }
  return clientId;
}

async function signIn() {
  const [clientId, { DiscordSDK, Events }] = await Promise.all([
    resolveClientId(),
    import("@discord/embedded-app-sdk"),
  ]);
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
  const { access_token, sessionToken, user } = await request("/api/discord/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  if (typeof sessionToken === "string" && sessionToken.length > 0) {
    setSessionToken(sessionToken);
  }
  if (typeof access_token !== "string" || !access_token) throw new Error("Missing Discord token");
  return { sdk, Events, accessToken: access_token, user: parseUserProfile(user) };
}

async function connect() {
  const { sdk, Events, accessToken } = await startSignIn();
  const { user } = await sdk.commands.authenticate({ access_token: accessToken });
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

let signedIn: ReturnType<typeof signIn> | undefined;
let activity: ReturnType<typeof connect> | undefined;

function startSignIn(): ReturnType<typeof signIn> {
  signedIn ??= signIn();
  return signedIn;
}

export async function getDiscordActivity() {
  if (!isDiscordActivity()) return null;
  activity ??= connect();
  return activity;
}

export async function getDiscordUser(): Promise<DiscordUserProfile | null> {
  if (!isDiscordActivity()) return null;
  const connected = getDiscordActivity();
  connected.catch(() => undefined);
  const { user } = await startSignIn();
  return user ?? connected;
}
