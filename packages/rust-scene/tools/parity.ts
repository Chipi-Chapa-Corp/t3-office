import { launchBrowser, openPage, root, saveFile } from "./browser.ts";
import { PARITY_FRAMES, VIEWS } from "./scenes.ts";
import { serve } from "./serve.ts";

const server = await serve();
const browser = await launchBrowser();
await Promise.all(
  (["twin", "rust"] as const).map(async (engine) => {
    await Promise.all(Object.entries(VIEWS).map(async ([name, { world, path }]) => {
      const page = await openPage(browser);
      await page.goto(`http://127.0.0.1:${server.port}/?engine=${engine}&world=${world}&bench&parity`);
      await page.waitForFunction(() => window.player !== undefined);
      let from = 1;
      for (const until of PARITY_FRAMES) {
        const png = await page.evaluate(
          ([first, last, view]) => {
            for (let index = first; index <= last; index += 1) window.player.frame(index, view);
            return window.player.snapshot();
          },
          [from, until, path] as const,
        );
        saveFile(`${root}results/${engine}-${name}-${until}.png`, Buffer.from(png.split(",")[1]!, "base64"));
        from = until + 1;
      }
      await page.close();
    }));
  }),
);
await browser.close();
process.exit(0);
