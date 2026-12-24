import crypto from "node:crypto";
import fs from "node:fs";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";
import { PERF_WORLDS, startPerfOffice } from "./office.ts";

const { values: options } = parseArgs({
  options: {
    out: { type: "string" },
    scenes: { type: "string", default: "day,far,night,rain,everyone,close" },
    frames: { type: "string", default: "300" },
    chrome: { type: "string" },
    withoutMultiDraw: { type: "boolean", default: false },
  },
});

interface PictureScene {
  readonly secondsIntoDay: number;
  readonly wheel: number;
}

const RAIN_SEARCH_LIMIT = 200;
const DAY_SECONDS = 240;
const FIRST_DAY = 7_380_000;
const WEATHER_SEED = 12_345;
const SCENES: Readonly<Record<string, PictureScene>> = {
  day: { secondsIntoDay: 0, wheel: 0 },
  far: { secondsIntoDay: 10, wheel: 700 },
  night: { secondsIntoDay: 110, wheel: 200 },
  rain: { secondsIntoDay: 30, wheel: 200 },
  everyone: { secondsIntoDay: 5, wheel: 2400 },
  close: { secondsIntoDay: 0, wheel: -300 },
};

function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

declare global {
  interface Window {
    runFrames(count: number): string;
  }
}

function freezeTime(startMs: number): void {
  let elapsed = 0;
  let isStepping = false;
  let callbacks = new Map<number, FrameRequestCallback>();
  let nextId = 1;
  const requestReal = window.requestAnimationFrame.bind(window);
  let state = 1;
  Math.random = () => (state = (Math.imul(state, 48271) >>> 0) % 2147483647) / 2147483647;
  const runCallbacks = () => {
    const current = callbacks;
    callbacks = new Map();
    for (const callback of current.values()) callback(1000 + elapsed);
  };
  const keepLoading = () => {
    if (!isStepping) {
      elapsed += 0.01;
      runCallbacks();
    }
    requestReal(keepLoading);
  };
  requestReal(keepLoading);
  window.requestAnimationFrame = (callback) => {
    callbacks.set(nextId, callback);
    return nextId++;
  };
  window.cancelAnimationFrame = (id) => void callbacks.delete(id);
  Date.now = () => startMs + elapsed;
  performance.now = () => 1000 + elapsed;
  localStorage.setItem("t3-office:display-name", "Sandbox");
  window.runFrames = (count) => {
    isStepping = true;
    Math.random = () => 0.5;
    for (let frame = 0; frame < count; frame += 1) {
      elapsed += frame < count - 60 ? 50 : 1000 / 60;
      runCallbacks();
    }
    isStepping = false;
    return document.querySelector("canvas")!.toDataURL("image/png");
  };
}

function hideMultiDraw(): void {
  const { getExtension } = WebGL2RenderingContext.prototype;
  WebGL2RenderingContext.prototype.getExtension = function hiding(this: WebGL2RenderingContext, name: string) {
    return name === "WEBGL_multi_draw" ? null : getExtension.call(this, name);
  } as typeof getExtension;
}

const isRainyAt = (minute: number, seed: number) => {
  let x = (minute ^ Math.imul(seed | 0, 0x9e3779b1) ^ 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296 < 0.28;
};

async function takePicture(name: string): Promise<void> {
  const { secondsIntoDay, wheel } = SCENES[name]!;
  Math.random = seededRandom(7);
  crypto.randomInt = (() => WEATHER_SEED) as typeof crypto.randomInt;
  let nowMs = FIRST_DAY * DAY_SECONDS * 1000 + secondsIntoDay * 1000;
  Date.now = () => nowMs;
  const setRealInterval = globalThis.setInterval;
  globalThis.setInterval = ((callback: () => void, ms?: number) =>
    setRealInterval(ms === 55 ? () => undefined : callback, ms)) as typeof setInterval;
  const office = await startPerfOffice(PERF_WORLDS.crowd);
  if (name === "rain") {
    for (let day = 0; day < RAIN_SEARCH_LIMIT && !isRainyAt(Math.floor(nowMs / 60_000), WEATHER_SEED); day += 1) nowMs += DAY_SECONDS * 1000;
  }
  const browser = await chromium.launch({
    executablePath: options.chrome,
    headless: true,
    args: ["--headless=new", "--no-sandbox", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu", "--mute-audio"],
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on("pageerror", (error) => console.error(name, "page error:", error.message));
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") console.error(name, message.text().slice(0, 400));
  });
  await page.addInitScript("globalThis.__name = (target) => target;");
  if (options.withoutMultiDraw) await page.addInitScript(hideMultiDraw);
  await page.addInitScript(freezeTime, nowMs);
  await page.goto(`http://127.0.0.1:${office.port}/`, { timeout: 30_000 });
  await page.waitForFunction(() => !document.querySelector(".office-loader"), null, { timeout: 60_000 });
  await new Promise((resolve) => setTimeout(resolve, 2500));
  await page.mouse.move(800, 450);
  if (wheel > 0) await page.mouse.wheel(0, wheel);
  await page.waitForTimeout(300);
  await page.evaluate(() => window.runFrames(20));
  await page.waitForTimeout(1500);
  const picture = await page.evaluate((count) => window.runFrames(count), Number(options.frames));
  fs.writeFileSync(`${options.out}-${name}.png`, Buffer.from(picture.split(",")[1]!, "base64"));
  await browser.close();
  await office.close();
}

for (const name of options.scenes.split(",")) await takePicture(name);
process.exit(0);
