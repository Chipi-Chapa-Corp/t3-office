import crypto from "node:crypto";
import type http from "node:http";

export const SESSION_COOKIE_NAME = "t3_office_session";
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const GUILD_LIST_CACHE_TTL_MS = 60_000;
const MEMBER_CHECK_CACHE_TTL_MS = 5 * 60 * 1000;

export interface VerifiedDiscordSession {
  readonly userId: string;
  readonly displayName: string;
  readonly voiceSource: "discord" | "browser";
  readonly exp: number;
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function deriveAppSecret(purpose: string, ...seeds: ReadonlyArray<string | undefined>): string {
  const material = seeds
    .map((s) => s?.trim() ?? "")
    .filter((s) => s.length > 0)
    .join("|");
  if (material.length === 0) return "";
  return crypto.createHmac("sha256", material).update(`t3-office:${purpose}:v1`).digest("hex");
}

function signHmac(payloadB64: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

export function signDiscordSession(
  input: Omit<VerifiedDiscordSession, "exp">,
  secret: string,
  ttlMs = SESSION_TTL_MS,
): string {
  const session: VerifiedDiscordSession = {
    userId: input.userId,
    displayName: input.displayName.slice(0, 32).replace(/[\uD800-\uDBFF]$/, "") || "Discord User",
    voiceSource: input.voiceSource,
    exp: Date.now() + ttlMs,
  };
  const payload = Buffer.from(JSON.stringify(session), "utf8").toString("base64url");
  const sig = signHmac(payload, secret);
  return `${payload}.${sig}`;
}

export function verifyDiscordSessionToken(
  token: string | null | undefined,
  secret: string,
): VerifiedDiscordSession | null {
  if (!token || !secret) return null;
  const dot = token.indexOf(".");
  if (dot <= 0 || dot === token.length - 1) return null;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = signHmac(payload, secret);
  if (!timingSafeEqualString(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<VerifiedDiscordSession>;
    if (
      typeof parsed.userId !== "string" ||
      parsed.userId.length === 0 ||
      typeof parsed.displayName !== "string" ||
      parsed.displayName.length === 0 ||
      (parsed.voiceSource !== "discord" && parsed.voiceSource !== "browser") ||
      typeof parsed.exp !== "number" ||
      !Number.isFinite(parsed.exp) ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return {
      userId: parsed.userId,
      displayName: parsed.displayName,
      voiceSource: parsed.voiceSource,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function createOAuthState(secret: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      nonce: crypto.randomBytes(12).toString("base64url"),
      exp: Date.now() + OAUTH_STATE_TTL_MS,
    }),
    "utf8",
  ).toString("base64url");
  return `${payload}.${signHmac(payload, secret)}`;
}

export function verifyOAuthState(state: string | null | undefined, secret: string): boolean {
  if (!state || !secret) return false;
  const dot = state.indexOf(".");
  if (dot <= 0 || dot === state.length - 1) return false;
  const payload = state.slice(0, dot);
  const sig = state.slice(dot + 1);
  if (!timingSafeEqualString(sig, signHmac(payload, secret))) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      exp?: unknown;
    };
    return typeof parsed.exp === "number" && Date.now() <= parsed.exp;
  } catch {
    return false;
  }
}

export function parseCookieValue(req: http.IncomingMessage, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  const parts = header.split(";");
  for (const part of parts) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function extractSessionTokenFromRequest(
  req: http.IncomingMessage,
  url: URL,
): string | null {
  const fromQuery = url.searchParams.get("token")?.trim();
  if (fromQuery) return fromQuery;
  const fromCookie = parseCookieValue(req, SESSION_COOKIE_NAME);
  if (fromCookie) return fromCookie;
  const auth = typeof req.headers.authorization === "string" ? req.headers.authorization.trim() : "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    const bearer = auth.slice(7).trim();
    if (bearer.length > 0) return bearer;
  }
  return null;
}

export function isSecureRequest(req: http.IncomingMessage, publicOrigin: string | null): boolean {
  if (publicOrigin?.startsWith("https://")) return true;
  const proto = req.headers["x-forwarded-proto"];
  if (typeof proto === "string" && proto.toLowerCase().includes("https")) return true;
  return false;
}

export function buildSessionCookieHeader(token: string, secure: boolean): string {
  const encoded = encodeURIComponent(token);
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  return secure
    ? `${SESSION_COOKIE_NAME}=${encoded}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAge}`
    : `${SESSION_COOKIE_NAME}=${encoded}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

export function buildClearSessionCookieHeader(secure: boolean): string {
  return secure
    ? `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`
    : `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export interface DiscordUserVerificationResult {
  readonly ok: true;
  readonly userId: string;
  readonly displayName: string;
}

export interface DiscordUserVerificationError {
  readonly ok: false;
  readonly status: number;
  readonly code: "not_in_guild" | "discord_error" | "no_bot_guilds";
  readonly message: string;
}

export class DiscordGuildAccessGuard {
  readonly #botToken: string;
  readonly #fallbackGuildId: string | null;
  readonly #getLiveBotGuildIds: () => readonly string[];
  readonly #isLiveBotMember: (userId: string) => boolean;
  #botGuildsCache: { ids: Set<string>; expiresAt: number } | null = null;
  readonly #memberCache = new Map<string, { allowed: boolean; expiresAt: number }>();

  constructor(options: {
    readonly botToken: string;
    readonly fallbackGuildId?: string | null;
    readonly getLiveBotGuildIds?: () => readonly string[];
    readonly isLiveBotMember?: (userId: string) => boolean;
  }) {
    this.#botToken = options.botToken.trim();
    this.#fallbackGuildId = options.fallbackGuildId?.trim() || null;
    this.#getLiveBotGuildIds = options.getLiveBotGuildIds ?? (() => []);
    this.#isLiveBotMember = options.isLiveBotMember ?? (() => false);
  }

  async getAllowedGuildIds(): Promise<Set<string>> {
    const live = this.#getLiveBotGuildIds();
    if (live.length > 0) {
      return new Set(live);
    }

    const now = Date.now();
    if (this.#botGuildsCache && now < this.#botGuildsCache.expiresAt) {
      return this.#botGuildsCache.ids;
    }

    if (this.#botToken.length > 0) {
      try {
        const res = await fetch("https://discord.com/api/v10/users/@me/guilds", {
          headers: { Authorization: `Bot ${this.#botToken}` },
          signal: AbortSignal.timeout(8_000),
          redirect: "error",
        });
        if (res.ok) {
          const list = (await res.json()) as unknown;
          const ids = new Set<string>();
          if (Array.isArray(list)) {
            for (const entry of list) {
              if (typeof entry === "object" && entry !== null) {
                const id = (entry as { id?: unknown }).id;
                if (typeof id === "string" && id.length > 0) {
                  ids.add(id);
                }
              }
            }
          }
          if (ids.size > 0) {
            this.#botGuildsCache = { ids, expiresAt: now + GUILD_LIST_CACHE_TTL_MS };
            return ids;
          }
        }
      } catch {
        void 0;
      }
    }

    if (this.#fallbackGuildId) {
      return new Set([this.#fallbackGuildId]);
    }
    return new Set();
  }

  async verifyUserFromAccessToken(
    accessToken: string,
  ): Promise<DiscordUserVerificationResult | DiscordUserVerificationError> {
    const allowedGuilds = await this.getAllowedGuildIds();
    if (allowedGuilds.size === 0) {
      return {
        ok: false,
        status: 503,
        code: "no_bot_guilds",
        message: "Bot is not installed in any Discord server yet.",
      };
    }

    try {
      const [userRes, guildsRes] = await Promise.all([
        fetch("https://discord.com/api/v10/users/@me", {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: AbortSignal.timeout(10_000),
          redirect: "error",
        }),
        fetch("https://discord.com/api/v10/users/@me/guilds", {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: AbortSignal.timeout(10_000),
          redirect: "error",
        }),
      ]);

      if (!userRes.ok || !guildsRes.ok) {
        return {
          ok: false,
          status: 502,
          code: "discord_error",
          message: "Failed to verify Discord profile and server membership.",
        };
      }

      const user = (await userRes.json()) as {
        id?: unknown;
        global_name?: unknown;
        username?: unknown;
      };
      const guilds = (await guildsRes.json()) as unknown;

      if (typeof user.id !== "string" || user.id.length === 0) {
        return {
          ok: false,
          status: 502,
          code: "discord_error",
          message: "Invalid Discord user response.",
        };
      }

      let inAllowedGuild = false;
      if (Array.isArray(guilds)) {
        for (const entry of guilds) {
          if (typeof entry === "object" && entry !== null) {
            const gid = (entry as { id?: unknown }).id;
            if (typeof gid === "string" && allowedGuilds.has(gid)) {
              inAllowedGuild = true;
              break;
            }
          }
        }
      }

      if (!inAllowedGuild) {
        this.#memberCache.set(user.id, {
          allowed: false,
          expiresAt: Date.now() + 30_000,
        });
        return {
          ok: false,
          status: 403,
          code: "not_in_guild",
          message: "Доступ только для участников Discord-сервера с ботом T3 Office.",
        };
      }

      const displayName =
        (typeof user.global_name === "string" && user.global_name.trim()) ||
        (typeof user.username === "string" && user.username.trim()) ||
        `User-${user.id.slice(-4)}`;

      this.#memberCache.set(user.id, {
        allowed: true,
        expiresAt: Date.now() + MEMBER_CHECK_CACHE_TTL_MS,
      });

      return {
        ok: true,
        userId: user.id,
        displayName: displayName.slice(0, 32).replace(/[\uD800-\uDBFF]$/, ""),
      };
    } catch {
      return {
        ok: false,
        status: 502,
        code: "discord_error",
        message: "Failed to reach Discord API.",
      };
    }
  }

  async isUserAllowed(userId: string): Promise<boolean> {
    if (this.#isLiveBotMember(userId)) {
      this.#memberCache.set(userId, {
        allowed: true,
        expiresAt: Date.now() + MEMBER_CHECK_CACHE_TTL_MS,
      });
      return true;
    }

    const now = Date.now();
    const cached = this.#memberCache.get(userId);
    if (cached && now < cached.expiresAt) {
      return cached.allowed;
    }

    const allowedGuilds = await this.getAllowedGuildIds();
    if (allowedGuilds.size === 0 || this.#botToken.length === 0) {
      return false;
    }

    for (const guildId of allowedGuilds) {
      try {
        const res = await fetch(
          `https://discord.com/api/v10/guilds/${encodeURIComponent(guildId)}/members/${encodeURIComponent(userId)}`,
          {
            headers: { Authorization: `Bot ${this.#botToken}` },
            signal: AbortSignal.timeout(6_000),
            redirect: "error",
          },
        );
        if (res.ok) {
          this.#memberCache.set(userId, {
            allowed: true,
            expiresAt: now + MEMBER_CHECK_CACHE_TTL_MS,
          });
          return true;
        }
      } catch {
        void 0;
      }
    }

    this.#memberCache.set(userId, {
      allowed: false,
      expiresAt: now + 30_000,
    });
    return false;
  }
}
