import fs from "node:fs";
import type http from "node:http";
import type { z } from "zod";
import { readRequestBody } from "./requestBody.ts";

const MAX_REPORT_BYTES = 16 * 1024;

export type Recorded<T> = T & { readonly at: string };

export class ReportLog<T> {
  readonly #file: string | null;
  readonly #keep: (reports: readonly Recorded<T>[]) => readonly Recorded<T>[];
  #reports: readonly Recorded<T>[] = [];

  constructor(file: string | null, keep: (reports: readonly Recorded<T>[]) => readonly Recorded<T>[]) {
    this.#file = file;
    this.#keep = keep;
    if (file && fs.existsSync(file)) this.#reports = JSON.parse(fs.readFileSync(file, "utf8")) as Recorded<T>[];
  }

  record(report: T): void {
    this.#reports = this.#keep([...this.#reports, { at: new Date().toISOString(), ...report }]);
    if (!this.#file) return;
    fs.writeFileSync(`${this.#file}.next`, JSON.stringify(this.#reports));
    fs.renameSync(`${this.#file}.next`, this.#file);
  }

  recent(): readonly Recorded<T>[] {
    return this.#reports;
  }
}

export async function handleReport<T>(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  schema: z.ZodType<T>,
  log: ReportLog<T>,
): Promise<void> {
  const body = (await readRequestBody(req, MAX_REPORT_BYTES)) ?? "";
  const report = parseReport(body, schema);
  if (report !== null) log.record(report);
  res.writeHead(report === null ? 400 : 204);
  res.end();
}

function parseReport<T>(body: string, schema: z.ZodType<T>): T | null {
  try {
    return schema.parse(JSON.parse(body));
  } catch {
    return null;
  }
}
