import fs from "node:fs";
import { Reader } from "../web/reader.ts";
import { Agent } from "../web/twinAgent.ts";
import type { Batch } from "../web/twinBatch.ts";
import { JOINTS } from "../web/format.ts";
import { launchBrowser, openMain, root, saveScene } from "./browser.ts";
import { VIEWS } from "./scenes.ts";

const browser = await launchBrowser();
const { page } = await openMain(browser, "crowd");
const frames = 30;
const matrices = await page.evaluate(
  ([count, path]) => {
    window.mainScene.reset();
    for (let index = 1; index <= count; index += 1) window.mainScene.frame(index, path);
    return window.mainScene.matrices();
  },
  [frames, VIEWS.everyone.path] as const,
);
const scene = `${root}scenes/matrices.bin`;
await saveScene(page, scene);
await browser.close();

const data = new Uint8Array(fs.readFileSync(scene));
fs.rmSync(scene);
const reader = new Reader(data);
reader.seek(data.length - 4);
reader.seek(reader.u32());
const agents = reader.list(() => new Agent(reader));
const worst = new Map<string, number>();
for (const agent of agents) {
  let moved: [number, number, Float32Array][] = [];
  const batches = Array.from({ length: 16 }, (_, batch) => ({
    place: (slot: number, matrix: Float32Array) => moved.push([batch, slot, matrix.slice()]),
    paint: () => undefined,
  })) as unknown as Batch[];
  for (let index = 1; index <= frames; index += 1) {
    moved = [];
    agent.step(1 / 60, index / 60, batches);
  }
  for (const [at, [batch, slot, matrix]] of moved.entries()) {
    const joint = [...JOINTS, "chair", "seat"][agent.jointOfLeaf(at)]!;
    const distance = Math.max(...matrix.map((value, index) => Math.abs(value - matrices[batch]![slot * 16 + index]!)));
    worst.set(joint, Math.max(worst.get(joint) ?? 0, distance));
  }
}
console.log(Object.fromEntries(worst));
process.exit(0);
