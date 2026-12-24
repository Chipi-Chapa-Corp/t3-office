import { launchBrowser, openMain, root, saveFile, saveScene } from "./browser.ts";
import { PARITY_FRAMES, VIEWS } from "./scenes.ts";

const browser = await launchBrowser();
const world = process.argv[2] as "live" | "crowd";
const { page, office } = await openMain(browser, world);
console.log(world, "agents", await page.evaluate(() => window.mainScene.agents()));
for (const [name, view] of Object.entries(VIEWS)) {
  if (view.world !== world || process.env.SKIP_IMAGES) continue;
  const pictures = await page.evaluate(
    ([frames, path]) => {
      window.mainScene.reset();
      let index = 0;
      return frames.map((until) => {
        while (index < until) window.mainScene.frame((index += 1), path);
        return window.sceneLab.renderer.domElement.toDataURL("image/png");
      });
    },
    [PARITY_FRAMES, view.path] as const,
  );
  for (const [at, png] of pictures.entries()) {
    saveFile(`${root}results/main-${name}-${PARITY_FRAMES[at]}.png`, Buffer.from(png.split(",")[1]!, "base64"));
  }
  console.log(name, await page.evaluate(() => window.mainScene.agents()));
}
await saveScene(page, `${root}scenes/${world}.bin`);
await office.close();
await browser.close();
process.exit(0);
