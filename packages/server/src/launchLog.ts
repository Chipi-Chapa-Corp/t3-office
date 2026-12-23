import fs from "node:fs";
import type { LaunchTimings } from "@t3-office/protocol";

const KEPT_LAUNCHES = 60;

export interface RecordedLaunch extends LaunchTimings {
  readonly at: string;
}

export class LaunchLog {
  readonly #file: string | null;
  #launches: readonly RecordedLaunch[] = [];

  constructor(file: string | null) {
    this.#file = file;
    if (file && fs.existsSync(file)) this.#launches = JSON.parse(fs.readFileSync(file, "utf8")) as RecordedLaunch[];
  }

  record(timings: LaunchTimings): void {
    this.#launches = [...this.#launches.slice(1 - KEPT_LAUNCHES), { at: new Date().toISOString(), ...timings }];
    if (!this.#file) return;
    fs.writeFileSync(`${this.#file}.next`, JSON.stringify(this.#launches));
    fs.renameSync(`${this.#file}.next`, this.#file);
  }

  recent(): readonly RecordedLaunch[] {
    return this.#launches;
  }
}
