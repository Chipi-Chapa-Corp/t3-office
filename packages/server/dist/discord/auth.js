import crypto from "node:crypto";
export const SESSION_COOKIE_NAME = "t3_office_session";
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const GUILD_LIST_CACHE_TTL_MS = 60_000;
const MEMBER_CHECK_CACHE_TTL_MS = 5 * 60 * 1000;
export function timingSafeEqualString(a, b) {
    const bufA = Buffer.from(a, "utf8");
    const bufB = Buffer.from(b, "utf8");
    if (bufA.length !== bufB.length)
        return false;
    return crypto.timingSafeEqual(bufA, bufB);
}
export function deriveAppSecret(purpose, ...seeds) {
    const material = seeds
        .map((s) => s?.trim() ?? "")
        .filter((s) => s.length > 0)
        .join("|");
    if (material.length === 0)
        return "";
    return crypto.createHmac("sha256", material).update(`t3-office:${purpose}:v1`).digest("hex");
}
function signHmac(payloadB64, secret) {
    return crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
}
function sealToken(content, secret) {
    const payload = Buffer.from(JSON.stringify(content), "utf8").toString("base64url");
    return `${payload}.${signHmac(payload, secret)}`;
}
function openToken(token, secret) {
    if (!token || !secret)
        return null;
    const dot = token.indexOf(".");
    if (dot <= 0 || dot === token.length - 1)
        return null;
    const payload = token.slice(0, dot);
    if (!timingSafeEqualString(token.slice(dot + 1), signHmac(payload, secret)))
        return null;
    try {
        return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    }
    catch {
        return null;
    }
}
export function signDiscordSession(input, secret, ttlMs = SESSION_TTL_MS) {
    const session = {
        userId: input.userId,
        displayName: input.displayName.slice(0, 32).replace(/[\uD800-\uDBFF]$/, "") || "Discord User",
        voiceSource: input.voiceSource,
        exp: Date.now() + ttlMs,
    };
    return sealToken(session, secret);
}
export function verifyDiscordSessionToken(token, secret) {
    const parsed = openToken(token, secret);
    if (!parsed ||
        typeof parsed.userId !== "string" ||
        parsed.userId.length === 0 ||
        typeof parsed.displayName !== "string" ||
        parsed.displayName.length === 0 ||
        (parsed.voiceSource !== "discord" && parsed.voiceSource !== "browser") ||
        typeof parsed.exp !== "number" ||
        !Number.isFinite(parsed.exp) ||
        Date.now() > parsed.exp) {
        return null;
    }
    return {
        userId: parsed.userId,
        displayName: parsed.displayName,
        voiceSource: parsed.voiceSource,
        exp: parsed.exp,
    };
}
export function createOAuthState(secret) {
    return sealToken({
        nonce: crypto.randomBytes(12).toString("base64url"),
        exp: Date.now() + OAUTH_STATE_TTL_MS,
    }, secret);
}
export function verifyOAuthState(state, secret) {
    const parsed = openToken(state, secret);
    return typeof parsed?.exp === "number" && Date.now() <= parsed.exp;
}
export function parseCookieValue(req, name) {
    const header = req.headers.cookie;
    if (!header)
        return null;
    const parts = header.split(";");
    for (const part of parts) {
        const eq = part.indexOf("=");
        if (eq <= 0)
            continue;
        const key = part.slice(0, eq).trim();
        if (key === name) {
            try {
                return decodeURIComponent(part.slice(eq + 1).trim());
            }
            catch {
                return null;
            }
        }
    }
    return null;
}
export function extractSessionTokenFromRequest(req, url) {
    const fromQuery = url.searchParams.get("token")?.trim();
    if (fromQuery)
        return fromQuery;
    const fromCookie = parseCookieValue(req, SESSION_COOKIE_NAME);
    if (fromCookie)
        return fromCookie;
    const auth = typeof req.headers.authorization === "string" ? req.headers.authorization.trim() : "";
    if (auth.toLowerCase().startsWith("bearer ")) {
        const bearer = auth.slice(7).trim();
        if (bearer.length > 0)
            return bearer;
    }
    return null;
}
export function isSecureRequest(req, publicOrigin) {
    if (publicOrigin?.startsWith("https://"))
        return true;
    const proto = req.headers["x-forwarded-proto"];
    if (typeof proto === "string" && proto.toLowerCase().includes("https"))
        return true;
    return false;
}
export function buildSessionCookieHeader(token, secure) {
    const encoded = encodeURIComponent(token);
    const maxAge = Math.floor(SESSION_TTL_MS / 1000);
    return secure
        ? `${SESSION_COOKIE_NAME}=${encoded}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAge}`
        : `${SESSION_COOKIE_NAME}=${encoded}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}
export function buildClearSessionCookieHeader(secure) {
    return secure
        ? `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`
        : `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}
function readGuildIds(answer) {
    if (!Array.isArray(answer))
        return [];
    return answer
        .map((guild) => guild?.id)
        .filter((id) => typeof id === "string" && id.length > 0);
}
export class DiscordGuildAccessGuard {
    #botToken;
    #fallbackGuildId;
    #getLiveBotGuildIds;
    #isLiveBotMember;
    #botGuildsCache = null;
    #memberCache = new Map();
    constructor(options) {
        this.#botToken = options.botToken.trim();
        this.#fallbackGuildId = options.fallbackGuildId?.trim() || null;
        this.#getLiveBotGuildIds = options.getLiveBotGuildIds ?? (() => []);
        this.#isLiveBotMember = options.isLiveBotMember ?? (() => false);
    }
    async getAllowedGuildIds() {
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
                    const ids = new Set(readGuildIds(await res.json()));
                    if (ids.size > 0) {
                        this.#botGuildsCache = { ids, expiresAt: now + GUILD_LIST_CACHE_TTL_MS };
                        return ids;
                    }
                }
            }
            catch {
                void 0;
            }
        }
        if (this.#fallbackGuildId) {
            return new Set([this.#fallbackGuildId]);
        }
        return new Set();
    }
    async verifyUserFromAccessToken(accessToken) {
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
            const user = (await userRes.json());
            const guildIds = readGuildIds(await guildsRes.json());
            if (typeof user.id !== "string" || user.id.length === 0) {
                return {
                    ok: false,
                    status: 502,
                    code: "discord_error",
                    message: "Invalid Discord user response.",
                };
            }
            if (!guildIds.some((id) => allowedGuilds.has(id))) {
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
            const displayName = (typeof user.global_name === "string" && user.global_name.trim()) ||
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
        }
        catch {
            return {
                ok: false,
                status: 502,
                code: "discord_error",
                message: "Failed to reach Discord API.",
            };
        }
    }
    async isUserAllowed(userId) {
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
        let hasDiscordAnswered = true;
        for (const guildId of allowedGuilds) {
            try {
                const res = await fetch(`https://discord.com/api/v10/guilds/${encodeURIComponent(guildId)}/members/${encodeURIComponent(userId)}`, {
                    headers: { Authorization: `Bot ${this.#botToken}` },
                    signal: AbortSignal.timeout(6_000),
                    redirect: "error",
                });
                if (res.ok) {
                    this.#memberCache.set(userId, {
                        allowed: true,
                        expiresAt: now + MEMBER_CHECK_CACHE_TTL_MS,
                    });
                    return true;
                }
                if (res.status === 429 || res.status >= 500)
                    hasDiscordAnswered = false;
            }
            catch {
                hasDiscordAnswered = false;
            }
        }
        const allowed = !hasDiscordAnswered && cached?.allowed === true;
        this.#memberCache.set(userId, { allowed, expiresAt: now + 30_000 });
        return allowed;
    }
}
