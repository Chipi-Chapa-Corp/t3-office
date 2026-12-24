import "./early.ts";
import { App } from "./App.tsx";
import { getDiscordUser } from "./lib/discordActivity.ts";
import { BrowserIdentityProvider } from "./lib/identity.ts";
import { reachLaunchStage, reportAbandonedLaunch } from "./lib/launchTimings.ts";
import { startApp } from "./lib/liveUpdate.tsx";
import { orderOwnFigure } from "./lib/people/ownLook.ts";
import { preloadOfficeModels } from "./lib/modelLoader.ts";
import { orderKit } from "./lib/world/kit.ts";
import "./index.css";

if (window.__T3_OFFICE_HOT__) {
  window.__T3_OFFICE_HOT__.registerApp?.(App, orderKit().catch(() => undefined));
} else {
  reachLaunchStage("script");
  reportAbandonedLaunch();
  getDiscordUser().catch(() => undefined);
  orderKit().catch(() => undefined);
  void preloadOfficeModels();
  orderOwnFigure(new BrowserIdentityProvider().rememberedIdentity());
  startApp(document.getElementById("root")!, App, import.meta.url);
}
