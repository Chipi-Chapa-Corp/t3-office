import crypto from "node:crypto";
import fs from "node:fs";
import { parseArgs } from "node:util";
import type { Page } from "playwright-core";
import { OfficeState } from "../../server/src/officeState.ts";
import { openFrozenPage } from "./frozenPage.ts";
import { PERF_WORLDS, startPerfOffice } from "./office.ts";

const { values: options } = parseArgs({
  options: {
    out: { type: "string" },
    scenes: { type: "string", default: "day,far,night,rain,everyone,close,walk,ownEyes,resized,restored,shop,shopAtNight,bicycle,apple" },
    frames: { type: "string", default: "300" },
    chrome: { type: "string" },
    withoutMultiDraw: { type: "boolean", default: false },
  },
});

interface PictureScene {
  readonly secondsIntoDay: number;
  readonly wheel: number;
  readonly spawn?: readonly [x: number, y: number];
  act?(page: Page): Promise<void>;
}

const RAIN_SEARCH_LIMIT = 200;
const DAY_SECONDS = 240;
const FIRST_DAY = 7_380_000;
const WEATHER_SEED = 12_345;
async function hold(page: Page, key: string): Promise<void> {
  await page.keyboard.down(key);
  await page.evaluate(() => window.runFrames(70));
  await page.keyboard.up(key);
}

async function loseGraphics(page: Page): Promise<void> {
  await page.evaluate(() => {
    const loss = document.querySelector("canvas")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!;
    loss.loseContext();
    setTimeout(() => loss.restoreContext(), 500);
  });
  await page.waitForTimeout(8000);
}

const SCENES: Readonly<Record<string, PictureScene>> = {
  day: { secondsIntoDay: 0, wheel: 0 },
  far: { secondsIntoDay: 10, wheel: 700 },
  night: { secondsIntoDay: 110, wheel: 200 },
  rain: { secondsIntoDay: 30, wheel: 200 },
  everyone: { secondsIntoDay: 5, wheel: 2400 },
  close: { secondsIntoDay: 0, wheel: -300 },
  walk: {
    secondsIntoDay: 0,
    wheel: 0,
    act: async (page) => {
      for (const key of ["w", "d", "s"]) await hold(page, key);
    },
  },
  shop: { secondsIntoDay: 0, wheel: 0, spawn: [651, 873] },
  shopAtNight: { secondsIntoDay: 110, wheel: 0, spawn: [2748, 873] },
  bicycle: {
    secondsIntoDay: 0,
    wheel: 0,
    spawn: [0, 2198],
    act: async (page) => {
      for (const key of ["e", "a"]) await hold(page, key);
    },
  },
  apple: { secondsIntoDay: 0, wheel: -300, spawn: [-508, 1255], act: (page) => hold(page, "e") },
  ownEyes: { secondsIntoDay: 0, wheel: -3000 },
  restored: { secondsIntoDay: 0, wheel: 0, act: loseGraphics },
  resized: { secondsIntoDay: 0, wheel: 0, act: (page) => page.setViewportSize({ width: 900, height: 1100 }) },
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
  const { secondsIntoDay, wheel, spawn, act } = SCENES[name]!;
  Math.random = seededRandom(7);
  crypto.randomInt = (() => WEATHER_SEED) as typeof crypto.randomInt;
  let nowMs = FIRST_DAY * DAY_SECONDS * 1000 + secondsIntoDay * 1000;
  Date.now = () => nowMs;
  const office = await startPerfOffice(PERF_WORLDS.crowd, false);
  if (name === "rain") {
    for (let day = 0; day < RAIN_SEARCH_LIMIT && !isRainyAt(Math.floor(nowMs / 60_000), WEATHER_SEED); day += 1) nowMs += DAY_SECONDS * 1000;
  }
  const { addAvatar } = OfficeState.prototype;
  OfficeState.prototype.addAvatar = function spawning(options) {
    const avatar = addAvatar.call(this, options);
    if (spawn) [avatar.x, avatar.y] = spawn;
    return avatar;
  };
  const { browser, page } = await openFrozenPage({
    port: office.port,
    chrome: options.chrome,
    startMs: nowMs,
    prepare: async (page) => {
      page.on("console", (message) => {
        if (message.type() === "error" || message.type() === "warning") console.error(name, message.text().slice(0, 400));
      });
      if (options.withoutMultiDraw) await page.addInitScript(hideMultiDraw);
    },
  });
  await page.mouse.move(800, 450);
  if (wheel !== 0) await page.mouse.wheel(0, wheel);
  await page.waitForTimeout(300);
  await page.evaluate(() => window.runFrames(20));
  await act?.(page);
  await page.waitForTimeout(1500);
  const picture = await page.evaluate((count) => window.runFrames(count), Number(options.frames));
  fs.writeFileSync(`${options.out}-${name}.png`, Buffer.from(picture.split(",")[1]!, "base64"));
  OfficeState.prototype.addAvatar = addAvatar;
  await browser.close();
  await office.close();
}

for (const name of options.scenes.split(",")) await takePicture(name);
process.exit(0);
