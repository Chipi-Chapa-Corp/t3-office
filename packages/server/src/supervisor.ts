import { fork, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import { setTimeout } from "node:timers/promises";
import { STANDBY_ENV, type SupervisorMessage, type WorkerMessage } from "./handover.ts";
import { distOf, readRelease, releasesDir, writeAtomically } from "./releases.ts";

const healthUrl = `http://127.0.0.1:${process.env.PORT ?? "4100"}/api/health`;

const BOOT_TIMEOUT_MS = 30_000;
const TAKEOVER_TIMEOUT_MS = 10_000;
const HEALTH_TIMEOUT_MS = 5_000;
const PROBATION_MS = 5_000;

interface Version {
  readonly release: string | null;
  readonly worker: ChildProcess;
}

function log(message: string): void {
  process.stdout.write(`[t3-office:supervisor] ${message}\n`);
}

function expectMessage(worker: ChildProcess, expected: WorkerMessage, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const settle = (error: Error | null) => {
      clearTimeout(timer);
      worker.off("message", onMessage);
      worker.off("exit", onExit);
      if (error) reject(error);
      else resolve();
    };
    const onMessage = (message: unknown) => {
      if (message === expected) settle(null);
    };
    const onExit = () => settle(new Error(`exited before it was ${expected}`));
    const timer = globalThis.setTimeout(
      () => settle(new Error(`was not ${expected} in ${timeoutMs} ms`)),
      timeoutMs,
    );
    worker.on("message", onMessage);
    worker.once("exit", onExit);
  });
}

function send(worker: ChildProcess, message: SupervisorMessage): void {
  worker.send(message);
}

async function boot(release: string | null): Promise<Version> {
  const worker = fork(path.join(distOf(release), "index.js"), {
    env: { ...process.env, [STANDBY_ENV]: "1" },
  });
  try {
    await expectMessage(worker, "ready", BOOT_TIMEOUT_MS);
  } catch (error) {
    worker.kill("SIGKILL");
    throw error;
  }
  return { release, worker };
}

async function checkHealth(): Promise<void> {
  const response = await fetch(healthUrl, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`/api/health answered ${response.status}`);
}

async function activate(version: Version): Promise<void> {
  const started = expectMessage(version.worker, "started", TAKEOVER_TIMEOUT_MS);
  send(version.worker, "start");
  await started;
  await checkHealth();
  if (fs.existsSync(releasesDir)) writeAtomically("running", version.release ?? "");
}

async function release(version: Version): Promise<void> {
  const released = expectMessage(version.worker, "released", TAKEOVER_TIMEOUT_MS);
  send(version.worker, "release");
  await released.catch(() => version.worker.kill("SIGKILL"));
}

function hasExited(version: Version): boolean {
  return version.worker.exitCode !== null || version.worker.signalCode !== null;
}

async function passProbation(version: Version): Promise<void> {
  await Promise.race([once(version.worker, "exit"), setTimeout(PROBATION_MS)]);
  if (hasExited(version)) throw new Error("exited during probation");
  await checkHealth();
}

let active: Version;
let switching = false;
let stopping = false;

function adopt(version: Version): void {
  active = version;
  version.worker.once("exit", (code) => {
    if (active !== version || (switching && !stopping)) return;
    log(`server exited with code ${code}`);
    process.exit(stopping ? 0 : 1);
  });
}

async function switchTo(next: string): Promise<void> {
  const previous = active;
  const bootStartedAt = performance.now();
  const candidate = await boot(next);
  const handoverStartedAt = performance.now();
  await release(previous);
  adopt(candidate);
  try {
    await activate(candidate);
    log(
      `${next} is live: boot ${Math.round(handoverStartedAt - bootStartedAt)} ms, handover ${Math.round(performance.now() - handoverStartedAt)} ms`,
    );
    writeAtomically("result", `live ${next}`);
    await passProbation(candidate);
    writeAtomically("current", next);
    writeAtomically("result", `ok ${next}`);
  } catch (error) {
    candidate.worker.kill("SIGKILL");
    const restored = await boot(previous.release);
    await activate(restored);
    adopt(restored);
    throw error;
  }
}

async function followNext(): Promise<void> {
  if (switching) return;
  switching = true;
  for (let next = readRelease("next"); next; next = readRelease("next")) {
    fs.rmSync(path.join(releasesDir, "next"));
    try {
      await switchTo(next);
    } catch (error) {
      log(`${next} rejected: ${error instanceof Error ? error.message : String(error)}`);
      writeAtomically("result", `failed ${next}`);
    }
  }
  switching = false;
  if (hasExited(active)) process.exit(1);
}

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    stopping = true;
    active.worker.kill(signal);
  });
}

const initial = await boot(readRelease("current"));
adopt(initial);
try {
  await activate(initial);
} catch (error) {
  if (!stopping) throw error;
  process.exit(0);
}
if (fs.existsSync(releasesDir)) {
  fs.watch(releasesDir, (_event, filename) => {
    if (filename === "next") void followNext();
  });
  void followNext();
}
