import type { IdentityProvider, RoomIdentity } from "@t3-office/protocol";
import { getDiscordActivity } from "./discordActivity.ts";

const STORAGE_NAME_KEY = "t3-office:display-name";
const STORAGE_ID_KEY = "t3-office:external-id";

export class BrowserIdentityProvider implements IdentityProvider {
  async resolveIdentity(): Promise<RoomIdentity> {
    const discord = await getDiscordActivity();
    if (discord) {
      const identity: RoomIdentity = {
        externalUserId: `discord:${discord.userId}`,
        displayName: discord.displayName.slice(0, 32).replace(/[\uD800-\uDBFF]$/, ""),
        voiceSource: "discord",
      };
      localStorage.setItem("t3-office:discord-identity", JSON.stringify(identity));
      return identity;
    }

    let externalUserId = localStorage.getItem(STORAGE_ID_KEY);
    if (!externalUserId) {
      externalUserId = crypto.randomUUID();
      localStorage.setItem(STORAGE_ID_KEY, externalUserId);
    }

    const params = new URLSearchParams(window.location.search);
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
