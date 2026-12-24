import fs from "node:fs";
import { buildSync } from "esbuild";
import { chromium, type Browser, type Page } from "playwright-core";
import { PERF_WORLDS, startPerfOffice } from "../../perf/src/office.ts";

export const SIZE = { width: 1920, height: 1080 };
export const root = new URL("..", import.meta.url).pathname;
const ISOLATION = { "cross-origin-opener-policy": "same-origin", "cross-origin-embedder-policy": "require-corp" };

export function bundle(entry: string): string {
  const { outputFiles } = buildSync({
    entryPoints: [`${root}web/${entry}`],
    bundle: true,
    format: "iife",
    target: "es2022",
    write: false,
    minify: true,
  });
  return outputFiles[0]!.text;
}

export function launchBrowser(): Promise<Browser> {
  return chromium.launch({
    executablePath: process.env.CHROME,
    headless: true,
    args: [
      "--headless=new",
      "--no-sandbox",
      "--use-angle=vulkan",
      "--enable-features=Vulkan",
      "--disable-features=LocalNetworkAccessChecks",
      "--ignore-gpu-blocklist",
      "--enable-gpu",
      "--mute-audio",
      "--js-flags=--expose-gc",
    ],
  });
}

export async function openPage(browser: Browser): Promise<Page> {
  const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 1 });
  page.on("pageerror", (error) => console.error("page error:", error.stack));
  page.on("console", (message) => {
    if (message.type() !== "warning") console.log(`[page] ${message.text()}`);
  });
  page.setDefaultTimeout(60_000);
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() !== "document") return route.continue();
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), ...ISOLATION } });
  });
  return page;
}

export async function openMain(browser: Browser, world: keyof typeof PERF_WORLDS) {
  const office = await startPerfOffice(PERF_WORLDS[world]);
  const page = await openPage(browser);
  await page.clock.setFixedTime(new Date(240_000 * 7_430_000));
  await page.addInitScript(`globalThis.__name = (target) => target; localStorage.setItem("t3-office:display-name", "Sandbox");
    let noise = 12345; Math.random = () => { noise = (Math.imul(noise, 1103515245) + 12345) >>> 0; return noise / 2 ** 32; };`);
  await page.addInitScript(bundle("capture.ts"));
  await page.goto(`http://127.0.0.1:${office.port}/`);
  await page.waitForFunction(() => window.mainScene.isReady(), null, { polling: 200 });
  await page.waitForTimeout(6000);
  office.pauseWalkers();
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    window.sceneLab.stop();
    document.querySelectorAll<HTMLElement>("body *").forEach((element) => {
      if (!element.querySelector("canvas") && element.tagName !== "CANVAS") element.style.display = "none";
    });
  });
  return { page, office };
}

export function saveFile(path: string, data: Uint8Array): void {
  fs.mkdirSync(path.slice(0, path.lastIndexOf("/")), { recursive: true });
  fs.writeFileSync(path, data);
}

export async function saveScene(page: Page, path: string): Promise<void> {
  const url = await page.evaluate(() => {
    window.mainScene.reset();
    return URL.createObjectURL(new Blob([window.mainScene.capture() as Uint8Array<ArrayBuffer>]));
  });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.evaluate((href) => Object.assign(document.createElement("a"), { href, download: "scene.bin" }).click(), url),
  ]);
  await download.saveAs(path);
}
