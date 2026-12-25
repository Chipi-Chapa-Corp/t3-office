import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, it } from "vitest";
import { GUILD_ID, startFakeDiscord } from "./fakeDiscord.js";
const serverDir = fileURLToPath(new URL("../..", import.meta.url));
const require = createRequire(import.meta.url);
const redirectDiscord = (api) => `data:text/javascript,${encodeURIComponent(`import discord from ${JSON.stringify(pathToFileURL(require.resolve("discord.js")).href)};
     discord.DefaultRestOptions.api = ${JSON.stringify(api)};`)}`;
let compiled;
beforeAll(() => {
    compiled = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-compiled-"));
    execFileSync(process.execPath, [
        path.join(path.dirname(require.resolve("typescript/package.json")), "bin/tsc"),
        ...["-p", serverDir, "--outDir", compiled, "--noCheck", "--declaration", "false", "--incremental", "false"],
    ]);
}, 60_000);
afterAll(() => fs.rmSync(compiled, { recursive: true, force: true }));
async function freePort() {
    const probe = net.createServer();
    await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
    const { port } = probe.address();
    await new Promise((resolve) => probe.close(resolve));
    return port;
}
async function deployOffice(discord, { expect, onTestFinished }) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-call-"));
    const port = await freePort();
    const addRelease = (name, changedFile) => {
        const release = path.join(root, name, "packages/server");
        fs.cpSync(compiled, path.join(release, "dist"), { recursive: true });
        fs.copyFileSync(path.join(serverDir, "package.json"), path.join(release, "package.json"));
        fs.symlinkSync(path.join(serverDir, "node_modules"), path.join(release, "node_modules"));
        if (changedFile)
            fs.appendFileSync(path.join(release, "dist", changedFile), `\n// ${name}\n`);
    };
    addRelease("v1");
    fs.writeFileSync(path.join(root, "current"), "v1");
    let log = "";
    let isStopping = false;
    const startContainer = (entry, isRestarted) => {
        let main;
        let exited;
        const start = () => {
            const release = fs.readFileSync(path.join(root, "current"), "utf8");
            main = spawn(process.execPath, ["--import", redirectDiscord(discord.api), path.join(root, release, "packages/server/dist", entry)], {
                env: {
                    ...process.env,
                    NODE_NO_WARNINGS: "1",
                    NODE_TLS_REJECT_UNAUTHORIZED: "0",
                    PORT: String(port),
                    T3_OFFICE_RELEASES_DIR: root,
                    T3_OFFICE_STATE_FILE: path.join(root, "state/hosts.json"),
                    T3_OFFICE_VOICE_LINE: path.join(root, "voice-line.sock"),
                    DISCORD_BOT_TOKEN: "token",
                    DISCORD_GUILD_ID: GUILD_ID,
                },
                stdio: ["ignore", "pipe", "pipe"],
            });
            main.stdout.on("data", (chunk) => (log += String(chunk)));
            main.stderr.on("data", (chunk) => (log += String(chunk)));
            exited = once(main, "close");
            if (isRestarted)
                main.once("close", () => isStopping || start());
        };
        start();
        return {
            start,
            stop: async () => {
                main.kill("SIGTERM");
                await exited;
            },
        };
    };
    const app = startContainer("supervisor.js", false);
    const voice = startContainer("discord/voiceLineProcess.js", true);
    const stop = async () => {
        isStopping = true;
        await Promise.all([app.stop(), voice.stop()]);
    };
    onTestFinished(async () => {
        await stop();
        fs.rmSync(root, { recursive: true, force: true });
    });
    return {
        stop,
        async replaceContainer(name) {
            addRelease(name);
            await app.stop();
            fs.writeFileSync(path.join(root, "current"), name);
            app.start();
        },
        joinedCalls: () => log.split("Joined voice channel").length - 1,
        voiceLineRelease: () => fs.readFileSync(path.join(root, "voice-line"), "utf8"),
        async deploy(name, changedFile) {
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
describe.concurrent("deploying the server during a voice call", { timeout: 60_000 }, () => {
    it("keeps the same voice connection through server versions and replaces the voice line only after the call", async (context) => {
        const { expect } = context;
        const discord = await startFakeDiscord(true);
        context.onTestFinished(() => discord.close());
        const office = await deployOffice(discord, context);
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
    it("keeps the same voice connection when the whole container is replaced", async (context) => {
        const { expect } = context;
        const discord = await startFakeDiscord(true);
        context.onTestFinished(() => discord.close());
        const office = await deployOffice(discord, context);
        await expect.poll(office.joinedCalls, { timeout: 15_000 }).toBe(1);
        const packetsBefore = discord.voicePackets();
        await office.replaceContainer("v2");
        await expect.poll(office.joinedCalls, { timeout: 15_000 }).toBe(2);
        await expect.poll(discord.voicePackets).toBeGreaterThan(packetsBefore);
        expect(discord.callEvents).toEqual(["bot joined", "voice connected"]);
    });
    it("leaves the call when the office stops", async (context) => {
        const { expect } = context;
        const discord = await startFakeDiscord(true);
        context.onTestFinished(() => discord.close());
        const office = await deployOffice(discord, context);
        await expect.poll(office.joinedCalls, { timeout: 15_000 }).toBe(1);
        await office.stop();
        await expect.poll(() => discord.callEvents, { timeout: 5_000 }).toContain("bot left");
    });
});
