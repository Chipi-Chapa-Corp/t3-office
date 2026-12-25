import type { CabJob, StreetReport } from "@t3-office/protocol";
import type { Traffic } from "./world/traffic.ts";

type Streets = Pick<Traffic, "report" | "hear" | "hireCab">;

export class StreetNews {
  #streets: Streets | null = null;
  #latest: StreetReport | null = null;
  readonly #jobs = new Map<number, CabJob>();

  attach(streets: Streets): void {
    if (streets === this.#streets) return;
    const news = this.report() ?? this.#latest;
    this.#streets = streets;
    for (const job of this.#jobs.values()) streets.hireCab(job);
    if (news) streets.hear(news);
  }

  hear(report: StreetReport): void {
    this.#latest = report;
    this.#streets?.hear(report);
  }

  hire(job: CabJob): void {
    this.#jobs.set(job.vehicle, job);
    this.#streets?.hireCab(job);
  }

  report(): StreetReport | null {
    return this.#streets?.report() ?? null;
  }
}
