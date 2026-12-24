import { LaunchTimingsSchema } from "@t3-office/protocol";
import { handleReport, ReportLog } from "./reportLog.js";
const KEPT_LAUNCHES = 60;
const AbandonedLaunchSchema = LaunchTimingsSchema.refine((timings) => !isFinished(timings));
function isFinished({ stages }) {
    return stages.playable !== undefined;
}
export class LaunchLog extends ReportLog {
    constructor(file) {
        super(file, (launches) => {
            const surplus = new Set([true, false].flatMap((finished) => launches.filter((launch) => isFinished(launch) === finished).slice(0, -KEPT_LAUNCHES)));
            return launches.filter((launch) => !surplus.has(launch));
        });
    }
}
export function handleAbandonedLaunch(req, res, log) {
    return handleReport(req, res, AbandonedLaunchSchema, log);
}
