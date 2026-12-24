import type { IdentityProvider, RoomIdentity } from "@t3-office/protocol";
import { isDiscordActivity, withBasePath } from "./appUrl.ts";
import { getDiscordUser } from "./discordActivity.ts";

const STORAGE_NAME_KEY = "t3-office:display-name";
const STORAGE_ID_KEY = "t3-office:external-id";
const STORAGE_DISCORD_KEY = "t3-office:discord-identity";

export class AuthRequiredError extends Error {
  readonly loginUrl: string;
  readonly reason: string | null;

  constructor(loginUrl: string, reason: string | null = null) {
    super(
      reason === "not_in_guild"
        ? "Доступ только для участников Discord-сервера с ботом T3 Office."
        : "Войди через Discord, чтобы попасть в офис.",
    );
    this.name = "AuthRequiredError";
    this.loginUrl = loginUrl;
    this.reason = reason;
  }
}

export class BrowserIdentityProvider implements IdentityProvider {
  rememberedIdentity(): RoomIdentity | null {
    const saved = isDiscordActivity() ? localStorage.getItem(STORAGE_DISCORD_KEY) : null;
    return saved ? (JSON.parse(saved) as RoomIdentity) : null;
  }

  async resolveIdentity(): Promise<RoomIdentity> {
    const discord = await getDiscordUser();
    if (discord) {
      const identity: RoomIdentity = {
        externalUserId: `discord:${discord.userId}`,
        displayName: discord.displayName.slice(0, 32).replace(/[\uD800-\uDBFF]$/, ""),
        voiceSource: "discord",
      };
      localStorage.setItem(STORAGE_DISCORD_KEY, JSON.stringify(identity));
      return identity;
    }

    const params = new URLSearchParams(window.location.search);
    const authError = params.get("auth_error");

    if (typeof fetch === "function") {
      try {
        const res = await fetch(withBasePath("/api/auth/me"), {
          credentials: "same-origin",
          signal: AbortSignal.timeout(10_000),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            authRequired?: boolean;
            authenticated?: boolean;
            loginUrl?: string;
            user?: { userId: string; displayName: string; voiceSource: "discord" | "browser" } | null;
          };
          if (data.authRequired) {
            if (data.authenticated && data.user) {
              return {
                externalUserId: `discord:${data.user.userId}`,
                displayName: data.user.displayName.slice(0, 32).replace(/[\uD800-\uDBFF]$/, ""),
                voiceSource: data.user.voiceSource,
              };
            }
            throw new AuthRequiredError(data.loginUrl ?? "/api/auth/discord/login", authError);
          }
        }
      } catch (err) {
        if (err instanceof AuthRequiredError) {
          throw err;
        }
      }
    }

    let externalUserId = localStorage.getItem(STORAGE_ID_KEY);
    if (!externalUserId) {
      externalUserId = crypto.randomUUID();
      localStorage.setItem(STORAGE_ID_KEY, externalUserId);
    }

    const paramName = params.get("name")?.trim() ?? "";
    const savedName = (localStorage.getItem(STORAGE_NAME_KEY) ?? "").trim();
    const displayName = paramName || savedName;
    if (paramName && paramName !== savedName) {
      localStorage.setItem(STORAGE_NAME_KEY, paramName);
    }

    return {
      externalUserId,
      displayName,
      voiceSource: "browser",
    };
  }

  saveDisplayName(name: string): void {
    localStorage.setItem(STORAGE_NAME_KEY, name.trim());
  }

  clearDisplayName(): void {
    localStorage.removeItem(STORAGE_NAME_KEY);
  }
}
