import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { FurnitureKind } from "@t3-office/protocol";
import { startOfficeServer } from "../../../server/src/index.ts";

export const CLIENT_ID = "1581812710532976692";
export const GUILD_ID = "guild";
export const USER = { id: "42", username: "newcomer", global_name: "Newcomer" };

const DISCORD_API_MS = 120;

const FURNITURE =
  "jukebox 186 2022 0|sofa 454 2024 0|spray_rack 908 2024 0|arcade 778 2040 0|slot_machine 866 2024 0|plant 946 2024 0|plant 386 2024 0|plant 96 2128 180|plant 386 2128 180|espresso_bar 436 2128 180|synth_station 496 2124 180|mop_bucket 904 2128 180|vending_machine 844 2128 180|plant 946 2128 180|aquarium 946 2076 90|neon_sign 824 2024 0|floor_lamp 138 2128 0|bookshelf 532 2024 0|beanbag 546 2126 0|ping_pong 656 2076 0|chess_table 784 2126 0|armchair 221 2024 346|plant 98 2206 0|floor_lamp 98 2266 0|fireplace 112 2320 270|coffee_table 190 2305 0|aquarium 432 2204 0|espresso_bar 462 2270 90|synth_station 382 2256 0|arcade 458 2330 90|beanbag 370 2322 0|plant 96 2534 0|floor_lamp 466 2534 0";

function writeState(): string {
  const furniture = FURNITURE.split("|").map((line, index) => {
    const [kind, x, y, degrees] = line.split(" ");
    return {
      id: `startup-furniture-${index}`,
      kind: kind as FurnitureKind,
      x: Number(x),
      y: Number(y),
      rotation: (Number(degrees) * Math.PI) / 180,
      lit: true,
    };
  });
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-startup-")), "state.json");
  fs.writeFileSync(file, JSON.stringify({ hosts: [], furniture }));
  return file;
}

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
    stateFile: writeState(),
    staticWebDir,
    discordClientId: CLIENT_ID,
    discordClientSecret: "secret",
    discordGuildId: GUILD_ID,
    publicOrigin: "https://office.test",
  });
  return server.port;
}
