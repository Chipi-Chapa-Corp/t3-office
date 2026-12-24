import fs from "node:fs";
import type http from "node:http";
import { type LaunchTimings, LaunchTimingsSchema } from "@t3-office/protocol";
import { readRequestBody } from "./requestBody.ts";

const KEPT_LAUNCHES = 60;
const MAX_REPORT_BYTES = 16 * 1024;

export interface RecordedLaunch extends LaunchTimings {
  readonly at: string;
}

function isFinished({ stages }: LaunchTimings): boolean {
  return stages.playable !== undefined;
}

export class LaunchLog {
  readonly #file: string | null;
  #launches: readonly RecordedLaunch[] = [];

  constructor(file: string | null) {
    this.#file = file;
    if (file && fs.existsSync(file)) this.#launches = JSON.parse(fs.readFileSync(file, "utf8")) as RecordedLaunch[];
  }

  record(timings: LaunchTimings): void {
    const launches = [...this.#launches, { at: new Date().toISOString(), ...timings }];
    const surplus = new Set([true, false].flatMap((finished) => launches.filter((launch) => isFinished(launch) === finished).slice(0, -KEPT_LAUNCHES)));
    this.#launches = launches.filter((launch) => !surplus.has(launch));
    if (!this.#file) return;
    fs.writeFileSync(`${this.#file}.next`, JSON.stringify(this.#launches));
    fs.renameSync(`${this.#file}.next`, this.#file);
  }

  recent(): readonly RecordedLaunch[] {
    return this.#launches;
  }
}

function parseReport(body: string): LaunchTimings | null {
  try {
    return LaunchTimingsSchema.parse(JSON.parse(body));
  } catch {
    return null;
  }
}

export async function handleAbandonedLaunch(req: http.IncomingMessage, res: http.ServerResponse, log: LaunchLog): Promise<void> {
  const timings = parseReport((await readRequestBody(req, MAX_REPORT_BYTES)) ?? "");
  const isAbandoned = timings !== null && !isFinished(timings);
  if (isAbandoned) log.record(timings);
  res.writeHead(isAbandoned ? 204 : 400);
  res.end();
}
