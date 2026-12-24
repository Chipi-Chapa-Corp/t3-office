import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Frame, type Page } from "playwright-core";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startOfficeServer, type RunningOfficeServer } from "../../server/src/index.ts";
import { TestSocket } from "../../server/src/testSocket.ts";
import { readHeap, weightOfSurvivors } from "./heap.ts";
import { Spectator } from "./office.ts";
import { skipDrawing } from "./skipDrawing.ts";

const webDir = fileURLToPath(new URL("../../web", import.meta.url));
const root = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-live-update-"));
const live = path.join(root, "live");
const screenshots = process.env.LIVE_UPDATE_SCREENSHOTS;
const builtFrontend = process.env.LIVE_UPDATE_DIST;
const DISCORD_HOST = "1.discordsays.com";
const BUMP_OF_A_PASSER_BY = 40;
const SETTLES_MS = 3_500;
const MOST_SURVIVING_MB = 14;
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

function deployNextFrontend(name: string): void {
  const manifestFile = path.join(live, "build-manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  const entry = path.basename(manifest.entryJs, ".js");
  const assets = path.join(live, "assets");
  const scripts = fs.readdirSync(assets).filter((file) => file.endsWith(".js"));
  const codeOf = (script: string) => fs.readFileSync(path.join(assets, script), "utf8");
  const changed = new Set([entry]);
  for (const chunk of changed) for (const script of scripts) if (codeOf(script).includes(`${chunk}.js`)) changed.add(path.basename(script, ".js"));
  const rename = (text: string) => [...changed].reduce((renamed, chunk) => renamed.replaceAll(`${chunk}.js`, `${chunk}-${name}.js`), text);
  for (const chunk of changed) fs.writeFileSync(path.join(assets, `${chunk}-${name}.js`), rename(codeOf(`${chunk}.js`)));
  const page = path.join(live, "index.html");
  const publish = (text: string) => rename(text).replaceAll(manifest.buildId, `version ${name}`);
  fs.writeFileSync(page, publish(fs.readFileSync(page, "utf8")));
  fs.writeFileSync(`${manifestFile}.next`, publish(JSON.stringify(manifest)));
  fs.renameSync(`${manifestFile}.next`, manifestFile);
}

function distanceTo(place: { readonly x: number; readonly y: number }, watcher: Spectator): number {
  const { x, y } = watcher.position("Player");
  return Math.hypot(x - place.x, y - place.y);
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
    const forwarded = forward(request).on("upgrade", ({ rawHeaders }, officeSocket, firstMessages) => {
      const headers = rawHeaders.map((value, index) => (index % 2 === 0 ? `${value}: ` : `${value}\r\n`));
      socket.write(`HTTP/1.1 101 Switching Protocols\r\n${headers.join("")}\r\n`);
      socket.write(firstMessages);
      officeSocket.on("error", () => socket.destroy()).pipe(socket);
      socket.on("error", () => officeSocket.destroy()).pipe(officeSocket);
    });
    forwarded.on("error", () => socket.destroy()).end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return server;
}

beforeAll(async () => {
  if (builtFrontend) fs.cpSync(builtFrontend, live, { recursive: true });
  else execFileSync(process.execPath, [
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

const start = (state: string): Promise<RunningOfficeServer> =>
  startOfficeServer({
    port,
    host: "127.0.0.1",
    demoMode: true,
    staticWebDir: live,
    stateFile: path.join(root, state, "hosts.json"),
  });

async function openActivity(page: Page): Promise<Frame> {
  page.setDefaultTimeout(120_000);
  await page.addInitScript(skipDrawing);
  await page.route("https://discord.com/office", (route) =>
    route.fulfill({ contentType: "text/html", body: FAKE_DISCORD(officeUrl) }),
  );
  await page.route("**/api/discord/config", (route) =>
    route.fulfill({ json: { enabled: true, clientId: "1" } }),
  );
  await page.route("**/api/discord/token", (route) =>
    route.fulfill({ json: { access_token: "token", user: { userId: "7", displayName: "Player" } } }),
  );
  await page.goto("https://discord.com/office");
  const office = page.frames().find((frame) => frame.url().includes("frame_id")) as Frame;
  await office.locator("canvas").first().waitFor();
  await office.locator(".office-loader").waitFor({ state: "detached" });
  return office;
}

it("draws on a whiteboard inside Discord without asking any foreign address", { timeout: 300_000 }, async () => {
  const server = await start("board");
  const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
  const hosts = new Set<string>();
  page.on("request", (request) => {
    if (request.url().startsWith("http")) hosts.add(new URL(request.url()).hostname);
  });
  const office = await openActivity(page);
  const bystander = await TestSocket.connect(port);
  bystander.send({ type: "join", name: "Bystander" });
  const { x, y } = (await bystander.waitFor("welcome")).avatars.find(({ name }) => name === "Player")!;
  bystander.send({ type: "place_furniture", kind: "whiteboard", x, y: y - 30, rotation: 0 });
  const { furniture } = await bystander.waitFor("furniture_sync", (sync) => sync.furniture.some(({ kind }) => kind === "whiteboard"));
  bystander.send({ type: "watch_boards", boards: [furniture.find(({ kind }) => kind === "whiteboard")!.id] });
  await page.locator("iframe").focus();
  await expect
    .poll(async () => {
      await page.keyboard.press("e");
      return office.locator(".excalidraw canvas.interactive").count();
    }, { timeout: 60_000, interval: 2_000 })
    .toBe(1);
  await page.keyboard.press("t");
  await page.mouse.click(500, 320);
  await page.keyboard.type("Привіт, hello");
  await page.keyboard.press("Escape");
  const { picture } = await bystander.waitFor("board_pictured", ({ picture }) => picture !== null, 60_000);
  expect(picture!.image).toMatch(/^data:image\/webp;base64,/);
  expect(await office.evaluate(() => [...document.fonts].some(({ family, status }) => family === "Excalifont" && status === "loaded"))).toBe(true);
  expect([...hosts].toSorted()).toEqual([DISCORD_HOST, "discord.com"]);
  bystander.close();
  await page.close();
  await server.close();
});

it("opens the version it already has after an update, then brings in the new one", { timeout: 300_000 }, async () => {
  const server = await start("reopened");
  const context = await browser.newContext({ viewport: { width: 640, height: 400 } });
  const keptVersion = (office: Frame) =>
    office.evaluate(() => {
      const kept = localStorage.getItem("t3-office:kept-version");
      return kept && (JSON.parse(kept).build.buildId as string);
    });
  const first = await context.newPage();
  const opened = await openActivity(first);
  await expect.poll(() => keptVersion(opened)).not.toBeNull();
  await first.close();

  deployNextFrontend("reopened");
  const second = await context.newPage();
  const office = await openActivity(second);
  expect(await keptVersion(office)).toBeNull();
  await expect.poll(() => keptVersion(office), { timeout: 90_000, interval: 500 }).toBe("version reopened");
  await office.locator(".office-loader").waitFor({ state: "detached" });
  await context.close();
  await server.close();
});

it("keeps an open Activity in place while the frontend and then the server are replaced", { timeout: 300_000 }, async () => {
  let server = await start("state");
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  const crashes: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("the office crashed")) crashes.push(message.text());
  });
  const office = await openActivity(page);

  const spectator = new Spectator(port);
  await office.locator("canvas").first().click({ position: { x: 320, y: 120 } });
  await expect.poll(() => spectator.position("Player")).toBeDefined();
  const entrance = spectator.position("Player");
  await page.keyboard.down("d");
  await expect.poll(() => distanceTo(entrance, spectator), { timeout: 20_000, interval: 50 }).toBeGreaterThan(100);
  await page.keyboard.up("d");
  await page.mouse.wheel(0, 700);
  await office.getByRole("button", { name: "Threads", exact: true }).click();
  const filter = office.getByPlaceholder("Filter threads…");
  await filter.fill("release notes");
  await page.waitForTimeout(500);
  const position = spectator.position("Player");
  const takeScreenshot = async (name: string) => {
    if (screenshots) await page.screenshot({ path: path.join(screenshots, `${name}.png`) });
  };
  await takeScreenshot("before");
  await office.evaluate(() => {
    const canvas = document.querySelector("canvas")!;
    canvas.dataset.version = "previous";
    const seen = { blankFrames: 0 };
    Object.assign(globalThis, { seen, previousGraphics: canvas.getContext("webgl2") });
    const watch = () => {
      const covered = [...document.body.children].some((element) => element.querySelector("canvas") && !element.id);
      const isPlayable = document.querySelector("#root canvas") && !document.querySelector("#root .office-loader");
      if (!covered && !isPlayable) seen.blankFrames += 1;
      requestAnimationFrame(watch);
    };
    watch();
  });
  const expectSameOffice = async (watcher: Spectator) => {
    expect(crashes).toEqual([]);
    expect(await filter.inputValue()).toBe("release notes");
    expect(distanceTo(position, watcher)).toBeLessThan(BUMP_OF_A_PASSER_BY);
    expect(await office.getByText("Retry").count()).toBe(0);
    expect(await page.evaluate(() => Reflect.get(globalThis, "handshakes"))).toBe(1);
    expect(await office.evaluate(() => Reflect.get(globalThis, "seen"))).toEqual({ blankFrames: 0 });
  };

  const inspector = await page.context().newCDPSession(office);
  await office.evaluate((kind) => {
    const planted = kind === "objects" ? Array.from({ length: 45_000 }, (_, i) => ({ i, at: [i, i + 1] })) : kind === "buffer" ? new Float32Array(750_000).fill(1) : kind === "text" ? new TextDecoder().decode(new Uint8Array(3_000_000).map((_, i) => 97 + (i % 23))) : null;
    Object.assign(globalThis, { planted });
  }, process.env.PLANTED ?? "");
  await page.waitForTimeout(SETTLES_MS);
  const before = await readHeap(inspector);
  const previousWorkers = page.workers();
  expect(previousWorkers).not.toEqual([]);

  deployNextFrontend("next");
  await office.waitForFunction(
    () => {
      const canvases = document.querySelectorAll("canvas");
      const isNext = canvases.length === 1 && canvases[0]!.dataset.version !== "previous";
      return isNext && !document.querySelector(".office-loader");
    },
    null,
    { timeout: 90_000 },
  );
  await takeScreenshot("after-frontend");
  await expectSameOffice(spectator);
  const isPreviousGraphicsReleased = await office.evaluate(() => {
    const previousGraphics = Reflect.get(globalThis, "previousGraphics") as WebGL2RenderingContext;
    Reflect.deleteProperty(globalThis, "previousGraphics");
    return previousGraphics.isContextLost();
  });
  expect(isPreviousGraphicsReleased).toBe(true);
  await expect.poll(() => page.workers().filter((worker) => previousWorkers.includes(worker)).length).toBe(0);
  await page.waitForTimeout(SETTLES_MS);
  const after = await readHeap(inspector);
  const survivors = weightOfSurvivors(before, after) / 1e6;
  console.info(`${survivors.toFixed(2)} MB of data outlive an update, the program grows by ${((after.program - before.program) / 1e6).toFixed(2)} MB`);
  const total = ({ data }: typeof after) => [...data.values()].reduce((sum, size) => sum + size, 0) / 1e6;
  console.info(`RESULT planted ${process.env.PLANTED ?? "nothing"}: survivors ${survivors.toFixed(2)}, growth ${(total(after) - total(before)).toFixed(2)}, program ${((after.program - before.program) / 1e6).toFixed(2)}`);
  expect(survivors).toBeLessThan(MOST_SURVIVING_MB);
  expect(spectator.departures("Player")).toBe(0);
  spectator.close();

  await server.close({ stayInVoiceChannel: true });
  server = await start("state");
  const nextSpectator = new Spectator(port);
  await expect.poll(() => distanceTo(position, nextSpectator), { timeout: 10_000 }).toBeLessThan(BUMP_OF_A_PASSER_BY);
  await page.waitForTimeout(2_000);
  await takeScreenshot("after-server");
  await expectSameOffice(nextSpectator);
  nextSpectator.close();
  await page.close();
  await server.close();
});
