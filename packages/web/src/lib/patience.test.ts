import { expect, it } from "vitest";
import { waitAwake } from "./patience.ts";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

it("does not count the time the page itself was frozen", async () => {
  const signal = waitAwake(240);
  const thawsAt = performance.now() + 600;
  while (performance.now() < thawsAt);
  await sleep(0);
  expect(signal.aborted).toBe(false);
  await expect.poll(() => signal.aborted, { timeout: 5000 }).toBe(true);
});
