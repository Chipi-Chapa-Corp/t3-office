import { Readable } from "node:stream";
export interface PollyTtsConfig {
    readonly accessKeyId: string;
    readonly secretAccessKey: string;
    readonly region: string;
    readonly voice: string;
    readonly engine: string;
}
export declare function signPollyHeaders(body: Buffer, options: {
    readonly host: string;
    readonly region: string;
    readonly accessKeyId: string;
    readonly secretAccessKey: string;
    readonly now?: Date;
}): Record<string, string>;
export declare function splitPollyText(text: string, limit?: number): string[];
export declare class Upsampler16kMonoTo48kStereo {
    #private;
    feed(chunk: Uint8Array): Buffer;
}
export declare function warmPollyConnection(config: PollyTtsConfig, force?: boolean): void;
export declare function openPollyTtsPcm48kStereoStream(text: string, config: PollyTtsConfig, signal?: AbortSignal): Promise<{
    readonly stream: Readable;
    readonly ttfbMs: number;
}>;
