import type http from "node:http";
import type { z } from "zod";
export type Recorded<T> = T & {
    readonly at: string;
};
export declare class ReportLog<T> {
    #private;
    constructor(file: string | null, keep: (reports: readonly Recorded<T>[]) => readonly Recorded<T>[]);
    record(report: T): void;
    recent(): readonly Recorded<T>[];
}
export declare function handleReport<T>(req: http.IncomingMessage, res: http.ServerResponse, schema: z.ZodType<T>, log: ReportLog<T>): Promise<void>;
