import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import type { Browser, Page } from "playwright-core";
import type { CameraPath } from "../web/format.ts";
import type { measureFrames } from "../web/bench.ts";
import { bundle, launchBrowser, openMain, openPage, root, saveFile } from "./browser.ts";
import { VIEWS, type ViewName } from "./scenes.ts";
import { serve } from "./serve.ts";

const ENGINES = ["main", "twin", "rust"] as const;
type Engine = (typeof ENGINES)[number];
const FRAMES = Number(process.env.FRAMES ?? 180);
const ROUNDS = Number(process.env.ROUNDS ?? 5);
const views = (process.env.VIEWS ?? Object.keys(VIEWS).join()).split(",") as ViewName[];
const label = process.env.LABEL ?? "bench";

declare global {
  interface Window {
    measureFrames: typeof measureFrames;
    glCalls: { calls: number; draws: number; uniforms: number; uploadedBytes: number };
  }
}

interface Runner {
  readonly engine: Engine;
  readonly browser: Browser;
  readonly page: Page;
  readonly rendererProcess: number;
  readonly gpuProcess: number;
  next: number;
}

async function processOf(browser: Browser, type: string): Promise<number> {
  const session = await browser.newBrowserCDPSession();
  const { processInfo } = await session.send("SystemInfo.getProcessInfo");
  return processInfo.filter((process) => process.type === type).sort((a, b) => b.cpuTime - a.cpuTime)[0]!.id;
}

function countInstructions(...target: string[]): () => Promise<number> {
  const perf = spawn("perf", ["stat", "-x,", "-e", "instructions:u", ...target], { stdio: ["ignore", "ignore", "pipe"] });
  let output = "";
  perf.stderr.on("data", (chunk) => (output += String(chunk)));
  return async () => {
    perf.kill("SIGINT");
    await once(perf, "close");
    return Number(output.split(",")[0]);
  };
}

const run = (runner: Runner, frames: number, path: CameraPath) => {
  const first = runner.next;
  runner.next += frames;
  return runner.page.evaluate(
    ([engine, from, count, view]) => {
      if (engine !== "main") return window.player.run(from, count, view);
      const gl = window.sceneLab.renderer.getContext() as WebGL2RenderingContext;
      return window.measureFrames(gl, from, count, (index) => window.mainScene.frame(index, view));
    },
    [runner.engine, first, frames, path] as const,
  );
};

const quantile = (values: readonly number[], at: number) =>
  [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * at))]!;

async function open(engine: Engine, world: "live" | "crowd", port: number): Promise<Runner> {
  const browser = await launchBrowser();
  let page: Page;
  if (engine === "main") {
    ({ page } = await openMain(browser, world));
    await page.addScriptTag({ content: bundle("measure.ts") });
  } else {
    page = await openPage(browser);
    await page.goto(`http://127.0.0.1:${port}/?engine=${engine}&world=${world}&bench`);
    await page.waitForFunction(() => window.player !== undefined);
  }
  return {
    engine,
    browser,
    page,
    rendererProcess: await processOf(browser, "renderer"),
    gpuProcess: await processOf(browser, "GPU"),
    next: 1,
  };
}

async function countCalls({ page, engine }: Runner, path: CameraPath) {
  return page.evaluate(
    ([name, view]) => {
      const total = { calls: 0, draws: 0, uniforms: 0, uploadedBytes: 0 };
      const prototype = WebGL2RenderingContext.prototype as unknown as Record<string, (...args: unknown[]) => unknown>;
      const originals = new Map<string, (...args: unknown[]) => unknown>();
      const multi = document.querySelector("canvas")!.getContext("webgl2")!.getExtension("WEBGL_multi_draw") as unknown as Record<string, (...args: unknown[]) => unknown>;
      const wrap = (owner: typeof prototype, method: string, original: (...args: unknown[]) => unknown) => {
        owner[method] = function counted(this: unknown, ...args: unknown[]) {
          total.calls += 1;
          if (/draw(Arrays|Elements)/i.test(method)) total.draws += 1;
          if (method.startsWith("uniform")) total.uniforms += 1;
          if (method === "texSubImage2D" && args.length > 7) total.uploadedBytes += (args[4] as number) * (args[5] as number) * (args[6] === 0x1908 ? 16 : 4);
          return original.apply(this, args);
        };
      };
      for (const method of Object.getOwnPropertyNames(prototype)) {
        const original = Object.getOwnPropertyDescriptor(prototype, method)?.value as unknown;
        if (typeof original !== "function" || method === "constructor") continue;
        originals.set(method, original as (...args: unknown[]) => unknown);
        wrap(prototype, method, original as (...args: unknown[]) => unknown);
      }
      const drawMany = multi.multiDrawElementsWEBGL!;
      wrap(multi, "multiDrawElementsWEBGL", drawMany);
      const frames = 20;
      for (let index = 0; index < frames; index += 1) {
        if (name === "main") window.mainScene.frame(5000 + index, view);
        else window.player.frame(5000 + index, view);
      }
      for (const [method, original] of originals) prototype[method] = original;
      multi.multiDrawElementsWEBGL = drawMany;
      return Object.fromEntries(Object.entries(total).map(([key, value]) => [key, value / frames]));
    },
    [engine, path] as const,
  );
}

const server = await serve();
const results: Record<string, unknown>[] = [];

function report(): void {
  saveFile(`${root}results/${label}.json`, Buffer.from(JSON.stringify(results, null, 1)));

  const keys = ["p50", "p95", "gpu", "instructions", "gpuProcessInstructions", "calls", "draws", "uniforms", "uploadedBytes", "memoryMb", "rendererPssMb"];
  for (const view of new Set(results.map((row) => row.view))) {
    for (const engine of ENGINES) {
      const rows = results.filter((row) => row.view === view && row.engine === engine);
      const cells = keys.flatMap((key) => {
        const values = rows.flatMap((row) => (key in row ? [row[key] as number] : []));
        return values.length === 0 ? [] : [`${key} ${quantile(values, 0.5).toFixed(3)}`];
      });
      console.log(String(view).padEnd(15), engine.padEnd(5), cells.join(" | "));
    }
  }
}

for (const world of ["live", "crowd"] as const) {
  const wanted = views.filter((name) => VIEWS[name].world === world);
  if (wanted.length === 0) continue;
  const runners = await Promise.all(ENGINES.map((engine) => open(engine, world, server.port)));
  for (const name of wanted) {
    const { path } = VIEWS[name];
    for (const runner of runners) await run(runner, 120, path);
    for (let round = 0; round < ROUNDS; round += 1) {
      const order = runners.map((_, index) => runners[(index + round) % runners.length]!);
      for (const runner of order) {
        const stopRenderer = countInstructions("-t", String(runner.rendererProcess));
        const stopGpu = countInstructions("-p", String(runner.gpuProcess));
        const { cpuMs, gpuMs } = await run(runner, FRAMES, path);
        const [renderer, gpuProcess] = await Promise.all([stopRenderer(), stopGpu()]);
        results.push({
          view: name,
          engine: runner.engine,
          round,
          p50: quantile(cpuMs, 0.5),
          p95: quantile(cpuMs, 0.95),
          gpu: quantile(gpuMs, 0.5),
          instructions: renderer / FRAMES / 1e6,
          gpuProcessInstructions: gpuProcess / FRAMES / 1e6,
        });
        saveFile(`${root}results/${label}.json`, Buffer.from(JSON.stringify(results, null, 1)));
      }
    }
    for (const runner of runners) results.push({ view: name, engine: runner.engine, ...(await countCalls(runner, path)) });
    saveFile(`${root}results/${label}.json`, Buffer.from(JSON.stringify(results, null, 1)));
  }
  for (const { engine, page, rendererProcess } of runners) {
    const memory = await page.evaluate(async () => {
      const measure = performance as unknown as { measureUserAgentSpecificMemory(): Promise<{ readonly bytes: number }> };
      return (await measure.measureUserAgentSpecificMemory()).bytes;
    });
    const pss = /^Pss:\s+(\d+)/m.exec(fs.readFileSync(`/proc/${rendererProcess}/smaps_rollup`, "utf8"))![1];
    results.push({ view: world, engine, memoryMb: memory / 2 ** 20, rendererPssMb: Number(pss) / 1024 });
  }
  await Promise.all(runners.map(({ browser }) => browser.close()));
}
report();
process.exit(0);
