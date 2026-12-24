import { launchBrowser, openMain, openPage } from "./browser.ts";
import { VIEWS } from "./scenes.ts";
import { serve } from "./serve.ts";

const { path } = VIEWS.everyone;
const rounds = Number(process.env.ROUNDS ?? 7);
const server = await serve();
const costs: Record<string, number[]> = { main: [], twin: [], rust: [] };
const { page: main } = await openMain(await launchBrowser(), "crowd");
const players = await Promise.all(
  (["twin", "rust"] as const).map(async (engine) => {
    const page = await openPage(await launchBrowser());
    await page.goto(`http://127.0.0.1:${server.port}/?engine=${engine}&world=crowd&bench`);
    await page.waitForFunction(() => window.player !== undefined);
    return { engine, page };
  }),
);
for (let round = 0; round < rounds; round += 1) {
  costs.main!.push(await main.evaluate((view) => window.mainScene.simulate(100, view), path));
  for (const { engine, page } of players) costs[engine]!.push(await page.evaluate((view) => window.player.simulate(1000, view), path));
}
for (const [engine, values] of Object.entries(costs)) {
  values.sort((a, b) => a - b);
  console.log(engine, "ms for 60 agents: median", values[rounds >> 1]!.toFixed(4), "range", values[0]!.toFixed(4), values.at(-1)!.toFixed(4));
}
process.exit(0);
