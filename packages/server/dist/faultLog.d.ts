import type http from "node:http";
import { type PageFault } from "@t3-office/protocol";
import { ReportLog } from "./reportLog.ts";
export declare class FaultLog extends ReportLog<PageFault> {
    constructor(file: string | null);
}
export declare function handlePageFault(req: http.IncomingMessage, res: http.ServerResponse, log: FaultLog): Promise<void>;
