import { PageFaultSchema } from "@t3-office/protocol";
import { handleReport, ReportLog } from "./reportLog.js";
const KEPT_FAULTS = 60;
export class FaultLog extends ReportLog {
    constructor(file) {
        super(file, (faults) => faults.slice(-KEPT_FAULTS));
    }
}
export function handlePageFault(req, res, log) {
    return handleReport(req, res, PageFaultSchema, log);
}
