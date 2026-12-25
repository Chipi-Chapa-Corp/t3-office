export interface TraceEvent {
  readonly name: string;
  readonly ph: string;
  readonly pid: number;
  readonly tid: number;
  readonly ts: number;
  readonly dur?: number;
  readonly tdur?: number;
  readonly args: { readonly name?: string };
}

export interface Distribution {
  readonly mean: number;
  readonly p50: number;
  readonly p95: number;
  readonly p99: number;
  readonly max: number;
}

export function distribution(values: readonly number[]): Distribution {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (quantile: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * quantile))] ?? 0;
  const mean = sorted.reduce((sum, value) => sum + value, 0) / Math.max(1, sorted.length);
  return { mean, p50: at(0.5), p95: at(0.95), p99: at(0.99), max: sorted.at(-1) ?? 0 };
}

const PHASES: Readonly<Record<string, string>> = {
  FireAnimationFrame: "animationFrame",
  UpdateLayoutTree: "style",
  Layout: "layout",
  PrePaint: "paint",
  Paint: "paint",
  Layerize: "paint",
  Commit: "paint",
  MinorGC: "gc",
  MajorGC: "gc",
  EventDispatch: "input",
};

export interface TraceSummary {
  readonly frames: number;
  readonly mainThreadMs: Distribution;
  readonly animationFrameMs: Distribution;
  readonly perFrameMs: Readonly<Record<string, number>>;
  readonly gpuProcessMsPerFrame: number;
  readonly compositorMsPerFrame: number;
}

export function summarizeTrace(events: readonly TraceEvent[]): TraceSummary {
  const threadNames = new Map<string, string>();
  for (const event of events) {
    if (event.name === "thread_name") threadNames.set(`${event.pid}:${event.tid}`, event.args.name ?? "");
  }
  const threadOf = (event: TraceEvent) => threadNames.get(`${event.pid}:${event.tid}`) ?? "";
  const complete = events.filter((event) => event.ph === "X");
  const frameEvents = complete.filter((event) => event.name === "FireAnimationFrame");
  const owner = new Map<string, number>();
  for (const event of frameEvents) {
    const key = `${event.pid}:${event.tid}`;
    owner.set(key, (owner.get(key) ?? 0) + 1);
  }
  const mainKey = [...owner.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const onMain = complete.filter((event) => `${event.pid}:${event.tid}` === mainKey).sort((a, b) => a.ts - b.ts);
  const starts = [...new Set(onMain.filter((event) => event.name === "FireAnimationFrame").map((event) => event.ts))];
  const from = starts[0] ?? 0;
  const to = starts.at(-1) ?? 0;
  const inWindow = (event: TraceEvent) => event.ts >= from && event.ts < to;
  const frames = Math.max(1, starts.length - 1);
  const cpu = (event: TraceEvent) => (event.tdur ?? event.dur ?? 0) / 1000;

  const busyByFrame = new Array<number>(frames).fill(0);
  let frame = 0;
  for (const event of onMain) {
    if (event.name !== "ThreadControllerImpl::RunTask" || !inWindow(event)) continue;
    while (frame < frames - 1 && event.ts + (event.dur ?? 0) >= starts[frame + 1]!) frame += 1;
    busyByFrame[frame]! += cpu(event);
  }

  const totals: Record<string, number> = {};
  for (const event of onMain) {
    const phase = PHASES[event.name];
    if (phase && inWindow(event)) totals[phase] = (totals[phase] ?? 0) + cpu(event);
  }
  const threadTotal = (name: string) =>
    complete
      .filter((event) => event.name === "ThreadControllerImpl::RunTask" && inWindow(event) && threadOf(event) === name)
      .reduce((sum, event) => sum + cpu(event), 0) / frames;

  return {
    frames,
    mainThreadMs: distribution(busyByFrame),
    animationFrameMs: distribution(
      onMain.filter((event) => event.name === "FireAnimationFrame" && inWindow(event)).map(cpu),
    ),
    perFrameMs: Object.fromEntries(Object.entries(totals).map(([phase, total]) => [phase, total / frames])),
    gpuProcessMsPerFrame: threadTotal("CrGpuMain"),
    compositorMsPerFrame: threadTotal("Compositor"),
  };
}
