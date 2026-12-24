import type http from "node:http";
import { type LaunchTimings } from "@t3-office/protocol";
import { type Recorded, ReportLog } from "./reportLog.ts";
export declare class LaunchLog extends ReportLog<LaunchTimings> {
    constructor(file: string | null);
}
export type RecordedLaunch = Recorded<LaunchTimings>;
export declare function handleAbandonedLaunch(req: http.IncomingMessage, res: http.ServerResponse, log: LaunchLog): Promise<void>;
