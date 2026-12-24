import fs from "node:fs";
import zlib from "node:zlib";
import type { CDPSession } from "playwright-core";
import { PERF_WORLDS, startPerfOffice } from "../../perf/src/office.ts";
import { launchBrowser, openPage, root, saveFile } from "./browser.ts";
import { serve } from "./serve.ts";

const world = process.argv[2] as "live" | "crowd";
const rounds = Number(process.env.ROUNDS ?? 5);
const office = await startPerfOffice(PERF_WORLDS[world]);
const server = await serve();
const results: Record<string, string | number>[] = [];

async function trackThread(session: CDPSession): Promise<() => Promise<number>> {
  await session.send("Performance.enable", { timeDomain: "threadTicks" });
  return async () => {
    const { metrics } = await session.send("Performance.getMetrics");
    return metrics.find(({ name }) => name === "TaskDuration")!.value * 1000;
  };
}

for (let round = 0; round < rounds; round += 1) {
  for (const engine of ["main", "twin", "rust"] as const) {
    const browser = await launchBrowser();
    const page = await openPage(browser);
    const readThread = await trackThread(await page.context().newCDPSession(page));
    if (engine === "main") {
      await page.addInitScript(() => {
        Object.assign(globalThis, { mainScene: {}, __name: (target: unknown) => target });
        localStorage.setItem("t3-office:display-name", "Sandbox");
        const poll = () => {
          if (!window.sceneLab?.hasShownScene()) return void setTimeout(poll, 2);
          const gl = window.sceneLab.renderer.getContext() as WebGL2RenderingContext;
          const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!;
          gl.flush();
          const finish = () => {
            if (gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED) return void setTimeout(finish, 1);
            Object.assign(window, { firstFrameAt: performance.now() });
          };
          finish();
        };
        poll();
      });
      await page.goto(`http://127.0.0.1:${office.port}/`);
      const at = await page.waitForFunction(() => (window as unknown as { firstFrameAt?: number }).firstFrameAt, null, { polling: 20 });
      results.push({ engine, round, firstFrame: (await at.jsonValue())!, mainThread: await readThread() });
    } else {
      await page.goto(`http://127.0.0.1:${server.port}/?engine=${engine}&world=${world}&bench`);
      await page.waitForFunction(() => window.player !== undefined, null, { polling: 20 });
      results.push({ engine, round, ...(await page.evaluate(() => window.player.startup)), mainThread: await readThread() });
    }
    await browser.close();
  }
}
saveFile(`${root}results/startup-${world}.json`, Buffer.from(JSON.stringify(results, null, 1)));
for (const engine of ["main", "twin", "rust"]) {
  const rows = results.filter((row) => row.engine === engine);
  const keys = Object.keys(rows[0]!).filter((key) => key !== "engine" && key !== "round");
  const middle = (key: string) => rows.map((row) => row[key] as number).sort((a, b) => a - b)[Math.floor(rows.length / 2)]!;
  console.log(world, engine, keys.map((key) => `${key} ${middle(key).toFixed(0)}`).join(" | "));
}
for (const file of [`scenes/${world}.bin`, "pkg/player.js", "pkg/rust_scene_bg.wasm"]) {
  const data = fs.readFileSync(root + file);
  const packed = zlib.brotliCompressSync(data, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } });
  console.log(file, "bytes", data.length, "brotli", packed.length);
}
await office.close();
server.close();
process.exit(0);
