import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { chromium, type BrowserContext, type CDPSession } from "playwright-core";
import { FakeDiscord, NETWORKS, type Transfer } from "./discord.ts";
import { startOffice } from "./office.ts";
import { skipDrawing } from "../skipDrawing.ts";

const { values: options } = parseArgs({
  options: {
    dist: { type: "string", multiple: true, default: [path.resolve(import.meta.dirname, "../../../web/dist")] },
    network: { type: "string", default: "fast" },
    throttle: { type: "string", default: "1" },
    runs: { type: "string", default: "20" },
    chrome: { type: "string" },
    angle: { type: "string", default: "gl-egl" },
    out: { type: "string" },
    profile: { type: "string" },
    screenshot: { type: "string" },
    budget: { type: "string" },
    timeout: { type: "string", default: "100000" },
  },
});

interface Probe {
  marks: Record<string, number>;
  percents: Array<readonly [number, string]>;
  longTasks: Array<readonly [number, number]>;
  programs: Array<readonly [number, string]>;
  rushed: Array<readonly [number, string]>;
  unused: string[];
  shaderWaits: Array<readonly [number, number]>;
  shaderWaitMs: number;
  geometry: Array<readonly [number, number]>;
  frames: number[];
}

declare global {
  interface Window {
    startupProbe: Probe;
    launchActivity(): void;
  }
}

function installProbe(): void {
  if (!location.hostname.endsWith(".discordsays.com")) return;
  const probe: Probe = { marks: {}, percents: [], longTasks: [], programs: [], rushed: [], unused: [], shaderWaits: [], shaderWaitMs: 0, geometry: [], frames: [] };
  window.startupProbe = probe;
  const mark = (name: string) => void (probe.marks[name] ??= performance.now());
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) probe.longTasks.push([entry.startTime, entry.duration]);
  }).observe({ type: "longtask", buffered: true });
  new MutationObserver(() => {
    if (document.querySelector("canvas")) mark("canvas");
    const loader = document.querySelector(".office-loader");
    if (loader) mark("loaderShown");
    else if (probe.marks.loaderShown !== undefined && probe.marks.joined !== undefined) mark("loaderGone");
    const percent = document.querySelector(".office-loader-pct")?.textContent;
    if (percent && probe.percents.at(-1)?.[1] !== percent) probe.percents.push([performance.now(), percent]);
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class"] });
  const countFrame = (now: number) => {
    probe.frames.push(now);
    requestAnimationFrame(countFrame);
  };
  requestAnimationFrame(countFrame);
  const gl = WebGL2RenderingContext.prototype;
  const COMPLETION_STATUS = 0x91b1;
  const requestedInThisTask = new Map<WebGLProgram, string>();
  const neverUsed = new Map<WebGLProgram, string>();
  Object.defineProperty(probe, "unused", { enumerable: true, get: () => [...neverUsed.values()] });
  const useProgram = gl.useProgram;
  gl.useProgram = function (program) {
    if (program) neverUsed.delete(program);
    useProgram.call(this, program);
  };
  const linkProgram = gl.linkProgram;
  gl.linkProgram = function (program) {
    const source = this.getAttachedShaders(program)!.map((shader) => this.getShaderSource(shader)).join("\n");
    probe.programs.push([performance.now(), source]);
    if (requestedInThisTask.size === 0) setTimeout(() => requestedInThisTask.clear());
    requestedInThisTask.set(program, source);
    neverUsed.set(program, source);
    linkProgram.call(this, program);
  };
  const bufferData = gl.bufferData;
  gl.bufferData = function (...args: unknown[]) {
    probe.geometry.push([performance.now(), typeof args[1] === "number" ? args[1] : (args[1] as ArrayBufferView).byteLength]);
    Reflect.apply(bufferData, this, args);
  };
  const getProgramParameter = gl.getProgramParameter;
  gl.getProgramParameter = function (program, name) {
    const startedAt = performance.now();
    const value: unknown = getProgramParameter.call(this, program, name);
    const waited = performance.now() - startedAt;
    probe.shaderWaitMs += waited;
    if (waited > 1) probe.shaderWaits.push([startedAt, waited]);
    if (name !== COMPLETION_STATUS && requestedInThisTask.has(program)) {
      probe.rushed.push([startedAt, requestedInThisTask.get(program)!]);
      requestedInThisTask.delete(program);
    }
    return value;
  };
  const NativeWebSocket = window.WebSocket;
  window.WebSocket = class extends NativeWebSocket {
    constructor(url: string | URL) {
      super(url);
      this.addEventListener("open", () => mark("socketOpen"));
      this.addEventListener("message", ({ data }) => {
        if (typeof data === "string" && data.startsWith('{"type":"welcome"')) mark("joined");
      });
    }
    override send(data: string | ArrayBufferLike | Blob | ArrayBufferView): void {
      if (typeof data === "string" && data.startsWith('{"type":"move"')) mark("walking");
      super.send(data);
    }
  };
  let step = 0;
  setInterval(() => {
    if (probe.marks.walking !== undefined || probe.marks.loaderGone === undefined) return;
    const codes = ["KeyA", "KeyW", "KeyD", "KeyS"];
    dispatchEvent(new KeyboardEvent("keyup", { code: codes[Math.floor(step / 6) % 4]! }));
    step += 1;
    dispatchEvent(new KeyboardEvent("keydown", { code: codes[Math.floor(step / 6) % 4]!, key: "w" }));
  }, 50);
}

interface Launch {
  readonly playable: number;
  readonly marks: Record<string, number>;
  readonly percents: Probe["percents"];
  readonly blockedMs: number;
  readonly mainCpuMs: number;
  readonly gpuProcessCpuMs: number;
  readonly shaderWaitMs: number;
  readonly programs: number;
  readonly rushed: Probe["rushed"];
  readonly unused: Probe["unused"];
  readonly shaderBytes: number;
  readonly shaders: Probe["programs"];
  readonly shaderWaits: Probe["shaderWaits"];
  readonly geometry: Probe["geometry"];
  readonly frames: readonly number[];
  readonly requests: number;
  readonly bytes: number;
  readonly rejected: number;
  readonly faults: readonly string[];
  readonly transfers: readonly Transfer[];
  readonly resources: ReadonlyArray<readonly [string, number, number]>;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function cpuClock(page: CDPSession, browser: CDPSession): Promise<{ readonly main: number; readonly gpu: number }> {
  const [{ metrics }, { processInfo }] = await Promise.all([
    page.send("Performance.getMetrics"),
    browser.send("SystemInfo.getProcessInfo"),
  ]);
  return {
    main: metrics.find((metric) => metric.name === "TaskDuration")!.value * 1000,
    gpu: processInfo.find((process) => process.type === "GPU")!.cpuTime * 1000,
  };
}

async function whenGpuRests(page: CDPSession, browser: CDPSession): Promise<void> {
  let { gpu } = await cpuClock(page, browser);
  for (let busyMs = Infinity; busyMs > 40; ) {
    await sleep(400);
    const now = (await cpuClock(page, browser)).gpu;
    busyMs = now - gpu;
    gpu = now;
  }
}

async function launch(context: BrowserContext, discord: FakeDiscord, name: string, isDrawn: boolean): Promise<Launch> {
  const page = await context.newPage();
  if (!isDrawn) await page.addInitScript(skipDrawing);
  if (process.env.DEBUG) page.on("console", (message) => console.error("console:", message.text().slice(0, 300)));
  page.on("pageerror", (error) => console.error("page error:", error.message));
  const faults: string[] = [];
  page.on("console", (message) => {
    if (/^\[t3-office\] .+ failed:/.test(message.text())) faults.push(message.text());
  });
  await page.goto("https://discord.com/", { timeout: Number(options.timeout) });
  const cdp = await context.newCDPSession(page);
  if (options.throttle !== "1") await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(options.throttle) });
  if (options.profile) {
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.setSamplingInterval", { interval: 500 });
    await cdp.send("Profiler.start");
  }
  await cdp.send("Performance.enable", { timeDomain: "threadTicks" });
  const browserCdp = await context.browser()!.newBrowserCDPSession();
  if (!options.budget) await whenGpuRests(cdp, browserCdp);
  const cpuBefore = await cpuClock(cdp, browserCdp);
  discord.transfers.length = 0;
  const clickedAt = await page.evaluate(() => {
    const now = performance.timeOrigin + performance.now();
    window.launchActivity();
    return now;
  });
  await page.waitForFunction(() => document.querySelector("iframe") !== null);
  const activity = page.frames().find((frame) => frame !== page.mainFrame())!;
  await activity.waitForURL(/discordsays/, { waitUntil: "commit" });
  await activity.waitForFunction(() => {
    const { walking, loaderGone } = window.startupProbe.marks;
    return walking !== undefined && loaderGone !== undefined;
  }, null, { timeout: Number(options.timeout) }).catch(async (error: unknown) => {
    await page.screenshot({ path: `${os.tmpdir()}/t3-office-startup-stuck.png` });
    const stuck = await activity.evaluate(() => ({ marks: window.startupProbe.marks, percent: window.startupProbe.percents.at(-1), longTasks: window.startupProbe.longTasks.filter(([, duration]) => duration > 1000), page: document.body.innerText }));
    console.error(`${name} never became playable:`, JSON.stringify(stuck));
    throw error;
  });
  const cpuAfter = await cpuClock(cdp, browserCdp);
  const transfers = [...discord.transfers];
  if (options.profile) {
    const { profile } = await cdp.send("Profiler.stop");
    fs.writeFileSync(`${options.profile}-${name}.cpuprofile`, JSON.stringify(profile));
  }
  const { probe, origin, resources } = await activity.evaluate(() => ({
    probe: window.startupProbe,
    origin: performance.timeOrigin,
    resources: (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).map(
      (entry) => [entry.name.replace(/^https:\/\/[^/]+/, ""), entry.startTime, entry.responseEnd] as const,
    ),
  }));
  if (options.screenshot) {
    await sleep(2500);
    await page.screenshot({ path: `${options.screenshot}-${name}.png` });
  }
  await page.close();
  const offset = origin - clickedAt;
  const marks = Object.fromEntries(Object.entries(probe.marks).map(([key, at]) => [key, at + offset]));
  const playable = Math.max(marks.walking!, marks.loaderGone!);
  return {
    playable,
    marks,
    percents: probe.percents.map(([at, percent]) => [at + offset, percent]),
    blockedMs: probe.longTasks
      .filter(([start]) => start + offset < playable)
      .reduce((total, [, duration]) => total + duration, 0),
    mainCpuMs: cpuAfter.main - cpuBefore.main,
    gpuProcessCpuMs: cpuAfter.gpu - cpuBefore.gpu,
    shaderWaitMs: probe.shaderWaitMs,
    programs: probe.programs.length,
    rushed: probe.rushed.map(([at, source]) => [at + offset, describeProgram(source)]),
    unused: probe.unused.map(describeProgram),
    shaderBytes: probe.programs.reduce((total, [, source]) => total + source.length, 0),
    shaders: probe.programs.map(([at, source]) => [at + offset, describeProgram(source)]),
    frames: probe.frames.map((at) => at + offset),
    shaderWaits: probe.shaderWaits.map(([at, waited]) => [at + offset, waited]),
    geometry: probe.geometry.map(([at, bytes]) => [at + offset, bytes]),
    requests: transfers.length,
    bytes: transfers.reduce((total, transfer) => total + transfer.bytes, 0),
    rejected: transfers.filter((transfer) => transfer.status >= 400).length,
    faults,
    transfers,
    resources: resources.map(([url, start, end]) => [url, start + offset, end + offset]),
  };
}

function describeProgram(source: string): string {
  const name = source.match(/#define SHADER_NAME (\S+)/)?.[1] ?? "";
  const features = new Set(source.match(/(?<=#define )(?:USE_\w+|ALPHATEST|DOUBLE_SIDED|FLIP_SIDED|DEPTH_PACKING)/g));
  return `${name} ${source.length} ${[...features].join(" ")}`;
}

function quantile(values: readonly number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(share * sorted.length) - 1)]!;
}

function report(name: string, launches: readonly Launch[]): void {
  const spread = (pick: (launch: Launch) => number) => {
    const values = launches.map(pick).filter(Number.isFinite);
    return values.length === 0 ? "-" : `${quantile(values, 0.5).toFixed(0)}/${quantile(values, 0.95).toFixed(0)}`;
  };
  const marks = ["loaderShown", "canvas", "socketOpen", "joined", "walking", "loaderGone"];
  console.log(
    [
      `${name}: playable ${spread((run) => run.playable)} ms p50/p95 over ${launches.length} runs`,
      ...marks.map((mark) => `${mark} ${spread((run) => run.marks[mark] ?? NaN)}`),
      `long tasks ${spread((run) => run.blockedMs)}`,
      `main cpu ${spread((run) => run.mainCpuMs)}`,
      `gpu process cpu ${spread((run) => run.gpuProcessCpuMs)}`,
      `shader wait ${spread((run) => run.shaderWaitMs)}`,
      `programs ${spread((run) => run.programs)}`,
      `rushed programs ${spread((run) => run.rushed.length)}`,
      `unused programs ${spread((run) => run.unused.length)}`,
      `shader KB ${spread((run) => run.shaderBytes / 1024)}`,
      `geometry KB ${spread((run) => run.geometry.reduce((total, [, bytes]) => total + bytes, 0) / 1024)}`,
      `requests ${spread((run) => run.requests)}`,
      `KB ${spread((run) => run.bytes / 1024)}`,
      `rejected ${spread((run) => run.rejected)}`,
    ].join(" | "),
  );
}

interface Budget {
  readonly requests: number;
  readonly kilobytes: number;
  readonly programs: number;
  readonly rushedPrograms: number;
}

function findOverruns(name: string, launches: readonly Launch[], budget: Budget): string[] {
  const measured: Budget = {
    requests: quantile(launches.map((run) => run.requests), 0.5),
    kilobytes: Math.ceil(quantile(launches.map((run) => run.bytes), 0.5) / 1024),
    programs: quantile(launches.map((run) => run.programs), 0.5),
    rushedPrograms: quantile(launches.map((run) => run.rushed.length), 0.5),
  };
  return (Object.keys(measured) as Array<keyof Budget>)
    .filter((key) => measured[key] > budget[key])
    .map((key) => `${name} ${key}: ${measured[key]}, allowed ${budget[key]}`);
}

function onlyFetchedAgain(warm: Launch, cold: Launch): Launch {
  const known = new Set(cold.transfers.map(({ path }) => path));
  const again = warm.transfers.filter(({ path }) => known.has(path));
  return { ...warm, requests: again.length, bytes: again.reduce((total, { bytes }) => total + bytes, 0) };
}

const network = NETWORKS[options.network as keyof typeof NETWORKS];
console.log(`network ${options.network}, cpu throttle ${options.throttle}, load ${fs.readFileSync("/proc/loadavg", "utf8").trim()}`);
const contenders: Array<{ readonly name: string; readonly discord: FakeDiscord; readonly cold: Launch[]; readonly warm: Launch[] }> = [];
for (const dist of options.dist) {
  const discord = await FakeDiscord.start(await startOffice(dist), network);
  contenders.push({ name: path.basename(dist), discord, cold: [], warm: [] });
}
for (let run = -1; run < Number(options.runs); run += 1) for (const { name, discord, cold, warm } of contenders) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-chrome-"));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: options.chrome,
    headless: true,
    viewport: { width: 1280, height: 720 },
    env: { ...process.env, MESA_SHADER_CACHE_DIR: path.join(profile, "mesa") } as Record<string, string>,
    args: [
      "--headless=new",
      "--no-sandbox",
      `--ignore-certificate-errors-spki-list=${discord.publicKeyHash}`,
      "--mute-audio",
      "--ignore-gpu-blocklist",
      ...(options.angle === "swiftshader" ? ["--enable-unsafe-swiftshader"] : ["--enable-gpu"]),
      `--use-angle=${options.angle}`,
      "--disable-site-isolation-trials",
      "--disable-features=IsolateOrigins,site-per-process",
      `--host-resolver-rules=MAP discord.com:443 127.0.0.1:${discord.port}, MAP *.discordsays.com:443 127.0.0.1:${discord.port}`,
    ],
  });
  await context.addInitScript("globalThis.__name = (target) => target;");
  await context.addInitScript(installProbe);
  const first = await launch(context, discord, `${name}-cold-${run}`, !options.budget);
  const second = await launch(context, discord, `${name}-warm-${run}`, true);
  if (run >= 0 || options.runs === "0") {
    cold.push(first);
    warm.push(second);
  }
  const closed = new Promise((resolve) => context.once("close", resolve));
  const browserCdp = await context.browser()!.newBrowserCDPSession();
  browserCdp.send("Browser.crash").catch(() => undefined);
  await closed;
  fs.rmSync(profile, { recursive: true });
}
for (const { name, cold, warm } of contenders) {
  report(`${name} cold`, cold);
  report(`${name} warm`, warm);
}
if (options.budget) {
  const { cold, warm } = contenders[0]!;
  const budget = JSON.parse(fs.readFileSync(options.budget, "utf8")) as Record<"cold" | "warm", Budget>;
  const overruns = [...findOverruns("cold", cold, budget.cold), ...findOverruns("warm", warm.map((launch, run) => onlyFetchedAgain(launch, cold[run]!)), budget.warm)];
  for (const overrun of overruns) console.error(`OVER BUDGET ${overrun}`);
  if (overruns.length > 0) process.exitCode = 1;
}
const faults = new Set(contenders.flatMap(({ cold, warm }) => [...cold, ...warm].flatMap((run) => run.faults)));
for (const fault of faults) console.error(`BROKEN ${fault}`);
if (faults.size > 0) process.exitCode = 1;
if (options.out) fs.writeFileSync(options.out, JSON.stringify({ options, contenders: contenders.map(({ name, cold, warm }) => ({ name, cold, warm })) }, null, 1));
process.exit();
