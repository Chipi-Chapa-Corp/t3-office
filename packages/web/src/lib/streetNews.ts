import type { StreetReport } from "@t3-office/protocol";
import type { Traffic } from "./world/traffic.ts";

type Streets = Pick<Traffic, "report" | "hear">;

export class StreetNews {
  #streets: Streets | null = null;
  #latest: StreetReport | null = null;

  attach(streets: Streets): void {
    if (streets === this.#streets) return;
    const news = this.report() ?? this.#latest;
    this.#streets = streets;
    if (news) streets.hear(news);
  }

  hear(report: StreetReport): void {
    this.#latest = report;
    this.#streets?.hear(report);
  }

  report(): StreetReport | null {
    return this.#streets?.report() ?? null;
  }
}
