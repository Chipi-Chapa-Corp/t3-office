import { type Readable } from "node:stream";
export declare function started(speech: Readable, signal: AbortSignal): Promise<Readable>;
