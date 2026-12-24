import fs from "node:fs";
import { launchBrowser, root, saveFile } from "./browser.ts";
import { PARITY_FRAMES, VIEWS } from "./scenes.ts";

const browser = await launchBrowser();
const page = await browser.newPage();
const read = (name: string) => `data:image/png;base64,${fs.readFileSync(`${root}results/${name}.png`).toString("base64")}`;

for (const view of Object.keys(VIEWS)) {
  for (const frame of PARITY_FRAMES) {
    for (const [first, second] of [["main", "rust"], ["main", "twin"], ["twin", "rust"]] as const) {
      const { summary, picture } = await page.evaluate(
        async (sources) => {
          const [a, b] = await Promise.all(
            sources.map(async (source) => {
              const image = new Image();
              image.src = source;
              await image.decode();
              const canvas = new OffscreenCanvas(image.width, image.height);
              const context = canvas.getContext("2d")!;
              context.drawImage(image, 0, 0);
              return context.getImageData(0, 0, image.width, image.height);
            }),
          );
          const canvas = Object.assign(document.createElement("canvas"), { width: a!.width, height: a!.height });
          const difference = new ImageData(a!.width, a!.height);
          let total = 0;
          let worst = 0;
          let visible = 0;
          let touched = 0;
          for (let at = 0; at < a!.data.length; at += 4) {
            let largest = 0;
            for (let channel = 0; channel < 3; channel += 1) {
              const delta = Math.abs(a!.data[at + channel]! - b!.data[at + channel]!);
              total += delta;
              largest = Math.max(largest, delta);
              difference.data[at + channel] = Math.min(255, delta * 8);
            }
            difference.data[at + 3] = 255;
            worst = Math.max(worst, largest);
            if (largest > 0) touched += 1;
            if (largest > 8) visible += 1;
          }
          canvas.getContext("2d")!.putImageData(difference, 0, 0);
          const pixels = a!.width * a!.height;
          return {
            summary: `${a!.width}x${a!.height} vs ${b!.width}x${b!.height}, any ${((touched / pixels) * 100).toFixed(3)}%, over 8/255 ${((visible / pixels) * 100).toFixed(4)}% (${visible} px), mean ${(total / pixels / 3).toFixed(4)}, max ${worst}`,
            picture: canvas.toDataURL("image/png"),
          };
        },
        [read(`${first}-${view}-${frame}`), read(`${second}-${view}-${frame}`)],
      );
      console.log(`${view} frame ${frame}, ${first} and ${second}: ${summary}`);
      saveFile(`${root}results/diff-${first}-${second}-${view}-${frame}.png`, Buffer.from(picture.split(",")[1]!, "base64"));
    }
  }
}
await browser.close();
process.exit(0);
