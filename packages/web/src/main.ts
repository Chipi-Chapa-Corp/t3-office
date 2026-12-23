import { startCoreModelDownloads } from "./lib/assetFiles.ts";
import { getDiscordUser } from "./lib/discordActivity.ts";
import { reachLaunchStage } from "./lib/launchTimings.ts";

if (!window.__T3_OFFICE_HOT__) {
  reachLaunchStage("script");
  getDiscordUser().catch(() => undefined);
  startCoreModelDownloads();
}

const { showOffice } = await import("./office.tsx");
showOffice(import.meta.url);
