import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { expect, it, vi } from "vitest";
import type { LaunchTimings } from "@t3-office/protocol";
import { handleAbandonedLaunch, LaunchLog } from "./launchLog.ts";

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
  vi.spyOn(performance, "getEntriesByType").mockImplementation((type: string) =>
    type === "navigation" ? ([{ requestStart: 200.4, responseStart: 600, responseEnd: 650, serverTiming: [{ name: "sent", duration: performance.timeOrigin + 540 }] }] as never) : [],
  );
  vi.stubGlobal(
    "PerformanceObserver",
    class {
      observe() {}
      disconnect() {}
      takeRecords() {
        const script = { duration: 180.2, invoker: "Window.requestAnimationFrame", sourceFunctionName: "animate", sourceCharPosition: 12 };
        return [{ startTime: 900, duration: 60, scripts: [] }, { startTime: 300, duration: 200.4, scripts: [script] }];
      }
    },
  );
  reachLaunchStage("joined");
  const timings = takeLaunchTimings(0)!;
  expect(timings.sinceLaunchIdMs).toBeGreaterThanOrEqual(899);
  expect(timings.sinceLaunchIdMs).toBeLessThanOrEqual(902);
  expect(timings.sinceInstanceIdMs).toBeNull();
  expect(timings).toMatchObject({ pageRequestedMs: 200, pageSentMs: 540, pageAnsweredMs: 600, pageMs: 650, scriptsMs: 0 });
  expect(timings.longFrames).toEqual([
    { at: 300, ms: 200, scripts: ["180 ms animate@12 Window.requestAnimationFrame"] },
    { at: 900, ms: 60, scripts: [] },
  ]);
  expect(timings.stages.joined).toBeGreaterThan(0);
  expect(takeLaunchTimings(0)).toBeNull();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();

  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-launches-")), "launches.json");
  const log = new LaunchLog(file);
  for (let i = 0; i < 70; i += 1) log.record({ ...timings, cores: i });
  expect(new LaunchLog(file).recent().map(({ cores }) => cores)).toEqual(Array.from({ length: 60 }, (_, i) => i + 10));
});

it("remembers launches people gave up on without letting them push out the finished ones", async () => {
  const log = new LaunchLog(null);
  const server = http.createServer((req, res) => void handleAbandonedLaunch(req, res, log));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as { port: number };
  const report = async (body: string) => (await fetch(`http://127.0.0.1:${port}`, { method: "POST", body })).status;
  const launch: LaunchTimings = {
    activity: true, platform: "desktop", sinceLaunchIdMs: 300, sinceInstanceIdMs: 300, cachedScripts: false, renderer: "card", cores: 8,
    pageRequestedMs: 1, pageSentMs: null, pageAnsweredMs: 2, pageMs: 3, scriptsMs: 4, stages: { script: 5, joined: 900 }, longFrames: [],
  };
  const finished = { ...launch, stages: { ...launch.stages, playable: 2000 } };
  log.record(finished);
  for (let i = 0; i < 70; i += 1) expect(await report(JSON.stringify({ ...launch, cores: i }))).toBe(204);
  expect(await report(JSON.stringify(finished))).toBe(400);
  expect(await report("not a launch")).toBe(400);
  expect(await report(JSON.stringify({ ...launch, renderer: "x".repeat(20_000) }))).toBe(400);
  server.close();

  const [first, ...abandoned] = log.recent();
  expect(first!.stages.playable).toBe(2000);
  expect(abandoned.map(({ cores }) => cores)).toEqual(Array.from({ length: 60 }, (_, i) => i + 10));
});
