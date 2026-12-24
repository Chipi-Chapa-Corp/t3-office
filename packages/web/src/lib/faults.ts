import type { PageFault } from "@t3-office/protocol";
import { withBasePath } from "./appUrl.ts";
import { graphicsCardName } from "./launchTimings.ts";

export function reportFault(what: string, log: string): void {
  console.error(`[t3-office] ${what} failed:`, log);
  const fault: PageFault = { what: what.slice(0, 160), log: log.slice(0, 2000), renderer: graphicsCardName() };
  navigator.sendBeacon(withBasePath("/api/page-fault"), JSON.stringify(fault));
}
