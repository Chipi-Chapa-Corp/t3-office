import { getDiscordUser } from "./lib/discordActivity.ts";

getDiscordUser().catch(() => undefined);

const { App, mountOffice } = await import("./hotRoot.tsx");
mountOffice(import.meta.url);

export { App };
