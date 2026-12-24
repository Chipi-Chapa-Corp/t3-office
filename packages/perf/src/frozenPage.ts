import { chromium, type Browser, type Page } from "playwright-core";

declare global {
  interface Window {
    runFrames(count: number): string;
    stepFrames(count: number): void;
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
  window.stepFrames = (count) => {
    isStepping = true;
    for (let frame = 0; frame < count; frame += 1) {
      elapsed += 1000 / 60;
      runCallbacks();
    }
  };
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

interface FrozenPageOptions {
  readonly port: number;
  readonly chrome: string | undefined;
  readonly startMs: number;
  readonly flags?: readonly string[];
  readonly prepare?: (page: Page) => Promise<void>;
}

export async function openFrozenPage({ port, chrome, startMs, flags = [], prepare }: FrozenPageOptions): Promise<{ readonly browser: Browser; readonly page: Page }> {
  const browser = await chromium.launch({
    executablePath: chrome,
    headless: true,
    args: ["--headless=new", "--no-sandbox", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu", "--mute-audio", ...flags],
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on("pageerror", (error) => console.error("page error:", error.message));
  await page.addInitScript("globalThis.__name = (target) => target;");
  await prepare?.(page);
  await page.addInitScript(freezeTime, startMs);
  await page.goto(`http://127.0.0.1:${port}/`, { timeout: 30_000 });
  await page.waitForFunction(() => !document.querySelector(".office-loader"), null, { timeout: 100_000 });
  await new Promise((resolve) => setTimeout(resolve, 2500));
  return { browser, page };
}
