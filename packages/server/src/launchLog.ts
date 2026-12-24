import type http from "node:http";
import { type LaunchTimings, LaunchTimingsSchema } from "@t3-office/protocol";
import { handleReport, type Recorded, ReportLog } from "./reportLog.ts";

const KEPT_LAUNCHES = 60;
const AbandonedLaunchSchema = LaunchTimingsSchema.refine((timings) => !isFinished(timings));

function isFinished({ stages }: LaunchTimings): boolean {
  return stages.playable !== undefined;
}

export class LaunchLog extends ReportLog<LaunchTimings> {
  constructor(file: string | null) {
    super(file, (launches) => {
      const surplus = new Set([true, false].flatMap((finished) => launches.filter((launch) => isFinished(launch) === finished).slice(0, -KEPT_LAUNCHES)));
      return launches.filter((launch) => !surplus.has(launch));
    });
  }
}

export type RecordedLaunch = Recorded<LaunchTimings>;

export function handleAbandonedLaunch(req: http.IncomingMessage, res: http.ServerResponse, log: LaunchLog): Promise<void> {
  return handleReport(req, res, AbandonedLaunchSchema, log);
}
