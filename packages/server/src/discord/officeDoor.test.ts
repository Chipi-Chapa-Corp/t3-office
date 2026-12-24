import http from "node:http";
import type { AddressInfo } from "node:net";
import { Client, REST } from "discord.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DOOR_COMMANDS, createDoorMessage, openOfficeDoor, registerCommands } from "./officeDoor.ts";

const APP = "100000000000000001";
const LAUNCH = { id: "1", type: 4, name: "launch", description: "Launch", handler: 2 };
const VAKHTER = { type: 1, name: "vakhter", description: "old" };

describe("the door to the office in Discord", () => {
  let requests: { method: string; url: string; body: { type?: number; data?: { content: string } } }[];
  let refusesToLaunch: boolean;
  let server: http.Server;
  let options: { api: string };

  beforeEach(async () => {
    requests = [];
    refusesToLaunch = false;
    server = http.createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const text = Buffer.concat(chunks).toString();
      const body = text ? JSON.parse(text) : {};
      requests.push({ method: req.method!, url: req.url!, body });
      const isRefused = refusesToLaunch && body.type === 12;
      res.writeHead(isRefused ? 400 : 200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(isRefused ? { code: 50039, message: "Invalid Activity Action" } : req.method === "GET" ? [LAUNCH, VAKHTER] : {}));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    options = { api: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
  });
  afterEach(() => new Promise((resolve) => server.close(resolve)));

  const click = (data: Record<string, unknown>) => {
    const client = new Client({ intents: [], rest: options });
    openOfficeDoor(client);
    const user = { id: "2", username: "ann", discriminator: "0", avatar: null };
    const interaction = { id: "3", application_id: APP, token: "token", version: 1, channel_id: "4", user, entitlements: [], authorizing_integration_owners: {}, ...data };
    const { InteractionCreate } = (client as unknown as { actions: { InteractionCreate: { handle(raw: unknown): void } } }).actions;
    InteractionCreate.handle(interaction);
  };
  const callbacks = () => requests.filter(({ url }) => url.startsWith("/v10/interactions/3/token/callback"));

  const resolved = { users: { 5: { id: "5", username: "vakhter", discriminator: "0", avatar: null, bot: true } } };
  const button = createDoorMessage().components[0]!.toJSON().components[0]!;
  const ways = {
    "a right click on Vakhter": { type: 2, data: { id: "6", type: 2, name: "Войти в офис", target_id: "5", resolved } },
    "the slash command": { type: 2, data: { id: "7", type: 1, name: "office" } },
    "the button under a message": {
      type: 3,
      data: { component_type: 2, custom_id: "custom_id" in button ? button.custom_id : "" },
      message: { id: "8", channel_id: "4", author: { id: "5", username: "vakhter", discriminator: "0", avatar: null }, content: "", embeds: [], attachments: [], components: [], mentions: [], type: 0 },
    },
  };

  it.each(Object.entries(ways))("opens with %s", async (_, data) => {
    click(data);
    await vi.waitFor(() => expect(callbacks()).toHaveLength(1));
    expect(callbacks()[0]!.body).toEqual({ type: 12 });
  });

  it("says why when Discord refuses", async () => {
    refusesToLaunch = true;
    click(ways["the slash command"]);
    await vi.waitFor(() => expect(callbacks()).toHaveLength(2));
    expect(callbacks()[1]!.body).toMatchObject({ type: 4, data: { content: expect.stringContaining("Invalid Activity Action"), flags: 64 } });
  });

  it("leaves other commands alone", async () => {
    click({ type: 2, data: { id: "9", type: 1, name: "vakhter" } });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(callbacks()).toEqual([]);
  });

  it("keeps the command that launches the Activity from the app list", async () => {
    await registerCommands(new REST(options).setToken("token"), APP, undefined, DOOR_COMMANDS);
    const saved = requests.find(({ method }) => method === "PUT")!;
    expect(saved.url).toBe(`/v10/applications/${APP}/commands`);
    expect(saved.body).toMatchObject([LAUNCH, { type: 2, name: "Войти в офис" }, { type: 1, name: "office" }]);
  });

  it("does not touch global commands when it serves one server", async () => {
    await registerCommands(new REST(options).setToken("token"), APP, "200000000000000002", DOOR_COMMANDS);
    expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([`PUT /v10/applications/${APP}/guilds/200000000000000002/commands`]);
  });
});
