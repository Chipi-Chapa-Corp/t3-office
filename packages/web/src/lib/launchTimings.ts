import type { LaunchTimings } from "@t3-office/protocol";
import { withBasePath } from "./appUrl.ts";
import { pageValue, setPageValue } from "./pageState.ts";

type LaunchStage = keyof LaunchTimings["stages"];

const DISCORD_EPOCH_MS = 1_420_070_400_000n;
const reachedAt = new Map<LaunchStage, number>();
let graphicsCard = "unknown";
const REPORTED_KEY = "launch-reported";

export function reachLaunchStage(stage: LaunchStage): void {
  if (!reachedAt.has(stage)) reachedAt.set(stage, Math.round(performance.now()));
}

function snowflakeTime(id: string | null): number | null {
  const digits = id?.match(/\d{17,20}/)?.[0];
  return digits ? Number((BigInt(digits) >> 22n) + DISCORD_EPOCH_MS) : null;
}

interface LongFrame extends PerformanceEntry {
  readonly scripts: ReadonlyArray<{
    readonly duration: number;
    readonly invoker: string;
    readonly sourceFunctionName: string;
    readonly sourceCharPosition: number;
  }>;
}

function describeLongFrames(): LaunchTimings["longFrames"] {
  const observer = new PerformanceObserver(() => undefined);
  observer.observe({ type: "long-animation-frame", buffered: true });
  const frames = observer.takeRecords() as LongFrame[];
  observer.disconnect();
  return frames
    .sort((a, b) => b.duration - a.duration)
    .slice(0, 20)
    .sort((a, b) => a.startTime - b.startTime)
    .map(({ startTime, duration, scripts }) => ({
      at: Math.round(startTime),
      ms: Math.round(duration),
      scripts: [...scripts]
        .sort((a, b) => b.duration - a.duration)
        .slice(0, 3)
        .map((script) =>
          `${Math.round(script.duration)} ms ${script.sourceFunctionName}@${script.sourceCharPosition} ${script.invoker}`.slice(0, 120),
        ),
    }));
}

export function noteGraphicsCard(name: string): void {
  graphicsCard = name.slice(0, 160);
}

export function graphicsCardName(): string {
  return graphicsCard;
}

export function takeLaunchTimings(serverClockOffsetMs: number): LaunchTimings | null {
  if (pageValue(REPORTED_KEY, () => false)) return null;
  setPageValue(REPORTED_KEY, true);
  const params = new URLSearchParams(window.location.search);
  const openedAt = performance.timeOrigin + serverClockOffsetMs;
  const sinceSnowflake = (id: string | null): number | null => {
    const createdAt = snowflakeTime(id);
    return createdAt === null ? null : Math.round(openedAt - createdAt);
  };
  const [page] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  const sentAt = page?.serverTiming.find(({ name }) => name === "sent")?.duration;
  const scripts = (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).filter((entry) =>
    entry.name.endsWith(".js"),
  );
  return {
    activity: params.has("frame_id"),
    platform: params.get("platform"),
    sinceLaunchIdMs: sinceSnowflake(params.get("launch_id")),
    sinceInstanceIdMs: sinceSnowflake(params.get("instance_id")),
    cachedScripts: scripts.length > 0 && scripts.every((entry) => entry.transferSize === 0),
    renderer: graphicsCard,
    cores: navigator.hardwareConcurrency,
    pageProtocol: page?.nextHopProtocol,
    pageRequestedMs: Math.round(page?.requestStart ?? 0),
    pageSentMs: sentAt === undefined ? null : Math.round(sentAt - openedAt),
    pageAnsweredMs: Math.round(page?.responseStart ?? 0),
    pageMs: Math.round(page?.responseEnd ?? 0),
    scriptsMs: Math.round(Math.max(0, ...scripts.map((entry) => entry.responseEnd))),
    stages: Object.fromEntries(reachedAt),
    longFrames: describeLongFrames(),
  };
}

export function reportAbandonedLaunch(): void {
  window.addEventListener("pagehide", () => {
    const timings = takeLaunchTimings(0);
    if (timings) navigator.sendBeacon(withBasePath("/api/abandoned-launch"), JSON.stringify(timings));
  });
}
