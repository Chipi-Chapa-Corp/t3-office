import { App } from "./App.tsx";
import { getDiscordUser } from "./lib/discordActivity.ts";
import { reachLaunchStage } from "./lib/launchTimings.ts";
import { startApp } from "./lib/liveUpdate.tsx";
import "./index.css";

export { App };

if (!window.__T3_OFFICE_HOT__) {
  reachLaunchStage("script");
  getDiscordUser().catch(() => undefined);
  startApp(document.getElementById("root")!, App, import.meta.url);
}
