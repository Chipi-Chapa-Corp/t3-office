import { startOfficeServer } from "../../../server/src/index.ts";
import { writeState } from "../office.ts";

export const CLIENT_ID = "1581812710532976692";
export const GUILD_ID = "guild";
export const USER = { id: "42", username: "newcomer", global_name: "Newcomer" };

const DISCORD_API_MS = 120;

function answerDiscordApi(url: string): object | null {
  switch (url) {
    case "https://discord.com/api/oauth2/token":
      return { access_token: "access" };
    case "https://discord.com/api/v10/users/@me":
      return USER;
    case "https://discord.com/api/v10/users/@me/guilds":
      return [{ id: GUILD_ID }];
    default:
      return null;
  }
}

const networkFetch = globalThis.fetch;

export async function startOffice(staticWebDir: string): Promise<number> {
  globalThis.fetch = async (input, init) => {
    const answer = answerDiscordApi(String(input));
    if (!answer) return networkFetch(input, init);
    await new Promise((resolve) => setTimeout(resolve, DISCORD_API_MS));
    return Response.json(answer);
  };
  const server = await startOfficeServer({
    port: 0,
    demoMode: true,
    stateFile: writeState("startup"),
    staticWebDir,
    discordClientId: CLIENT_ID,
    discordClientSecret: "secret",
    discordGuildId: GUILD_ID,
    publicOrigin: "https://office.test",
  });
  return server.port;
}
