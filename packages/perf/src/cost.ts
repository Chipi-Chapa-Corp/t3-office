import { spawn } from "node:child_process";
import { once } from "node:events";
import { parseArgs } from "node:util";
import { openFrozenPage } from "./frozenPage.ts";
import { PERF_WORLDS, WALK_STEP_MS, startPerfOffice } from "./office.ts";

const { values: options } = parseArgs({
  options: {
    world: { type: "string", default: "crowd" },
    rounds: { type: "string", default: "5" },
    chrome: { type: "string" },
    record: { type: "string" },
    stacks: { type: "boolean", default: false },
    jsFlags: { type: "string", default: "" },
  },
});

const FRAMES_PER_STEP = 3;
const STEPS = 40;
const WARM_UP_STEPS = 200;
const KEYS = ["KeyD", "KeyW", "KeyA", "KeyS"];

async function countInstructions(threadId: number, work: () => Promise<void>): Promise<number> {
  const perf = spawn("perf", ["stat", "--no-inherit", "-x,", "-e", "instructions:u", "-t", String(threadId)], { stdio: ["ignore", "ignore", "pipe"] });
  let output = "";
  perf.stderr.on("data", (chunk) => (output += String(chunk)));
  await new Promise((resolve) => setTimeout(resolve, 200));
  await work();
  perf.kill("SIGINT");
  await once(perf, "close");
  return Number(output.split(",")[0]);
}

const office = await startPerfOffice(PERF_WORLDS[options.world as keyof typeof PERF_WORLDS], false);
const flags = [`--js-flags=${options.record ? "--perf-basic-prof " : ""}${options.jsFlags}`];
const { browser, page } = await openFrozenPage({ port: office.port, chrome: options.chrome, startMs: Date.UTC(2026, 11, 24), flags });
const cdp = await browser.newBrowserCDPSession();
const { processInfo } = await cdp.send("SystemInfo.getProcessInfo");
const [renderer] = processInfo.filter(({ type }) => type === "renderer").sort((a, b) => b.cpuTime - a.cpuTime);

async function step(count: number): Promise<void> {
  for (let index = 0; index < count; index += 1) {
    office.stepWalkers();
    await new Promise((resolve) => setTimeout(resolve, 10));
    await page.evaluate((frames) => window.stepFrames(frames), FRAMES_PER_STEP);
  }
}

await step(WARM_UP_STEPS);
if (options.record) {
  const perf = spawn("perf", ["record", "--no-inherit", "-q", ...(options.stacks ? ["--user-callchains", "--call-graph", "fp"] : []), "-e", "instructions:u", "-c", "100003", "-t", String(renderer!.id), "-o", options.record]);
  await new Promise((resolve) => setTimeout(resolve, 500));
  await step(STEPS * 4);
  perf.kill("SIGINT");
  await once(perf, "close");
  console.log(`${STEPS * 4 * FRAMES_PER_STEP} frames recorded`);
  process.exit(0);
}
const results: Record<string, number[]> = { idle: [], walk: [] };
for (let round = 0; round < Number(options.rounds); round += 1) {
  results.idle!.push(await countInstructions(renderer!.id, () => step(STEPS)));
  const key = KEYS[round % KEYS.length]!;
  await page.keyboard.down(key);
  results.walk!.push(await countInstructions(renderer!.id, () => step(STEPS)));
  await page.keyboard.up(key);
}
for (const [scenario, totals] of Object.entries(results)) {
  const perFrame = totals.map((total) => total / STEPS / FRAMES_PER_STEP / 1e6);
  const mean = perFrame.reduce((sum, value) => sum + value, 0) / perFrame.length;
  console.log(`${scenario}: ${mean.toFixed(2)}M instructions per frame (${perFrame.map((value) => value.toFixed(2)).join(" ")}), steps of ${WALK_STEP_MS} ms`);
}
process.exit(0);
