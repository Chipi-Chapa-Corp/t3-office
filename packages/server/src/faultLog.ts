import type http from "node:http";
import { type PageFault, PageFaultSchema } from "@t3-office/protocol";
import { handleReport, ReportLog } from "./reportLog.ts";

const KEPT_FAULTS = 60;

export class FaultLog extends ReportLog<PageFault> {
  constructor(file: string | null) {
    super(file, (faults) => faults.slice(-KEPT_FAULTS));
  }
}

export function handlePageFault(req: http.IncomingMessage, res: http.ServerResponse, log: FaultLog): Promise<void> {
  return handleReport(req, res, PageFaultSchema, log);
}
