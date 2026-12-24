import type { IncomingMessage } from "node:http";
export declare function readRequestBody(req: IncomingMessage, maxBytes: number): Promise<string | null>;
