import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it, vi } from "vitest";
import type { LaunchTimings } from "@t3-office/protocol";
import { LaunchLog } from "./launchLog.ts";

it("reports how long Discord took before opening the page and survives a server restart", async () => {
  const { reachLaunchStage, takeLaunchTimings } = await vi.importActual<{
    reachLaunchStage(stage: string): void;
    takeLaunchTimings(serverClockOffsetMs: number): LaunchTimings | null;
  }>("../../web/src/lib/launchTimings.ts");
  const clickedAt = Math.floor(performance.timeOrigin) - 900;
  const launchId = (BigInt(clickedAt) - 1_420_070_400_000n) << 22n;
  vi.stubGlobal("window", {
    location: new URL(`https://1.discordsays.com/?frame_id=f&platform=desktop&launch_id=${launchId}&instance_id=i-1`),
  });
  vi.stubGlobal("document", { querySelector: () => null });
  reachLaunchStage("joined");
  const timings = takeLaunchTimings(0)!;
  expect(timings.sinceLaunchIdMs).toBeGreaterThanOrEqual(899);
  expect(timings.sinceLaunchIdMs).toBeLessThanOrEqual(902);
  expect(timings.sinceInstanceIdMs).toBeNull();
  expect(timings.stages.joined).toBeGreaterThan(0);
  expect(takeLaunchTimings(0)).toBeNull();
  vi.unstubAllGlobals();

  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-launches-")), "launches.json");
  const log = new LaunchLog(file);
  for (let i = 0; i < 70; i += 1) log.record({ ...timings, cores: i });
  expect(new LaunchLog(file).recent().map(({ cores }) => cores)).toEqual(Array.from({ length: 60 }, (_, i) => i + 10));
});
