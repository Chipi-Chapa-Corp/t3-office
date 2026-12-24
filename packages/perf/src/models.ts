import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";
import { bundleStudio } from "../../web/bake/bundleStudio.ts";
import type { Order, Prints } from "../../web/src/lib/world/testing/photographs.ts";

const { values: options } = parseArgs({
  options: {
    out: { type: "string", default: "models" },
    only: { type: "string" },
    columns: { type: "string", default: "6" },
    rows: { type: "string", default: "5" },
    side: { type: "string", default: "320" },
    afar: { type: "boolean", default: false },
    chrome: { type: "string" },
  },
});

const STUDIO = "http://studio.localhost/";

const order: Order = { models: options.only?.split(",") ?? null, columns: Number(options.columns), rows: Number(options.rows), side: Number(options.side), isFromAfar: options.afar };
const script = await bundleStudio();
const browser = await (process.env.CDP ? chromium.connectOverCDP(process.env.CDP) : chromium.launch({ executablePath: options.chrome, args: ["--headless=new", "--no-sandbox", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"] }));
const context = browser.contexts()[0] ?? (await browser.newContext());
const page = await context.newPage();
page.on("pageerror", (error) => console.error("page error:", error.stack));
page.on("console", (message) => {
  if (message.type() === "error") console.error(message.text().slice(0, 1000));
});
await page.route(`${STUDIO}**`, (route) => {
  const isPage = route.request().url() === STUDIO;
  return route.fulfill({ contentType: isPage ? "text/html" : "text/javascript", body: isPage ? '<!doctype html><script type="module" src="/studio.js"></script>' : script });
});
await page.goto(STUDIO);
const { sheets, records, carvingMs, printingMs }: Prints = await page.evaluate((wanted) => window.photographModels(wanted), order);
fs.mkdirSync(path.dirname(options.out), { recursive: true });
sheets.forEach((sheet, i) => fs.writeFileSync(`${options.out}-${String(i + 1).padStart(2, "0")}.jpg`, Buffer.from(sheet.split(",")[1]!, "base64")));
fs.writeFileSync(`${options.out}.json`, JSON.stringify(records));
console.log(`${records.length} models on ${sheets.length} sheets: carved in ${Math.round(carvingMs)} ms, photographed in ${Math.round(printingMs)} ms`);
await page.close();
process.exit(0);
