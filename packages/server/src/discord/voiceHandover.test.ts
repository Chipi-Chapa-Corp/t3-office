import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { GUILD_ID, startFakeDiscord, type FakeDiscord } from "./fakeDiscord.ts";

const serverDir = fileURLToPath(new URL("../..", import.meta.url));
const require = createRequire(import.meta.url);
const redirectDiscord = (api: string) =>
  `data:text/javascript,${encodeURIComponent(
    `import discord from ${JSON.stringify(pathToFileURL(require.resolve("discord.js")).href)};
     discord.DefaultRestOptions.api = ${JSON.stringify(api)};`,
  )}`;

let compiled: string;
const cleanups: (() => unknown)[] = [];

beforeAll(() => {
  compiled = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-compiled-"));
  execFileSync(process.execPath, [
    require.resolve("typescript/bin/tsc"),
    ...["-p", serverDir, "--outDir", compiled, "--noCheck", "--declaration", "false", "--incremental", "false"],
  ]);
}, 60_000);

afterAll(() => fs.rmSync(compiled, { recursive: true, force: true }));

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const { port } = probe.address() as net.AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

async function deployOffice(discord: FakeDiscord) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-call-"));
  const port = await freePort();
  const addRelease = (name: string, changedFile?: string) => {
    const release = path.join(root, name, "packages/server");
    fs.cpSync(compiled, path.join(release, "dist"), { recursive: true });
    fs.copyFileSync(path.join(serverDir, "package.json"), path.join(release, "package.json"));
    fs.symlinkSync(path.join(serverDir, "node_modules"), path.join(release, "node_modules"));
    if (changedFile) fs.appendFileSync(path.join(release, "dist", changedFile), `\n// ${name}\n`);
  };
  addRelease("v1");
  fs.writeFileSync(path.join(root, "current"), "v1");
  let log = "";
  const supervisor: ChildProcess = spawn(
    process.execPath,
    ["--import", redirectDiscord(discord.api), path.join(root, "v1/packages/server/dist/supervisor.js")],
    {
      env: {
        ...process.env,
        NODE_NO_WARNINGS: "1",
        NODE_TLS_REJECT_UNAUTHORIZED: "0",
        PORT: String(port),
        T3_OFFICE_RELEASES_DIR: root,
        T3_OFFICE_STATE_FILE: path.join(root, "state/hosts.json"),
        DISCORD_BOT_TOKEN: "token",
        DISCORD_GUILD_ID: GUILD_ID,
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  supervisor.stdout!.on("data", (chunk) => (log += String(chunk)));
  supervisor.stderr!.on("data", (chunk) => (log += String(chunk)));
  const everyProcessExited = once(supervisor, "close");
  cleanups.push(async () => {
    supervisor.kill("SIGTERM");
    await everyProcessExited;
    fs.rmSync(root, { recursive: true, force: true });
  });
  return {
    supervisor,
    joinedCalls: () => log.split("Joined voice channel").length - 1,
    voiceLineRelease: () => fs.readFileSync(path.join(root, "voice-line"), "utf8"),
    async deploy(name: string, changedFile?: string) {
      addRelease(name, changedFile);
      fs.writeFileSync(path.join(root, "next.tmp"), name);
      fs.renameSync(path.join(root, "next.tmp"), path.join(root, "next"));
      const result = path.join(root, "result");
      await expect
        .poll(() => fs.existsSync(result) && fs.readFileSync(result, "utf8"), { timeout: 20_000 })
        .toBe(`ok ${name}`);
    },
  };
}

describe("deploying the server during a voice call", { timeout: 60_000 }, () => {
  it("keeps the same voice connection through server versions and replaces the voice line only after the call", async () => {
    const discord = await startFakeDiscord(true);
    cleanups.push(() => discord.close());
    const office = await deployOffice(discord);
    await expect.poll(office.joinedCalls, { timeout: 15_000 }).toBe(1);
    const callStart = ["bot joined", "voice connected"];
    expect(discord.callEvents).toEqual(callStart);

    const packetsBefore = discord.voicePackets();
    await office.deploy("v2", "index.js");
    expect(office.joinedCalls()).toBe(2);
    await expect.poll(discord.voicePackets).toBeGreaterThan(packetsBefore);
    await office.deploy("v3", "discord/voiceLine.js");
    expect(office.joinedCalls()).toBe(3);
    expect(discord.callEvents).toEqual(callStart);
    expect(office.voiceLineRelease()).toBe("v1");

    discord.hangUpEveryone();
    await expect.poll(() => discord.callEvents).toContain("bot left");
    await expect.poll(office.voiceLineRelease, { timeout: 5_000 }).toBe("v3");
  });

  it("leaves the call when the office stops", async () => {
    const discord = await startFakeDiscord(true);
    cleanups.push(() => discord.close());
    const office = await deployOffice(discord);
    await expect.poll(office.joinedCalls, { timeout: 15_000 }).toBe(1);
    office.supervisor.kill("SIGTERM");
    await expect.poll(() => discord.callEvents, { timeout: 5_000 }).toContain("bot left");
  });
});
