import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import { parseArgs } from "node:util";
import { chromium, type CDPSession, type Page } from "playwright-core";
import { PERF_WORLDS, Spectator, startPerfOffice } from "./office.ts";
import { distribution, summarizeTrace, type Distribution, type TraceEvent } from "./trace.ts";

const { values: options } = parseArgs({
  options: {
    world: { type: "string", default: "live" },
    scenarios: { type: "string", default: "idle,walk,chat,type" },
    seconds: { type: "string", default: "5" },
    width: { type: "string", default: "1920" },
    height: { type: "string", default: "1080" },
    dpr: { type: "string", default: "1" },
    throttle: { type: "string", default: "1" },
    chrome: { type: "string" },
    out: { type: "string" },
    profile: { type: "string" },
    trace: { type: "string" },
    css: { type: "string" },
    instructions: { type: "boolean", default: false },
    screenshot: { type: "string" },
  },
});

const SELF = "Sandbox";
const WORLD_SCALE = 0.04;
const CAMERA_FORWARD = { x: 12.2, y: 15.8, z: 14.8 };
const CAMERA_DISTANCE = Math.hypot(CAMERA_FORWARD.x, CAMERA_FORWARD.y, CAMERA_FORWARD.z);
const CAMERA_FOV = (34 * Math.PI) / 180;

interface PageProbe {
  readonly frameTimes: number[];
  readonly gpuMs: number[];
  readonly inputMs: number[];
  draws: number;
  triangles: number;
  glCalls: number;
  uniformCalls: number;
  countedFrames: number;
}

declare global {
  interface Window {
    perfProbe: PageProbe;
  }
}

function installProbe(): void {
  const probe: PageProbe = { frameTimes: [], gpuMs: [], inputMs: [], draws: 0, triangles: 0, glCalls: 0, uniformCalls: 0, countedFrames: 0 };
  window.perfProbe = probe;
  localStorage.setItem("t3-office:display-name", "Sandbox");
  let gl: WebGL2RenderingContext | null = null;
  let timer: { readonly TIME_ELAPSED_EXT: number; readonly GPU_DISJOINT_EXT: number } | null = null;
  const pending: WebGLQuery[] = [];
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function patched(this: HTMLCanvasElement, ...args: Parameters<typeof getContext>) {
    const context = getContext.apply(this, args);
    if (context instanceof WebGL2RenderingContext && !gl) {
      gl = context;
      timer = context.getExtension("EXT_disjoint_timer_query_webgl2");
    }
    return context;
  } as typeof getContext;

  const requestFrame = window.requestAnimationFrame.bind(window);
  let lastNow = -1;
  window.requestAnimationFrame = (callback) =>
    requestFrame((now) => {
      if (now !== lastNow) {
        lastNow = now;
        probe.frameTimes.push(now);
      }
      const query = gl && timer ? gl.createQuery() : null;
      if (gl && timer && query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      callback(now);
      if (gl && timer && query) {
        gl.endQuery(timer.TIME_ELAPSED_EXT);
        pending.push(query);
        while (pending.length > 0 && gl.getQueryParameter(pending[0]!, gl.QUERY_RESULT_AVAILABLE)) {
          const done = pending.shift()!;
          if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) probe.gpuMs.push(gl.getQueryParameter(done, gl.QUERY_RESULT) / 1e6);
          gl.deleteQuery(done);
        }
      }
    });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as PerformanceEventTiming[]) {
      if (entry.name === "keydown" || entry.name === "input") probe.inputMs.push(entry.duration);
    }
  }).observe({ type: "event", buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
}

function countGlCalls(): Promise<void> {
  const probe = window.perfProbe;
  const prototype = WebGL2RenderingContext.prototype as unknown as Record<string, (...args: number[]) => unknown>;
  const originals = new Map<string, (...args: number[]) => unknown>();
  for (const name of Object.getOwnPropertyNames(prototype)) {
    const descriptor = Object.getOwnPropertyDescriptor(prototype, name);
    if (typeof descriptor?.value !== "function" || name === "constructor") continue;
    const original = descriptor.value as (...args: number[]) => unknown;
    const isUniform = name.startsWith("uniform");
    const countIndex = name.startsWith("drawElements") ? 1 : name.startsWith("drawArrays") ? 2 : -1;
    const instanceIndex = name === "drawElementsInstanced" ? 4 : name === "drawArraysInstanced" ? 3 : -1;
    originals.set(name, original);
    prototype[name] = function counted(this: unknown, ...args: number[]) {
      probe.glCalls += 1;
      if (isUniform) probe.uniformCalls += 1;
      if (countIndex >= 0) {
        probe.draws += 1;
        probe.triangles += (args[countIndex]! / 3) * (instanceIndex >= 0 ? args[instanceIndex]! : 1);
      }
      return original.apply(this, args);
    };
  }
  const multiDraw = document
    .querySelector("canvas")!
    .getContext("webgl2")!
    .getExtension("WEBGL_multi_draw") as unknown as Record<string, (...args: [number, Int32Array, ...unknown[]]) => unknown>;
  const drawMany = multiDraw.multiDrawElementsWEBGL!;
  multiDraw.multiDrawElementsWEBGL = function counted(this: unknown, ...args) {
    const drawCount = args[6] as number;
    probe.glCalls += 1;
    probe.draws += 1;
    for (let i = 0; i < drawCount; i += 1) probe.triangles += args[1][i]! / 3;
    return drawMany.apply(this, args);
  };
  const framesBefore = probe.frameTimes.length;
  return new Promise((resolve) =>
    setTimeout(() => {
      for (const [name, original] of originals) prototype[name] = original;
      multiDraw.multiDrawElementsWEBGL = drawMany;
      probe.countedFrames = probe.frameTimes.length - framesBefore;
      resolve();
    }, 1000),
  );
}

function resetProbe(): void {
  const probe = window.perfProbe;
  probe.frameTimes.length = 0;
  probe.gpuMs.length = 0;
  probe.inputMs.length = 0;
  probe.draws = probe.triangles = probe.glCalls = probe.uniformCalls = probe.countedFrames = 0;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function teleport(page: Page, spectator: Spectator, target: { readonly x: number; readonly y: number }): Promise<void> {
  const width = Number(options.width);
  const height = Number(options.height);
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const self = spectator.position(SELF);
    if (Math.hypot(self.x - target.x, self.y - target.y) < 60) return;
    const dx = (target.x - self.x) * WORLD_SCALE;
    const dz = (target.y - self.y) * WORLD_SCALE;
    const reach = Math.min(1, 9 / Math.hypot(dx, dz));
    const x = dx * reach;
    const z = dz * reach;
    const horizontal = Math.hypot(CAMERA_FORWARD.x, CAMERA_FORWARD.z);
    const right = (x * CAMERA_FORWARD.z - z * CAMERA_FORWARD.x) / horizontal;
    const toward = (x * CAMERA_FORWARD.x + z * CAMERA_FORWARD.z) / horizontal;
    const up = (-toward * CAMERA_FORWARD.y) / CAMERA_DISTANCE;
    const depth = CAMERA_DISTANCE - (toward * horizontal) / CAMERA_DISTANCE;
    const focal = height / 2 / Math.tan(CAMERA_FOV / 2);
    await page.mouse.dblclick(width / 2 + (right / depth) * focal, height / 2 - (up / depth) * focal);
    await sleep(900);
  }
}

async function busiestProcess(cdp: CDPSession, type: "renderer" | "GPU"): Promise<number> {
  const { processInfo } = await cdp.send("SystemInfo.getProcessInfo");
  const candidates = processInfo.filter((process) => process.type === type);
  return candidates.sort((a, b) => b.cpuTime - a.cpuTime)[0]!.id;
}

function gpuBusyMs(gpuProcess: number): number {
  const directory = `/proc/${gpuProcess}/fdinfo`;
  const busyByClient = new Map<string, number>();
  for (const descriptor of fs.readdirSync(directory)) {
    const info = fs.readFileSync(`${directory}/${descriptor}`, "utf8");
    const client = /^drm-client-id:\s*(\d+)/m.exec(info);
    if (!client) continue;
    const engines = [...info.matchAll(/^drm-engine-(?:gfx|compute|render):\s*(\d+) ns/gm)];
    busyByClient.set(client[1]!, engines.reduce((total, engine) => total + Number(engine[1]), 0));
  }
  return [...busyByClient.values()].reduce((total, busy) => total + busy, 0) / 1e6;
}

function countInstructions(threadId: number): () => Promise<number> {
  const perf = spawn("perf", ["stat", "-x,", "-e", "instructions:u", "-t", String(threadId)], { stdio: ["ignore", "ignore", "pipe"] });
  let output = "";
  perf.stderr.on("data", (chunk) => (output += String(chunk)));
  return async () => {
    perf.kill("SIGINT");
    await once(perf, "close");
    return Number(output.split(",")[0]);
  };
}

async function record(
  page: Page,
  cdp: CDPSession,
  seconds: number,
  gpuProcess: number,
  mainThread: number | null,
  drive: () => Promise<void>,
) {
  const events: TraceEvent[] = [];
  const collect = ({ value }: { value: unknown[] }) => void events.push(...(value as TraceEvent[]));
  cdp.on("Tracing.dataCollected", collect);
  await page.evaluate(resetProbe);
  await cdp.send("Tracing.start", {
    transferMode: "ReportEvents",
    traceConfig: { includedCategories: ["toplevel", "devtools.timeline", "v8", "disabled-by-default-v8.gc"] },
  } as never);
  const stopCounting = mainThread === null ? null : countInstructions(mainThread);
  const gpuBusyBefore = gpuBusyMs(gpuProcess);
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) await drive();
  const gpuBusy = gpuBusyMs(gpuProcess) - gpuBusyBefore;
  const instructions = stopCounting ? await stopCounting() : null;
  const probe = await page.evaluate(() => window.perfProbe);
  const finished = new Promise((resolve) => cdp.once("Tracing.tracingComplete", resolve));
  await cdp.send("Tracing.end");
  await finished;
  cdp.off("Tracing.dataCollected", collect);
  if (options.trace) fs.writeFileSync(options.trace, JSON.stringify(events));
  const [counted] = await Promise.all([
    page.evaluate(countGlCalls).then(() => page.evaluate(() => window.perfProbe)),
    drive(),
  ]);
  const frames = Math.max(1, counted.countedFrames);
  return {
    ...summarizeTrace(events),
    frameIntervalMs: distribution(probe.frameTimes.slice(1).map((time, index) => time - probe.frameTimes[index]!)),
    sceneGpuMs: distribution(probe.gpuMs),
    totalGpuMsPerFrame: gpuBusy / Math.max(1, probe.frameTimes.length),
    inputToPaintMs: distribution(probe.inputMs),
    instructionsPerFrame: instructions === null ? null : instructions / Math.max(1, probe.frameTimes.length),
    drawsPerFrame: counted.draws / frames,
    trianglesPerFrame: counted.triangles / frames,
    glCallsPerFrame: counted.glCalls / frames,
    uniformCallsPerFrame: counted.uniformCalls / frames,
  };
}

function formatResult(scenario: string, result: Awaited<ReturnType<typeof record>>): string {
  const spread = ({ p50, p95, p99, max }: Distribution) => [p50, p95, p99, max].map((value) => value.toFixed(2)).join("/");
  const phases = Object.entries(result.perFrameMs).map(([phase, ms]) => `${phase} ${ms.toFixed(2)}`);
  return [
    `${scenario}: ${(1000 / result.frameIntervalMs.mean).toFixed(1)} fps, interval ${spread(result.frameIntervalMs)}`,
    `  main ${spread(result.mainThreadMs)} | raf ${spread(result.animationFrameMs)} | input ${spread(result.inputToPaintMs)}`,
    `  gpu: scene ${spread(result.sceneGpuMs)}, scene and page ${result.totalGpuMsPerFrame.toFixed(2)} per frame`,
    `  gpu process ${result.gpuProcessMsPerFrame.toFixed(2)}, compositor ${result.compositorMsPerFrame.toFixed(2)} | per frame: ${phases.join(", ")}`,
    `  draws ${result.drawsPerFrame.toFixed(0)}, triangles ${(result.trianglesPerFrame / 1000).toFixed(0)}k, gl calls ${result.glCallsPerFrame.toFixed(0)}, uniforms ${result.uniformCallsPerFrame.toFixed(0)}`,
    ...(result.instructionsPerFrame === null ? [] : [`  main thread ${(result.instructionsPerFrame / 1e6).toFixed(2)}M instructions per frame`]),
  ].join("\n");
}

async function main(): Promise<void> {
  const world = PERF_WORLDS[options.world as keyof typeof PERF_WORLDS];
  const office = await startPerfOffice(world);
  const spectator = new Spectator(office.port);
  const browser = await chromium.launch({
    executablePath: options.chrome,
    headless: true,
    args: [
      "--headless=new",
      "--no-sandbox",
      "--use-angle=vulkan",
      "--enable-features=Vulkan",
      "--ignore-gpu-blocklist",
      "--enable-gpu",
      "--enable-webgl-developer-extensions",
      "--mute-audio",
    ],
  });
  const page = await browser.newPage({
    viewport: { width: Number(options.width), height: Number(options.height) },
    deviceScaleFactor: Number(options.dpr),
  });
  page.setDefaultTimeout(5000);
  page.on("pageerror", (error) => console.error("page error:", error.message));
  await page.addInitScript("globalThis.__name = (target) => target;");
  await page.addInitScript(installProbe);
  await page.goto(`http://127.0.0.1:${office.port}/`, { timeout: 30_000 });
  await page.waitForFunction(() => !document.querySelector(".office-loader"), null, { timeout: 60_000 });
  if (options.css) await page.addStyleTag({ content: options.css });
  await sleep(3000);
  const cdp = await page.context().newCDPSession(page);
  const processes = await browser.newBrowserCDPSession();
  const gpuProcess = await busiestProcess(processes, "GPU");
  const mainThread = options.instructions ? await busiestProcess(processes, "renderer") : null;
  if (options.throttle !== "1") await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(options.throttle) });
  const renderer = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2")!;
    return String(gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info")!.UNMASKED_RENDERER_WEBGL));
  });
  console.error(renderer, "load", fs.readFileSync("/proc/loadavg", "utf8").trim());

  const seconds = Number(options.seconds);
  const results: Record<string, Awaited<ReturnType<typeof record>>> = {};
  let direction = 0;
  const drives: Record<string, () => Promise<void>> = {
    idle: () => sleep(250),
    walk: async () => {
      const key = ["KeyD", "KeyW", "KeyA", "KeyS"][direction++ % 4]!;
      await page.keyboard.down(key);
      await sleep(700);
      await page.keyboard.up(key);
    },
    agents: async () => {
      office.toggleSubagent();
      await sleep(4500);
    },
    chat: () => sleep(250),
    type: async () => {
      await page.keyboard.type("a", { delay: 20 });
      await sleep(60);
    },
  };
  for (const scenario of options.scenarios.split(",")) {
    const inRoom = scenario === "chat" || scenario === "type";
    await teleport(page, spectator, inRoom ? spectator.desk("perf-0").agentSeat! : { x: 520, y: 2076 });
    if (inRoom && (await page.locator(".fullscreen-chat-shell").count()) === 0) {
      await page.locator(".bubble-action-icon.is-expand").first().click();
    }
    if (scenario === "type") await page.locator("textarea").first().click();
    await sleep(1500);
    if (options.profile) {
      await cdp.send("Profiler.enable");
      await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
      await cdp.send("Profiler.start");
    }
    results[scenario] = await record(page, cdp, seconds, gpuProcess, mainThread, drives[scenario]!);
    if (options.profile) {
      const { profile } = await cdp.send("Profiler.stop");
      fs.writeFileSync(`${options.profile}-${scenario}.cpuprofile`, JSON.stringify(profile));
    }
    console.log(formatResult(scenario, results[scenario]!));
    if (options.out) {
      const report = { world: options.world, renderer, dpr: options.dpr, throttle: options.throttle, results };
      fs.writeFileSync(options.out, JSON.stringify(report, null, 2));
    }
    if (options.screenshot) await page.screenshot({ path: `${options.screenshot}-${scenario}.png` });
    if (scenario === "type") await page.locator("textarea").first().fill("");
  }
  await browser.close();
  spectator.close();
  await office.close();
}

await main();
process.exit(0);
