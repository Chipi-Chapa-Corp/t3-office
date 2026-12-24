import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Frame } from "playwright-core";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startOfficeServer, type RunningOfficeServer } from "../../server/src/index.ts";
import { Spectator } from "./office.ts";

const webDir = fileURLToPath(new URL("../../web", import.meta.url));
const root = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-live-update-"));
const live = path.join(root, "live");
const screenshots = process.env.LIVE_UPDATE_SCREENSHOTS;
const DISCORD_HOST = "1.discordsays.com";
let browser: Browser;
let port: number;
let proxy: http.Server;
let officeUrl: string;

function findChrome(): string {
  const cache = path.join(os.homedir(), ".cache/ms-playwright");
  const cached = fs.existsSync(cache)
    ? fs.readdirSync(cache).filter((name) => name.startsWith("chromium-"))
    : [];
  const candidates = [
    "/usr/bin/google-chrome",
    ...cached.map((name) => path.join(cache, name, "chrome-linux64/chrome")),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate))!;
}

const FAKE_DISCORD = (officeUrl: string) => `<body style="margin:0"><script>
  window.handshakes = 0;
  addEventListener("message", ({ data: [op, payload], source }) => {
    const reply = (message) => source.postMessage([1, message], "*");
    if (op === 0 && ++window.handshakes === 1) {
      reply({ cmd: "DISPATCH", evt: "READY", nonce: null, data: { v: 1, config: { api_endpoint: "", environment: "production" }, user: { id: "7", username: "player", discriminator: "0" } } });
    }
    if (op !== 1) return;
    const user = { id: "7", username: "player", global_name: "Player", discriminator: "0", public_flags: 0 };
    const answers = {
      AUTHORIZE: { code: "code" },
      AUTHENTICATE: { access_token: "token", user, scopes: [], expires: "", application: { id: "1", name: "office", description: "" } },
      SUBSCRIBE: { evt: payload.evt },
    };
    reply({ cmd: payload.cmd, evt: null, nonce: payload.nonce, data: answers[payload.cmd] });
  });
</script><iframe src="${officeUrl}/?frame_id=f&instance_id=i&platform=desktop&channel_id=1&guild_id=2" style="border:0;width:100vw;height:100vh"></iframe></body>`;

function deployNextFrontend(nextEntry: string): void {
  const manifestFile = path.join(live, "build-manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  const entry = path.basename(manifest.entryJs);
  const assets = path.join(live, "assets");
  for (const name of fs.readdirSync(assets).filter((file) => file.endsWith(".js"))) {
    const code = fs.readFileSync(path.join(assets, name), "utf8").replaceAll(entry, nextEntry);
    fs.writeFileSync(path.join(assets, name === entry ? nextEntry : name), code);
  }
  fs.writeFileSync(
    `${manifestFile}.next`,
    JSON.stringify({ ...manifest, buildId: nextEntry, entryJs: `/assets/${nextEntry}` }),
  );
  fs.renameSync(`${manifestFile}.next`, manifestFile);
}

async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const { port } = probe.address() as net.AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

async function startDiscordProxy(): Promise<http.Server> {
  const forward = ({ url, method, headers }: http.IncomingMessage) =>
    http.request({ port, host: "127.0.0.1", path: url!.replace(/^\/\.proxy/, ""), method, headers });
  const server = http.createServer((request, response) => {
    const forwarded = forward(request).on("response", (answer) => {
      response.writeHead(answer.statusCode!, answer.headers);
      answer.pipe(response);
    });
    forwarded.on("error", () => response.destroy());
    request.pipe(forwarded);
  });
  server.on("upgrade", (request, socket) => {
    const forwarded = forward(request).on("upgrade", ({ rawHeaders }, officeSocket) => {
      const headers = rawHeaders.map((value, index) => (index % 2 === 0 ? `${value}: ` : `${value}\r\n`));
      socket.write(`HTTP/1.1 101 Switching Protocols\r\n${headers.join("")}\r\n`);
      officeSocket.on("error", () => socket.destroy()).pipe(socket);
      socket.on("error", () => officeSocket.destroy()).pipe(officeSocket);
    });
    forwarded.on("error", () => socket.destroy()).end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return server;
}

beforeAll(async () => {
  execFileSync(process.execPath, [
    path.join(webDir, "node_modules/vite/bin/vite.js"),
    ...["build", webDir, "--outDir", live, "--emptyOutDir", "--logLevel", "error"],
  ], { env: { ...process.env, NODE_ENV: "production" } });
  port = await freePort();
  proxy = await startDiscordProxy();
  officeUrl = `http://${DISCORD_HOST}:${(proxy.address() as net.AddressInfo).port}`;
  browser = await chromium.launch({
    executablePath: findChrome(),
    args: ["--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--mute-audio", "--disable-features=LocalNetworkAccessChecks", `--host-resolver-rules=MAP ${DISCORD_HOST} 127.0.0.1`, `--unsafely-treat-insecure-origin-as-secure=${officeUrl}`, "--allow-running-insecure-content"],
  });
}, 120_000);

afterAll(async () => {
  await browser.close();
  proxy.close();
  fs.rmSync(root, { recursive: true, force: true });
}, 60_000);

it("shows what stays behind", { timeout: 540_000 }, async () => {
  const server = await startOfficeServer({ port, host: "127.0.0.1", demoMode: true, staticWebDir: live, stateFile: path.join(root, "state/hosts.json") });
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  page.setDefaultTimeout(200_000);
  await page.route("https://discord.com/office", (route) => route.fulfill({ contentType: "text/html", body: FAKE_DISCORD(officeUrl) }));
  await page.route("**/api/discord/config", (route) => route.fulfill({ json: { enabled: true, clientId: "1" } }));
  await page.route("**/api/discord/token", (route) => route.fulfill({ json: { access_token: "token", user: { userId: "7", displayName: "Player" } } }));
  await page.goto("https://discord.com/office");
  const office = page.frames().find((frame) => frame.url().includes("frame_id")) as Frame;
  await office.locator("canvas").first().waitFor();
  await office.locator(".office-loader").waitFor({ state: "detached" });
  await page.waitForTimeout(15_000);
  const inspector = await page.context().newCDPSession(office);
  const measure = async (name: string) => {
    for (let i = 0; i < 3; i += 1) await inspector.send("HeapProfiler.collectGarbage");
    const { usedSize, backingStorageSize } = await inspector.send("Runtime.getHeapUsage");
    console.log(`SIZE ${name} heap ${(usedSize / 1e6).toFixed(2)} buffers ${(backingStorageSize / 1e6).toFixed(2)}`);
    const file = fs.openSync(`/tmp/touch-heap-${name}.json`, "w");
    const add = ({ chunk }: { chunk: string }) => void fs.writeSync(file, chunk);
    inspector.on("HeapProfiler.addHeapSnapshotChunk", add);
    await inspector.send("HeapProfiler.takeHeapSnapshot", { reportProgress: false });
    inspector.off("HeapProfiler.addHeapSnapshotChunk", add);
    fs.closeSync(file);
  };
  await measure("0");
  for (const version of [1, 2]) {
    await office.evaluate(() => void (document.querySelector("canvas")!.dataset.version = "previous"));
    deployNextFrontend(`index-next${version}.js`);
    await office.waitForFunction(() => {
      const canvases = document.querySelectorAll("canvas");
      return canvases.length === 1 && canvases[0]!.dataset.version !== "previous" && !document.querySelector(".office-loader");
    }, null, { timeout: 200_000 });
    await page.waitForTimeout(15_000);
    await measure(`${version}`);
  }
  await page.close();
  await server.close();
});
